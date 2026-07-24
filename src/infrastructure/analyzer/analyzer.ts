import path from "node:path";
import type { FileAnalyzer, AnalysisContext, FolderAnalyzer, ModuleDetector } from "../../domain/ports/index.js";
import type {
  FileAnalysis,
  FolderAnalysis,
  BusinessModule,
  ParseResult,
} from "../../domain/entities/index.js";
import type { ArchitecturalLayer, NodeKind } from "../../shared/types/index.js";
import { FOLDER_PURPOSE_MAP } from "../../shared/constants.js";
import {
  domainFromPath,
  humanizeName,
  nodeId,
  toPosix,
} from "../../shared/utils/index.js";
import { HeuristicSummarizer } from "../summarizer/summarizer.js";

export class HeuristicFileAnalyzer implements FileAnalyzer {
  constructor(private readonly summarizer = new HeuristicSummarizer()) {}

  async analyze(
    parse: ParseResult,
    content: string,
    context: AnalysisContext
  ): Promise<FileAnalysis> {
    const rel = parse.file.relativePath;
    const fileId = nodeId("file", rel);
    const base = path.basename(rel);
    const domain = domainFromPath(rel);
    const layer = inferLayer(rel, parse.roles);
    const deps = parse.imports
      .filter((i) => i.isRelative)
      .map((i) => resolveRelativeImport(rel, i.source))
      .filter(Boolean) as string[];

    const importedBy = context.reverseImportGraph.get(rel) ?? [];
    const purpose = inferPurpose(base, rel, parse.roles, domain);
    const responsibilities = inferResponsibilities(parse, content, purpose);
    const inputs = inferInputs(parse);
    const outputs = [...parse.exports];

    const partial = {
      id: fileId,
      path: parse.file.path,
      relativePath: rel,
      language: parse.file.language,
      hash: parse.file.hash,
      size: parse.file.size,
      purpose,
      responsibilities,
      inputs,
      outputs,
      exports: parse.exports,
      imports: parse.imports,
      symbols: parse.symbols,
      dependencies: deps,
      importedBy,
      businessDomain: domain,
      layer,
      related: [...new Set([...deps, ...importedBy])].slice(0, 20),
      roles: parse.roles,
    };

    return {
      ...partial,
      summary: this.summarizer.summarizeFile(partial, content),
    };
  }
}

export class HeuristicFolderAnalyzer implements FolderAnalyzer {
  constructor(private readonly summarizer = new HeuristicSummarizer()) {}

  analyze(
    folderPath: string,
    files: FileAnalysis[],
    children: FolderAnalysis[]
  ): FolderAnalysis {
    const name = path.posix.basename(folderPath) || folderPath;
    const mapped = FOLDER_PURPOSE_MAP[name.toLowerCase()];
    const domains = [...new Set(files.map((f) => f.businessDomain))];
    const layers = files.map((f) => f.layer);
    const layer = majority(layers) ?? inferLayer(folderPath, []);
    const purpose =
      mapped?.purpose ??
      `${humanizeName(name)} module — ${files.length} files, ${children.length} subfolders`;
    const responsibilities =
      mapped?.responsibilities ??
      [
        `Organize ${name} artifacts`,
        domains.length ? `Cover domains: ${domains.slice(0, 5).join(", ")}` : "Hold related source files",
      ];

    const partial = {
      id: nodeId("folder", folderPath),
      path: folderPath,
      relativePath: folderPath,
      purpose,
      responsibilities,
      relatedModules: domains,
      fileIds: files.map((f) => f.id),
      children: children.map((c) => c.id),
      layer,
      businessDomain: domains[0] ?? domainFromPath(folderPath),
    };

    return {
      ...partial,
      summary: this.summarizer.summarizeFolder(partial),
    };
  }
}

export class SemanticModuleDetector implements ModuleDetector {
  constructor(private readonly summarizer = new HeuristicSummarizer()) {}

  detect(files: FileAnalysis[], _folders: FolderAnalysis[]): BusinessModule[] {
    const buckets = new Map<string, FileAnalysis[]>();

    for (const f of files) {
      const key = normalizeModuleName(f.businessDomain, f.relativePath);
      if (!buckets.has(key)) buckets.set(key, []);
      buckets.get(key)!.push(f);
    }

    // Also cluster by significant path segments (booking, payment, auth...)
    const known = detectNamedModules(files);
    for (const [name, list] of known) {
      const existing = buckets.get(name) ?? [];
      const ids = new Set(existing.map((f) => f.id));
      for (const f of list) {
        if (!ids.has(f.id)) existing.push(f);
      }
      buckets.set(name, existing);
    }

    const modules: BusinessModule[] = [];
    for (const [name, list] of buckets) {
      if (list.length < 1) continue;
      if (name === "core" && list.length < 2) continue;

      const entryPoints = list
        .filter(
          (f) =>
            f.roles.includes("controller") ||
            f.roles.includes("route") ||
            f.roles.includes("component") ||
            /index\.(ts|tsx|js|jsx|py|go)$/.test(f.relativePath)
        )
        .map((f) => f.relativePath);

      const relatedApis = list
        .filter((f) => f.roles.includes("api") || f.roles.includes("controller") || f.roles.includes("route"))
        .map((f) => f.relativePath);
      const relatedDb = list
        .filter((f) => f.roles.includes("entity") || f.roles.includes("repository"))
        .map((f) => f.relativePath);
      const relatedUi = list
        .filter((f) => f.roles.includes("component") || f.relativePath.includes("/pages/") || f.relativePath.includes("/app/"))
        .map((f) => f.relativePath);
      const relatedServices = list
        .filter((f) => f.roles.includes("service"))
        .map((f) => f.relativePath);

      const partial = {
        id: nodeId("module", name),
        name: capitalize(name),
        purpose: `${capitalize(name)} business capability`,
        entryPoints: [...new Set(entryPoints)].slice(0, 15),
        relatedApis: [...new Set(relatedApis)].slice(0, 20),
        relatedDb: [...new Set(relatedDb)].slice(0, 20),
        relatedUi: [...new Set(relatedUi)].slice(0, 20),
        relatedServices: [...new Set(relatedServices)].slice(0, 20),
        fileIds: list.map((f) => f.id),
      };

      modules.push({
        ...partial,
        summary: this.summarizer.summarizeModule(partial),
      });
    }

    return modules.sort((a, b) => b.fileIds.length - a.fileIds.length);
  }
}

const MODULE_KEYWORDS = [
  "booking",
  "movie",
  "payment",
  "auth",
  "authentication",
  "user",
  "users",
  "notification",
  "analytics",
  "dashboard",
  "order",
  "orders",
  "product",
  "products",
  "cart",
  "checkout",
  "ticket",
  "seat",
  "showtime",
  "inventory",
  "billing",
  "admin",
  "report",
  "search",
  "chat",
  "message",
  "mail",
  "email",
];

function detectNamedModules(files: FileAnalysis[]): Map<string, FileAnalysis[]> {
  const map = new Map<string, FileAnalysis[]>();
  for (const f of files) {
    const lower = f.relativePath.toLowerCase();
    for (const kw of MODULE_KEYWORDS) {
      if (lower.includes(`/${kw}/`) || lower.includes(`/${kw}.`) || lower.includes(`${kw}_`) || lower.includes(`${kw}-`)) {
        if (!map.has(kw)) map.set(kw, []);
        map.get(kw)!.push(f);
      }
    }
  }
  return map;
}

function normalizeModuleName(domain: string, rel: string): string {
  const lower = rel.toLowerCase();
  for (const kw of MODULE_KEYWORDS) {
    if (lower.includes(kw)) return kw === "authentication" ? "auth" : kw === "users" ? "user" : kw;
  }
  return domain || "core";
}

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function inferPurpose(base: string, rel: string, roles: NodeKind[], domain: string): string {
  if (roles.includes("controller")) return `${humanizeName(base)} — HTTP/API controller for ${domain}`;
  if (roles.includes("service")) return `${humanizeName(base)} — business logic for ${domain}`;
  if (roles.includes("repository")) return `${humanizeName(base)} — data access for ${domain}`;
  if (roles.includes("component")) return `${humanizeName(base)} — UI component`;
  if (roles.includes("hook")) return `${humanizeName(base)} — reusable hook`;
  if (roles.includes("entity")) return `${humanizeName(base)} — persistence entity`;
  if (roles.includes("middleware")) return `${humanizeName(base)} — middleware`;
  if (roles.includes("store") || roles.includes("context")) return `${humanizeName(base)} — state container`;
  if (base.startsWith("index.")) return `Barrel / entry for ${path.posix.dirname(rel) || "root"}`;
  return `${humanizeName(base)} — ${domain} source file`;
}

function inferResponsibilities(parse: ParseResult, content: string, purpose: string): string[] {
  const out: string[] = [];
  if (parse.roles.includes("controller")) out.push("Handle incoming requests");
  if (parse.roles.includes("service")) out.push("Execute business rules");
  if (parse.roles.includes("repository")) out.push("Read/write persistence");
  if (parse.roles.includes("component")) out.push("Render UI");
  if (parse.apis.length) out.push(`Expose ${parse.apis.length} API endpoint(s)`);
  if (parse.entities.length) out.push(`Define ${parse.entities.length} entity/entities`);
  if (parse.exports.length) out.push(`Export ${parse.exports.slice(0, 5).join(", ")}`);
  if (parse.imports.length) out.push(`Depend on ${Math.min(parse.imports.length, 8)} modules`);
  if (/test|spec/i.test(parse.file.relativePath)) out.push("Provide automated tests");
  if (out.length === 0) out.push(purpose);
  return out.slice(0, 6);
}

function inferInputs(parse: ParseResult): string[] {
  const inputs: string[] = [];
  for (const imp of parse.imports.slice(0, 10)) {
    inputs.push(imp.source);
  }
  return inputs;
}

function inferLayer(rel: string, roles: NodeKind[]): ArchitecturalLayer {
  const p = toPosix(rel).toLowerCase();
  if (p.includes("/test") || p.includes("__tests__") || p.includes(".spec.") || p.includes(".test."))
    return "test";
  if (p.includes("/domain/")) return "domain";
  if (p.includes("/infrastructure/") || p.includes("/infra/") || roles.includes("repository"))
    return "infrastructure";
  if (p.includes("/application/") || p.includes("/usecase") || roles.includes("service"))
    return "application";
  if (
    p.includes("/components/") ||
    p.includes("/pages/") ||
    p.includes("/views/") ||
    p.includes("/ui/") ||
    roles.includes("component")
  )
    return "presentation";
  if (p.includes("/config/") || p.includes(".config.")) return "config";
  if (p.includes("/shared/") || p.includes("/common/") || p.includes("/utils/")) return "shared";
  if (roles.includes("controller") || roles.includes("route")) return "presentation";
  return "unknown";
}

function resolveRelativeImport(fromFile: string, spec: string): string | undefined {
  const dir = path.posix.dirname(fromFile);
  let resolved = toPosix(path.posix.normalize(path.posix.join(dir, spec)));
  if (resolved.startsWith("../") || resolved === "..") return undefined;
  // strip extension ambiguity — keep as logical path
  return resolved.replace(/\\/g, "/");
}

function majority<T extends string>(items: T[]): T | undefined {
  if (!items.length) return undefined;
  const counts = new Map<T, number>();
  for (const i of items) counts.set(i, (counts.get(i) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
}
