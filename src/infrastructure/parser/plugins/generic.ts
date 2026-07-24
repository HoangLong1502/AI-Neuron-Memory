import type { LanguageParser } from "../../../domain/ports/index.js";
import type {
  ApiEndpoint,
  ImportRef,
  ParseResult,
  ScannedFile,
  SymbolInfo,
} from "../../../domain/entities/index.js";
import type { Language, NodeKind } from "../../../shared/types/index.js";
import { nodeId } from "../../../shared/utils/index.js";

interface LangConfig {
  id: string;
  languages: Language[];
  extensions: string[];
  importRe: RegExp;
  classRe: RegExp;
  funcRe: RegExp;
  interfaceRe?: RegExp;
  routeHints?: RegExp[];
}

const CONFIGS: LangConfig[] = [
  {
    id: "go",
    languages: ["go"],
    extensions: [".go"],
    importRe: /^\s*(?:import\s+(?:\(\s*)?|"([^"]+)"|(\w+)\s+"([^"]+)")/gm,
    classRe: /^type\s+(\w+)\s+struct\b/gm,
    funcRe: /^func\s+(?:\([\w\s*]+\)\s+)?(\w+)\s*\(/gm,
    interfaceRe: /^type\s+(\w+)\s+interface\b/gm,
    routeHints: [
      /\.(?:GET|POST|PUT|PATCH|DELETE|HandleFunc)\(\s*"([^"]+)"/g,
      /mux\.Handle(?:Func)?\(\s*"([^"]+)"/g,
      /@(?:GET|POST|PUT|PATCH|DELETE)\("([^"]+)"\)/g,
    ],
  },
  {
    id: "java",
    languages: ["java"],
    extensions: [".java"],
    importRe: /^import\s+(?:static\s+)?([\w.]+)\s*;/gm,
    classRe: /^(?:public\s+)?(?:abstract\s+)?(?:final\s+)?class\s+(\w+)/gm,
    funcRe: /(?:public|private|protected)\s+(?:static\s+)?[\w<>[\]]+\s+(\w+)\s*\(/gm,
    interfaceRe: /^(?:public\s+)?interface\s+(\w+)/gm,
    routeHints: [
      /@(?:Get|Post|Put|Patch|Delete|Request)Mapping\s*\(\s*(?:value\s*=\s*)?"([^"]+)"/g,
      /@(?:Get|Post|Put|Delete)Mapping\b/g,
    ],
  },
  {
    id: "rust",
    languages: ["rust"],
    extensions: [".rs"],
    importRe: /^use\s+([\w:]+)(?:\s*::\s*\{([^}]+)\})?/gm,
    classRe: /^(?:pub\s+)?struct\s+(\w+)/gm,
    funcRe: /^(?:pub\s+)?(?:async\s+)?fn\s+(\w+)/gm,
    interfaceRe: /^(?:pub\s+)?trait\s+(\w+)/gm,
    routeHints: [/\.(?:get|post|put|patch|delete)\(\s*"([^"]+)"/g, /#\[(?:get|post|put|delete)\("([^"]+)"\)\]/g],
  },
  {
    id: "csharp",
    languages: ["csharp"],
    extensions: [".cs"],
    importRe: /^using\s+([\w.]+)\s*;/gm,
    classRe: /^(?:public\s+|internal\s+)?(?:abstract\s+|sealed\s+)?(?:partial\s+)?class\s+(\w+)/gm,
    funcRe: /(?:public|private|protected|internal)\s+(?:async\s+)?[\w<>[\]]+\s+(\w+)\s*\(/gm,
    interfaceRe: /^(?:public\s+)?interface\s+(\w+)/gm,
    routeHints: [
      /\[Http(Get|Post|Put|Patch|Delete)(?:\(\s*"([^"]*)"\s*\))?\]/g,
      /\[Route\(\s*"([^"]+)"\s*\)\]/g,
      /Map(Get|Post|Put|Delete)\(\s*"([^"]+)"/g,
    ],
  },
  {
    id: "php",
    languages: ["php"],
    extensions: [".php"],
    importRe: /^use\s+([\w\\]+)(?:\s+as\s+\w+)?\s*;/gm,
    classRe: /^(?:abstract\s+|final\s+)?class\s+(\w+)/gm,
    funcRe: /^\s*(?:public|private|protected)?\s*function\s+(\w+)\s*\(/gm,
    interfaceRe: /^interface\s+(\w+)/gm,
    routeHints: [
      /Route::(get|post|put|patch|delete)\(\s*['"]([^'"]+)['"]/gi,
      /#\[Route\(\s*['"]([^'"]+)['"]/g,
    ],
  },
  {
    id: "sql",
    languages: ["sql"],
    extensions: [".sql"],
    importRe: /$a/, // never matches
    classRe: /CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?[`"[]?(\w+)/gi,
    funcRe: /$a/,
  },
  {
    id: "graphql",
    languages: ["graphql"],
    extensions: [".graphql", ".gql"],
    importRe: /$a/,
    classRe: /(?:type|interface|input|enum)\s+(\w+)/g,
    funcRe: /^\s+(\w+)\s*(?:\([^)]*\))?\s*:/gm,
  },
];

export function createGenericParsers(): LanguageParser[] {
  return CONFIGS.map((cfg) => new GenericLanguageParser(cfg));
}

class GenericLanguageParser implements LanguageParser {
  readonly id: string;
  readonly languages: Language[];
  readonly extensions: string[];

  constructor(private readonly cfg: LangConfig) {
    this.id = cfg.id;
    this.languages = cfg.languages;
    this.extensions = cfg.extensions;
  }

  canParse(file: ScannedFile): boolean {
    return this.extensions.some((e) => file.relativePath.endsWith(e));
  }

  async parse(file: ScannedFile, content: string): Promise<ParseResult> {
    const fileId = nodeId("file", file.relativePath);
    const imports: ImportRef[] = [];
    const exports: string[] = [];
    const symbols: SymbolInfo[] = [];
    const roles = new Set<NodeKind>();
    const apis: ApiEndpoint[] = [];
    const entities: { id: string; name: string; fields: string[]; relations: []; fileId: string; summary: string }[] = [];

    const importRe = new RegExp(this.cfg.importRe.source, this.cfg.importRe.flags);
    let m: RegExpExecArray | null;
    while ((m = importRe.exec(content))) {
      const source = m[1] || m[3] || m[0];
      imports.push({
        source,
        specifiers: m[2] ? m[2].split(",").map((s) => s.trim()) : [],
        isRelative: source.startsWith(".") || source.startsWith("./"),
      });
    }

    const classRe = new RegExp(this.cfg.classRe.source, this.cfg.classRe.flags);
    while ((m = classRe.exec(content))) {
      const name = m[1];
      const kind = inferClassRole(name, file.relativePath, this.cfg.id);
      symbols.push({
        id: nodeId(kind, file.relativePath, name),
        name,
        kind,
        fileId,
        exported: true,
        summary: `${kind} ${name}`,
      });
      exports.push(name);
      roles.add(kind);
      if (kind === "entity" || this.cfg.id === "sql") {
        entities.push({
          id: nodeId("entity", name),
          name,
          fields: [],
          relations: [],
          fileId,
          summary: `Entity/table ${name}`,
        });
        roles.add("entity");
      }
    }

    if (this.cfg.interfaceRe) {
      const ire = new RegExp(this.cfg.interfaceRe.source, this.cfg.interfaceRe.flags);
      while ((m = ire.exec(content))) {
        symbols.push({
          id: nodeId("interface", file.relativePath, m[1]),
          name: m[1],
          kind: "interface",
          fileId,
          exported: true,
          summary: `Interface ${m[1]}`,
        });
        exports.push(m[1]);
        roles.add("interface");
      }
    }

    const funcRe = new RegExp(this.cfg.funcRe.source, this.cfg.funcRe.flags);
    while ((m = funcRe.exec(content))) {
      const name = m[1];
      if (!name || name === "if" || name === "for" || name === "while") continue;
      symbols.push({
        id: nodeId("function", file.relativePath, name),
        name,
        kind: "function",
        fileId,
        exported: true,
        summary: `Function ${name}`,
      });
      exports.push(name);
      roles.add("function");
    }

    if (this.cfg.routeHints) {
      for (const hint of this.cfg.routeHints) {
        const re = new RegExp(hint.source, hint.flags);
        while ((m = re.exec(content))) {
          const method = (m[1] && /^[A-Z]/i.test(m[1]) ? m[1].toUpperCase() : "GET");
          const routePath = m[2] || m[1] || "/";
          if (!String(routePath).startsWith("/") && !m[2]) continue;
          const p = String(routePath).startsWith("/") ? String(routePath) : `/${routePath}`;
          apis.push({
            id: nodeId("api", method, p, file.relativePath),
            method,
            path: p,
            handler: file.relativePath,
            summary: `${method} ${p}`,
          });
          roles.add("api");
          roles.add("route");
        }
      }
    }

    applyPathRoles(file.relativePath, roles);

    return {
      file,
      imports,
      exports: [...new Set(exports)],
      symbols,
      roles: [...roles],
      apis,
      entities: entities as ParseResult["entities"],
    };
  }
}

function inferClassRole(name: string, filePath: string, lang: string): NodeKind {
  const lower = `${name} ${filePath}`.toLowerCase();
  if (lower.includes("controller")) return "controller";
  if (lower.includes("service")) return "service";
  if (lower.includes("repository") || lower.includes("repo")) return "repository";
  if (lower.includes("middleware") || lower.includes("interceptor")) return "middleware";
  if (lower.includes("entity") || lower.includes("model") || lang === "sql") return "entity";
  if (lower.includes("component")) return "component";
  return "class";
}

function applyPathRoles(rel: string, roles: Set<NodeKind>): void {
  const p = rel.toLowerCase();
  if (p.includes("controller")) roles.add("controller");
  if (p.includes("service")) roles.add("service");
  if (p.includes("repository") || p.includes("/repo/")) roles.add("repository");
  if (p.includes("middleware")) roles.add("middleware");
  if (p.includes("entity") || p.includes("model")) roles.add("entity");
}
