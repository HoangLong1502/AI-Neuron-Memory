import { parse } from "@babel/parser";
import _traverse from "@babel/traverse";
import type * as t from "@babel/types";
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

// ESM interop for babel traverse
const traverse = ((_traverse as unknown as { default?: typeof _traverse }).default ??
  _traverse) as typeof _traverse;

export class TypeScriptParser implements LanguageParser {
  readonly id = "typescript";
  readonly languages = ["typescript", "javascript"] as const;
  readonly extensions = [".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs"];

  canParse(file: ScannedFile): boolean {
    return this.extensions.some((e) => file.relativePath.endsWith(e));
  }

  async parse(file: ScannedFile, content: string): Promise<ParseResult> {
    const imports: ImportRef[] = [];
    const exports: string[] = [];
    const symbols: SymbolInfo[] = [];
    const roles = new Set<NodeKind>();
    const apis: ApiEndpoint[] = [];
    const entities: DbEntity[] = [];

    let ast: t.File;
    try {
      ast = parse(content, {
        sourceType: "unambiguous",
        plugins: [
          "typescript",
          "jsx",
          "decorators-legacy",
          "classProperties",
          "dynamicImport",
          "optionalChaining",
          "nullishCoalescingOperator",
        ],
        errorRecovery: true,
      });
    } catch {
      return heuristicParse(file, content);
    }

    const fileId = nodeId("file", file.relativePath);

    traverse(ast, {
      ImportDeclaration(path) {
        const source = path.node.source.value;
        const specifiers = path.node.specifiers.map((s) => {
          if (s.type === "ImportDefaultSpecifier") return s.local.name;
          if (s.type === "ImportNamespaceSpecifier") return `* as ${s.local.name}`;
          return s.imported.type === "Identifier" ? s.imported.name : s.local.name;
        });
        imports.push({
          source,
          specifiers,
          isRelative: source.startsWith(".") || source.startsWith("/"),
        });
      },

      ExportNamedDeclaration(path) {
        if (path.node.declaration) {
          collectDeclExports(path.node.declaration, exports, symbols, fileId, roles);
        }
        for (const spec of path.node.specifiers) {
          if (spec.exported.type === "Identifier") {
            exports.push(spec.exported.name);
          }
        }
      },

      ExportDefaultDeclaration(path) {
        exports.push("default");
        const decl = path.node.declaration;
        if (decl.type === "Identifier") {
          symbols.push({
            id: nodeId("export", file.relativePath, "default"),
            name: decl.name,
            kind: "export",
            fileId,
            exported: true,
            summary: `Default export ${decl.name}`,
          });
        } else if (
          decl.type === "FunctionDeclaration" ||
          decl.type === "ClassDeclaration"
        ) {
          const name = decl.id?.name ?? "default";
          const kind: NodeKind =
            decl.type === "ClassDeclaration" ? "class" : "function";
          symbols.push({
            id: nodeId(kind, file.relativePath, name),
            name,
            kind,
            fileId,
            exported: true,
            summary: `Default ${kind} ${name}`,
          });
          roles.add(kind);
          exports.push(name);
        }
      },

      FunctionDeclaration(path) {
        if (path.parent.type === "ExportNamedDeclaration") return;
        const name = path.node.id?.name;
        if (!name) return;
        const kind = inferFunctionRole(name, file.relativePath);
        symbols.push({
          id: nodeId(kind, file.relativePath, name),
          name,
          kind,
          fileId,
          line: path.node.loc?.start.line,
          signature: `function ${name}()`,
          exported: false,
          summary: `${kind} ${name}`,
        });
        roles.add(kind);
        detectHook(name, roles);
      },

      ClassDeclaration(path) {
        if (path.parent.type === "ExportNamedDeclaration") return;
        const name = path.node.id?.name;
        if (!name) return;
        const kind = inferClassRole(name, file.relativePath);
        symbols.push({
          id: nodeId(kind, file.relativePath, name),
          name,
          kind,
          fileId,
          line: path.node.loc?.start.line,
          signature: `class ${name}`,
          exported: false,
          summary: `${kind} ${name}`,
        });
        roles.add(kind);
      },

      TSInterfaceDeclaration(path) {
        const name = path.node.id.name;
        symbols.push({
          id: nodeId("interface", file.relativePath, name),
          name,
          kind: "interface",
          fileId,
          line: path.node.loc?.start.line,
          exported: false,
          summary: `Interface ${name}`,
        });
        roles.add("interface");
      },

      VariableDeclarator(path) {
        if (path.node.id.type !== "Identifier") return;
        const name = path.node.id.name;
        if (name.startsWith("use") && /^use[A-Z]/.test(name)) {
          roles.add("hook");
          symbols.push({
            id: nodeId("hook", file.relativePath, name),
            name,
            kind: "hook",
            fileId,
            exported: false,
            summary: `React hook ${name}`,
          });
        }
        // Redux / Zustand / Context detection
        const init = path.node.init;
        if (init && init.type === "CallExpression") {
          const callee = getCalleeName(init);
          if (callee === "createContext") roles.add("context");
          if (callee === "create" || callee === "createStore") roles.add("store");
          if (callee === "createSlice" || callee === "configureStore") roles.add("store");
        }
      },

      CallExpression(path) {
        const callee = getCalleeName(path.node);
        // Express / Nest-style route registration
        if (["get", "post", "put", "patch", "delete", "all"].includes(callee)) {
          const arg0 = path.node.arguments[0];
          if (arg0 && arg0.type === "StringLiteral" && arg0.value.startsWith("/")) {
            const method = callee.toUpperCase();
            const apiPath = arg0.value;
            apis.push({
              id: nodeId("api", method, apiPath, file.relativePath),
              method,
              path: apiPath,
              handler: file.relativePath,
              summary: `${method} ${apiPath}`,
            });
            roles.add("route");
            roles.add("api");
          }
        }
        // NestJS decorators are handled via decorator visitor conceptually;
        // also catch router.METHOD patterns
      },

      Decorator(path) {
        const expr = path.node.expression;
        let name = "";
        let routePath = "";
        if (expr.type === "Identifier") name = expr.name;
        if (expr.type === "CallExpression") {
          name = getCalleeName(expr);
          const a0 = expr.arguments[0];
          if (a0?.type === "StringLiteral") routePath = a0.value;
        }
        const http = ["Get", "Post", "Put", "Patch", "Delete", "Options", "Head"];
        if (http.includes(name)) {
          roles.add("controller");
          roles.add("api");
          apis.push({
            id: nodeId("api", name.toUpperCase(), routePath || "/", file.relativePath),
            method: name.toUpperCase(),
            path: routePath || "/",
            handler: file.relativePath,
            controller: file.relativePath,
            summary: `${name.toUpperCase()} ${routePath || "/"}`,
          });
        }
        if (name === "Controller") roles.add("controller");
        if (name === "Injectable") roles.add("injection");
        if (name === "Inject") roles.add("injection");
        if (name === "Entity" || name === "Schema") {
          roles.add("entity");
          const entityName =
            (path.parent as t.ClassDeclaration).id?.name ?? "Entity";
          entities.push({
            id: nodeId("entity", entityName),
            name: entityName,
            fields: [],
            relations: [],
            fileId,
            summary: `DB entity ${entityName}`,
          });
        }
      },
    });

    // Path-based role hints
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

function collectDeclExports(
  decl: t.Declaration,
  exports: string[],
  symbols: SymbolInfo[],
  fileId: string,
  roles: Set<NodeKind>
): void {
  const rel = fileId.replace(/^file:/, "");
  if (decl.type === "FunctionDeclaration" && decl.id) {
    exports.push(decl.id.name);
    const kind = inferFunctionRole(decl.id.name, rel);
    symbols.push({
      id: nodeId(kind, rel, decl.id.name),
      name: decl.id.name,
      kind,
      fileId,
      exported: true,
      signature: `function ${decl.id.name}()`,
      summary: `Exported ${kind} ${decl.id.name}`,
    });
    roles.add(kind);
  } else if (decl.type === "ClassDeclaration" && decl.id) {
    exports.push(decl.id.name);
    const kind = inferClassRole(decl.id.name, rel);
    symbols.push({
      id: nodeId(kind, rel, decl.id.name),
      name: decl.id.name,
      kind,
      fileId,
      exported: true,
      signature: `class ${decl.id.name}`,
      summary: `Exported ${kind} ${decl.id.name}`,
    });
    roles.add(kind);
  } else if (decl.type === "VariableDeclaration") {
    for (const d of decl.declarations) {
      if (d.id.type === "Identifier") {
        exports.push(d.id.name);
        symbols.push({
          id: nodeId("variable", rel, d.id.name),
          name: d.id.name,
          kind: "variable",
          fileId,
          exported: true,
          summary: `Exported variable ${d.id.name}`,
        });
      }
    }
  } else if (decl.type === "TSInterfaceDeclaration") {
    exports.push(decl.id.name);
    symbols.push({
      id: nodeId("interface", rel, decl.id.name),
      name: decl.id.name,
      kind: "interface",
      fileId,
      exported: true,
      summary: `Exported interface ${decl.id.name}`,
    });
    roles.add("interface");
  } else if (decl.type === "TSTypeAliasDeclaration") {
    exports.push(decl.id.name);
  }
}

function getCalleeName(node: t.CallExpression): string {
  if (node.callee.type === "Identifier") return node.callee.name;
  if (node.callee.type === "MemberExpression" && node.callee.property.type === "Identifier") {
    return node.callee.property.name;
  }
  return "";
}

function inferClassRole(name: string, filePath: string): NodeKind {
  const lower = `${name} ${filePath}`.toLowerCase();
  if (lower.includes("controller")) return "controller";
  if (lower.includes("service")) return "service";
  if (lower.includes("repository") || lower.includes("repo")) return "repository";
  if (lower.includes("middleware")) return "middleware";
  if (lower.includes("entity") || lower.includes("model")) return "entity";
  if (/^[A-Z].*(Page|View|Screen|Component|Widget)$/.test(name)) return "component";
  return "class";
}

function inferFunctionRole(name: string, filePath: string): NodeKind {
  if (name.startsWith("use") && /^use[A-Z]/.test(name)) return "hook";
  if (/^[A-Z]/.test(name) && (filePath.includes("component") || filePath.endsWith(".tsx"))) {
    return "component";
  }
  return "function";
}

function detectHook(name: string, roles: Set<NodeKind>): void {
  if (name.startsWith("use") && /^use[A-Z]/.test(name)) roles.add("hook");
}

function applyPathRoles(rel: string, roles: Set<NodeKind>): void {
  const p = rel.toLowerCase();
  if (p.includes("/controllers/") || p.includes(".controller.")) roles.add("controller");
  if (p.includes("/services/") || p.includes(".service.")) roles.add("service");
  if (p.includes("/repositories/") || p.includes(".repository.") || p.includes(".repo."))
    roles.add("repository");
  if (p.includes("/components/") || p.includes("/ui/")) roles.add("component");
  if (p.includes("/hooks/")) roles.add("hook");
  if (p.includes("/middleware/")) roles.add("middleware");
  if (p.includes("/routes/") || p.includes("/api/")) roles.add("route");
  if (p.includes("/entities/") || p.includes("/models/")) roles.add("entity");
  if (p.includes("/context/")) roles.add("context");
  if (p.includes("/store") || p.includes("/stores/")) roles.add("store");
}

function heuristicParse(file: ScannedFile, content: string): ParseResult {
  const imports: ImportRef[] = [];
  const exports: string[] = [];
  const importRe = /import\s+(?:[\s\S]*?)\s+from\s+['"]([^'"]+)['"]/g;
  let m: RegExpExecArray | null;
  while ((m = importRe.exec(content))) {
    imports.push({
      source: m[1],
      specifiers: [],
      isRelative: m[1].startsWith("."),
    });
  }
  const exportRe = /export\s+(?:default\s+)?(?:async\s+)?(?:function|class|const|let|var|interface|type)\s+(\w+)/g;
  while ((m = exportRe.exec(content))) {
    exports.push(m[1]);
  }
  return {
    file,
    imports,
    exports,
    symbols: [],
    roles: [],
    apis: [],
    entities: [],
  };
}
