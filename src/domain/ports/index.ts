import type {
  BusinessModule,
  CacheEntry,
  CacheStore,
  FileAnalysis,
  FolderAnalysis,
  KnowledgeGraph,
  ParseResult,
  ProjectInfo,
  ScannedFile,
  ScanResult,
  SemanticNode,
} from "../entities/index.js";
import type { ExportFormat, GraphView, Language, ProjectType } from "../../shared/types/index.js";

export interface ProjectDetector {
  detect(root: string): Promise<ProjectInfo>;
}

export interface ProjectScanner {
  scan(root: string, options?: ScanOptions): Promise<ScanResult>;
}

export interface ScanOptions {
  ignorePatterns?: string[];
  includePatterns?: string[];
  maxFileSize?: number;
  concurrency?: number;
}

export interface LanguageParser {
  readonly id: string;
  readonly languages: readonly Language[] | Language[];
  readonly extensions: string[] | readonly string[];
  canParse(file: ScannedFile): boolean;
  parse(file: ScannedFile, content: string): Promise<ParseResult>;
}

export interface ParserRegistry {
  register(parser: LanguageParser): void;
  getForFile(file: ScannedFile): LanguageParser | undefined;
  all(): LanguageParser[];
}

export interface FileAnalyzer {
  analyze(
    parse: ParseResult,
    content: string,
    context: AnalysisContext
  ): Promise<FileAnalysis>;
}

export interface AnalysisContext {
  project: ProjectInfo;
  allFiles: ScannedFile[];
  importGraph: Map<string, string[]>;
  reverseImportGraph: Map<string, string[]>;
}

export interface FolderAnalyzer {
  analyze(
    folderPath: string,
    files: FileAnalysis[],
    children: FolderAnalysis[]
  ): FolderAnalysis;
}

export interface ModuleDetector {
  detect(files: FileAnalysis[], folders: FolderAnalysis[]): BusinessModule[];
}

export interface Summarizer {
  summarizeFile(analysis: Omit<FileAnalysis, "summary">, content: string): string;
  summarizeFolder(folder: Omit<FolderAnalysis, "summary">): string;
  summarizeModule(module: Omit<BusinessModule, "summary">): string;
  summarizeNode(node: Omit<SemanticNode, "summary">): string;
}

export interface GraphBuilder {
  build(input: GraphBuildInput): KnowledgeGraph;
}

export interface GraphBuildInput {
  project: ProjectInfo;
  files: FileAnalysis[];
  folders: FolderAnalysis[];
  modules: BusinessModule[];
  parses: ParseResult[];
}

export interface ContextGenerator {
  generate(graph: KnowledgeGraph, outputDir?: string): Promise<string[]>;
}

export interface CacheManager {
  load(root: string): Promise<CacheStore>;
  save(root: string, store: CacheStore): Promise<void>;
  get(store: CacheStore, relativePath: string, hash: string): CacheEntry | undefined;
  set(store: CacheStore, relativePath: string, entry: CacheEntry): void;
  isStale(store: CacheStore, file: ScannedFile): boolean;
}

export interface Exporter {
  readonly format: ExportFormat;
  export(graph: KnowledgeGraph, outputPath: string, view?: GraphView): Promise<void>;
}

export interface Plugin {
  readonly id: string;
  readonly name: string;
  readonly version: string;
  register(api: PluginAPI): void | Promise<void>;
}

export interface PluginAPI {
  registerParser(parser: LanguageParser): void;
  registerDetector(detector: ProjectTypeDetector): void;
  registerAnalyzer(hook: AnalyzerHook): void;
}

export interface ProjectTypeDetector {
  id: string;
  detect(root: string, signals: DetectionSignals): ProjectType | null;
  priority: number;
}

export interface DetectionSignals {
  files: Set<string>;
  dirs: Set<string>;
  packageJson?: Record<string, unknown>;
  requirementsTxt?: string;
  goMod?: string;
  cargoToml?: string;
  composerJson?: Record<string, unknown>;
  csproj?: string[];
  pomXml?: string;
}

export interface AnalyzerHook {
  id: string;
  afterParse?(result: ParseResult, content: string): ParseResult | Promise<ParseResult>;
  afterAnalyze?(analysis: FileAnalysis): FileAnalysis | Promise<FileAnalysis>;
}

export interface SearchIndex {
  search(query: string, limit?: number): SearchHit[];
  rebuild(graph: KnowledgeGraph): void;
}

export interface SearchHit {
  id: string;
  kind: string;
  name: string;
  path?: string;
  score: number;
  snippet: string;
}

export interface AiAssistant {
  explainBusiness(graph: KnowledgeGraph, nodeId?: string): string;
  explainArchitecture(graph: KnowledgeGraph): string;
  analyzeRisks(graph: KnowledgeGraph, nodeId?: string): string;
  suggestReadingOrder(graph: KnowledgeGraph, topic?: string): string[];
  relatedFiles(graph: KnowledgeGraph, nodeId: string): string[];
  likelyModifications(graph: KnowledgeGraph, intent: string): string[];
}

export type { CacheEntry, CacheStore, Language, ProjectType };
