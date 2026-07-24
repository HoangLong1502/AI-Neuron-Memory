import type { LanguageParser } from "../../../domain/ports/index.js";
import type {
  ApiEndpoint,
  DbEntity,
  ImportRef,
  ParseResult,
  ScannedFile,
  SymbolInfo,
} from "../../../domain/entities/index.js";
import type { NodeKind } from "../../../shared/types/index.js";
import { nodeId } from "../../../shared/utils/index.js";

/**
 * Lightweight structural parser for Python (AST via regex heuristics).
 * Production plugins can swap in `tree-sitter` / `python-ast` bindings.
 */
export class PythonParser implements LanguageParser {
  readonly id = "python";
  readonly languages = ["python"] as const;
  readonly extensions = [".py"];

  canParse(file: ScannedFile): boolean {
    return file.relativePath.endsWith(".py");
  }

  async parse(file: ScannedFile, content: string): Promise<ParseResult> {
    const fileId = nodeId("file", file.relativePath);
    const imports: ImportRef[] = [];
    const exports: string[] = [];
    const symbols: SymbolInfo[] = [];
    const roles = new Set<NodeKind>();
    const apis: ApiEndpoint[] = [];
    const entities: DbEntity[] = [];

    for (const line of content.split(/\r?\n/)) {
      const imp = line.match(/^\s*(?:from\s+(\S+)\s+)?import\s+(.+)$/);
      if (imp) {
        const source = imp[1] ?? imp[2].split(",")[0].trim().split(" ")[0];
        const specs = imp[2].split(",").map((s) => s.trim().split(/\s+as\s+/)[0].trim());
        imports.push({
          source,
          specifiers: specs,
          isRelative: source.startsWith("."),
        });
      }

      const cls = line.match(/^class\s+(\w+)/);
      if (cls) {
        const name = cls[1];
        const kind = inferRole(name, file.relativePath);
        symbols.push({
          id: nodeId(kind, file.relativePath, name),
          name,
          kind,
          fileId,
          exported: true,
          signature: `class ${name}`,
          summary: `${kind} ${name}`,
        });
        exports.push(name);
        roles.add(kind);
        if (kind === "entity") {
          entities.push({
            id: nodeId("entity", name),
            name,
            fields: [],
            relations: [],
            fileId,
            summary: `Entity ${name}`,
          });
        }
      }

      const fn = line.match(/^def\s+(\w+)\s*\(/);
      if (fn) {
        const name = fn[1];
        symbols.push({
          id: nodeId("function", file.relativePath, name),
          name,
          kind: "function",
          fileId,
          exported: !name.startsWith("_"),
          signature: `def ${name}()`,
          summary: `Function ${name}`,
        });
        if (!name.startsWith("_")) exports.push(name);
        roles.add("function");
      }

      // FastAPI / Flask routes
      const route = line.match(/@(?:app|router)\.(get|post|put|patch|delete)\(\s*['"]([^'"]+)['"]/i);
      if (route) {
        roles.add("route");
        roles.add("api");
        apis.push({
          id: nodeId("api", route[1].toUpperCase(), route[2], file.relativePath),
          method: route[1].toUpperCase(),
          path: route[2],
          handler: file.relativePath,
          summary: `${route[1].toUpperCase()} ${route[2]}`,
        });
      }

      const django = line.match(/path\(\s*['"]([^'"]+)['"]/);
      if (django) {
        roles.add("route");
        apis.push({
          id: nodeId("api", "GET", django[1], file.relativePath),
          method: "GET",
          path: "/" + django[1].replace(/^\//, ""),
          handler: file.relativePath,
          summary: `Route ${django[1]}`,
        });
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
      entities,
    };
  }
}

function inferRole(name: string, filePath: string): NodeKind {
  const lower = `${name} ${filePath}`.toLowerCase();
  if (lower.includes("controller") || lower.includes("viewset") || lower.includes("view"))
    return "controller";
  if (lower.includes("service")) return "service";
  if (lower.includes("repository") || lower.includes("repo")) return "repository";
  if (lower.includes("model") || lower.includes("entity")) return "entity";
  if (lower.includes("middleware")) return "middleware";
  return "class";
}

function applyPathRoles(rel: string, roles: Set<NodeKind>): void {
  const p = rel.toLowerCase();
  if (p.includes("/views/") || p.includes("/controllers/")) roles.add("controller");
  if (p.includes("/services/")) roles.add("service");
  if (p.includes("/models/")) roles.add("entity");
  if (p.includes("/repositories/")) roles.add("repository");
  if (p.includes("/middleware/")) roles.add("middleware");
  if (p.includes("/urls") || p.includes("/routes/")) roles.add("route");
}
