import fs from "node:fs/promises";
import path from "node:path";
import pLimit from "p-limit";
import type {
  AnalysisContext,
  CacheManager,
  ContextGenerator,
  GraphBuilder,
  ProjectScanner,
} from "../../domain/ports/index.js";
import type {
  FileAnalysis,
  FolderAnalysis,
  KnowledgeGraph,
  ParseResult,
  ScannedFile,
} from "../../domain/entities/index.js";
import { FileSystemScanner } from "../../infrastructure/scanner/scanner.js";
import { DefaultProjectDetector } from "../../infrastructure/scanner/detector.js";
import { DefaultParserRegistry } from "../../infrastructure/parser/registry.js";
import {
  HeuristicFileAnalyzer,
  HeuristicFolderAnalyzer,
  SemanticModuleDetector,
} from "../../infrastructure/analyzer/analyzer.js";
import { SemanticGraphBuilder } from "../../infrastructure/graph/builder.js";
import { AiContextGenerator } from "../../infrastructure/context/generator.js";
import { FileCacheManager } from "../../infrastructure/cache/cache.js";
import { PluginEngine } from "../../infrastructure/plugins/engine.js";
import { nodeId } from "../../shared/utils/index.js";

export interface BuildOptions {
  root?: string;
  concurrency?: number;
  skipCache?: boolean;
  pluginDir?: string;
  outputDir?: string;
  onProgress?: (event: ProgressEvent) => void;
}

export interface ProgressEvent {
  phase:
    | "detect"
    | "scan"
    | "parse"
    | "analyze"
    | "modules"
    | "graph"
    | "context"
    | "done";
  message: string;
  current?: number;
  total?: number;
}

export interface BuildResult {
  graph: KnowledgeGraph;
  contextFiles: string[];
  cacheHits: number;
  cacheMisses: number;
  durationMs: number;
}

export class BuildKnowledgeGraphUseCase {
  private scanner: ProjectScanner;
  private parserRegistry: DefaultParserRegistry;
  private detector: DefaultProjectDetector;
  private fileAnalyzer: HeuristicFileAnalyzer;
  private folderAnalyzer: HeuristicFolderAnalyzer;
  private moduleDetector: SemanticModuleDetector;
  private graphBuilder: GraphBuilder;
  private contextGenerator: ContextGenerator;
  private cache: CacheManager;
  private plugins: PluginEngine;

  constructor() {
    this.detector = new DefaultProjectDetector();
    this.scanner = new FileSystemScanner(this.detector);
    this.parserRegistry = new DefaultParserRegistry();
    this.fileAnalyzer = new HeuristicFileAnalyzer();
    this.folderAnalyzer = new HeuristicFolderAnalyzer();
    this.moduleDetector = new SemanticModuleDetector();
    this.graphBuilder = new SemanticGraphBuilder();
    this.contextGenerator = new AiContextGenerator();
    this.cache = new FileCacheManager();
    this.plugins = new PluginEngine(this.parserRegistry, this.detector);
  }

  async execute(options: BuildOptions = {}): Promise<BuildResult> {
    const started = Date.now();
    const root = path.resolve(options.root ?? process.cwd());
    const concurrency = options.concurrency ?? Math.min(32, Math.max(4, (await import("node:os")).cpus().length));
    const emit = options.onProgress ?? (() => undefined);

    emit({ phase: "detect", message: "Loading plugins…" });
    await this.plugins.loadBuiltin();
    if (options.pluginDir) {
      await this.plugins.loadFromDirectory(options.pluginDir);
    } else {
      await this.plugins.loadFromDirectory(path.join(root, ".neurograph", "plugins"));
    }

    emit({ phase: "scan", message: "Scanning project…" });
    const scan = await this.scanner.scan(root);
    emit({
      phase: "scan",
      message: `Detected ${scan.project.primaryType} — ${scan.files.length} source files`,
      total: scan.files.length,
    });

    const store = options.skipCache ? { version: "1.0.0", files: {} } : await this.cache.load(root);
    let cacheHits = 0;
    let cacheMisses = 0;

    // Resolve imports across project for reverse graph (cheap path map)
    const pathIndex = buildPathIndex(scan.files);

    emit({ phase: "parse", message: "Parsing ASTs…", current: 0, total: scan.files.length });
    const limit = pLimit(concurrency);
    const parses: ParseResult[] = [];
    const analyses: FileAnalysis[] = [];
    let done = 0;

    await Promise.all(
      scan.files.map((file) =>
        limit(async () => {
          const cached = !options.skipCache
            ? this.cache.get(store, file.relativePath, file.hash)
            : undefined;

          let parse: ParseResult;
          let analysis: FileAnalysis | undefined;

          if (cached?.parse && cached.analysis) {
            parse = cached.parse;
            analysis = cached.analysis;
            cacheHits++;
          } else {
            cacheMisses++;
            const content = await fs.readFile(file.path, "utf8").catch(() => "");
            const parser = this.parserRegistry.getForFile(file);
            parse = parser
              ? await parser.parse(file, content)
              : emptyParse(file);

            for (const hook of this.plugins.getHooks()) {
              if (hook.afterParse) parse = await hook.afterParse(parse, content);
            }

            // Resolve relative imports against path index
            for (const imp of parse.imports) {
              if (imp.isRelative) {
                imp.resolvedPath = resolveImport(file.relativePath, imp.source, pathIndex);
              }
            }

            // Temporary analysis placeholder — full analyze after reverse graph
            analysis = undefined;
            this.cache.set(store, file.relativePath, {
              hash: file.hash,
              mtimeMs: file.mtimeMs,
              parse,
              cachedAt: new Date().toISOString(),
            });
          }

          parses.push(parse);
          if (analysis) analyses.push(analysis);

          done++;
          if (done % 25 === 0 || done === scan.files.length) {
            emit({
              phase: "parse",
              message: `Parsed ${done}/${scan.files.length}`,
              current: done,
              total: scan.files.length,
            });
          }
        })
      )
    );

    // Build import graphs
    const importGraph = new Map<string, string[]>();
    const reverseImportGraph = new Map<string, string[]>();
    for (const p of parses) {
      const deps: string[] = [];
      for (const imp of p.imports) {
        const resolved = imp.resolvedPath;
        if (!resolved) continue;
        deps.push(resolved);
        if (!reverseImportGraph.has(resolved)) reverseImportGraph.set(resolved, []);
        reverseImportGraph.get(resolved)!.push(p.file.relativePath);
      }
      importGraph.set(p.file.relativePath, deps);
    }

    emit({ phase: "analyze", message: "Analyzing files…", current: 0, total: parses.length });
    const analyzed = new Map<string, FileAnalysis>(analyses.map((a) => [a.relativePath, a]));
    let aDone = 0;

    await Promise.all(
      parses.map((parse) =>
        limit(async () => {
          if (analyzed.has(parse.file.relativePath)) {
            aDone++;
            return;
          }
          const content = await fs.readFile(parse.file.path, "utf8").catch(() => "");
          const ctx: AnalysisContext = {
            project: scan.project,
            allFiles: scan.files,
            importGraph,
            reverseImportGraph,
          };
          let analysis = await this.fileAnalyzer.analyze(parse, content, ctx);
          // Prefer resolved import paths for dependencies
          analysis.dependencies = (importGraph.get(parse.file.relativePath) ?? []).slice();
          analysis.importedBy = reverseImportGraph.get(parse.file.relativePath) ?? [];
          analysis.related = [...new Set([...analysis.dependencies, ...analysis.importedBy])].slice(0, 20);

          for (const hook of this.plugins.getHooks()) {
            if (hook.afterAnalyze) analysis = await hook.afterAnalyze(analysis);
          }

          analyzed.set(analysis.relativePath, analysis);
          const entry = store.files[parse.file.relativePath];
          if (entry) {
            entry.analysis = analysis;
            entry.parse = parse;
          } else {
            this.cache.set(store, parse.file.relativePath, {
              hash: parse.file.hash,
              mtimeMs: parse.file.mtimeMs,
              parse,
              analysis,
              cachedAt: new Date().toISOString(),
            });
          }
          aDone++;
          if (aDone % 25 === 0 || aDone === parses.length) {
            emit({
              phase: "analyze",
              message: `Analyzed ${aDone}/${parses.length}`,
              current: aDone,
              total: parses.length,
            });
          }
        })
      )
    );

    const files = [...analyzed.values()].sort((a, b) =>
      a.relativePath.localeCompare(b.relativePath)
    );

    emit({ phase: "modules", message: "Building folder & module semantics…" });
    const folders = buildFolderTree(scan.folders, files, this.folderAnalyzer);
    const modules = this.moduleDetector.detect(files, folders);

    emit({ phase: "graph", message: "Constructing semantic graphs…" });
    const graph = this.graphBuilder.build({
      project: scan.project,
      files,
      folders,
      modules,
      parses,
    });

    emit({ phase: "context", message: "Writing .ai-context pack…" });
    const contextFiles = await this.contextGenerator.generate(graph, options.outputDir);

    if (!options.skipCache) {
      store.graphHash = `${graph.stats.fileCount}-${graph.stats.edgeCount}`;
      await this.cache.save(root, store);
    }

    emit({ phase: "done", message: "Knowledge graph ready" });

    return {
      graph,
      contextFiles,
      cacheHits,
      cacheMisses,
      durationMs: Date.now() - started,
    };
  }
}

function emptyParse(file: ScannedFile): ParseResult {
  return {
    file,
    imports: [],
    exports: [],
    symbols: [],
    roles: [],
    apis: [],
    entities: [],
  };
}

function buildPathIndex(files: ScannedFile[]): Map<string, string> {
  const index = new Map<string, string>();
  for (const f of files) {
    const rel = f.relativePath;
    index.set(rel, rel);
    const noExt = rel.replace(/\.[^.]+$/, "");
    index.set(noExt, rel);
    if (path.posix.basename(noExt) === "index") {
      index.set(path.posix.dirname(rel), rel);
    }
  }
  return index;
}

function resolveImport(
  fromFile: string,
  spec: string,
  index: Map<string, string>
): string | undefined {
  const dir = path.posix.dirname(fromFile);
  const joined = path.posix.normalize(path.posix.join(dir, spec));
  return (
    index.get(joined) ||
    index.get(joined + ".ts") ||
    index.get(joined + ".tsx") ||
    index.get(joined + ".js") ||
    index.get(joined + ".jsx") ||
    index.get(joined + "/index") ||
    undefined
  );
}

function buildFolderTree(
  folderPaths: string[],
  files: FileAnalysis[],
  analyzer: HeuristicFolderAnalyzer
): FolderAnalysis[] {
  const byFolder = new Map<string, FileAnalysis[]>();
  for (const f of files) {
    const dir = path.posix.dirname(f.relativePath);
    if (!dir || dir === ".") continue;
    if (!byFolder.has(dir)) byFolder.set(dir, []);
    byFolder.get(dir)!.push(f);
  }

  const allFolders = new Set([...folderPaths, ...byFolder.keys()]);
  const analyses = new Map<string, FolderAnalysis>();

  // Deepest-first so children exist
  const sorted = [...allFolders].sort((a, b) => b.split("/").length - a.split("/").length);
  for (const folder of sorted) {
    const childFolders = [...allFolders].filter(
      (c) => path.posix.dirname(c) === folder && c !== folder
    );
    const children = childFolders
      .map((c) => analyses.get(c))
      .filter(Boolean) as FolderAnalysis[];
    const folderFiles = byFolder.get(folder) ?? [];
    analyses.set(folder, analyzer.analyze(folder, folderFiles, children));
  }

  return [...analyses.values()].sort((a, b) => a.relativePath.localeCompare(b.relativePath));
}

export { nodeId };
