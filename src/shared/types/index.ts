/** Core node kinds in the NeuroGraph semantic graph. */
export type NodeKind =
  | "project"
  | "folder"
  | "file"
  | "module"
  | "class"
  | "interface"
  | "function"
  | "variable"
  | "export"
  | "import"
  | "hook"
  | "controller"
  | "service"
  | "repository"
  | "component"
  | "route"
  | "middleware"
  | "entity"
  | "api"
  | "sql"
  | "graphql"
  | "context"
  | "store"
  | "injection"
  | "database"
  | "flow"
  | "step";

/** Relationship kinds between semantic nodes. */
export type EdgeKind =
  | "imports"
  | "calls"
  | "extends"
  | "implements"
  | "injects"
  | "uses"
  | "owns"
  | "renders"
  | "belongsTo"
  | "contains"
  | "dependsOn"
  | "exposes"
  | "persists"
  | "flowsTo"
  | "relatedTo";

/** Architectural layers inferred from path/role heuristics. */
export type ArchitecturalLayer =
  | "presentation"
  | "application"
  | "domain"
  | "infrastructure"
  | "shared"
  | "config"
  | "test"
  | "unknown";

/** Supported project ecosystems. */
export type ProjectType =
  | "react"
  | "nextjs"
  | "vue"
  | "angular"
  | "node"
  | "express"
  | "nestjs"
  | "spring-boot"
  | "python"
  | "django"
  | "flask"
  | "fastapi"
  | "go"
  | "rust"
  | "csharp"
  | "laravel"
  | "unknown";

export type Language =
  | "typescript"
  | "javascript"
  | "python"
  | "go"
  | "java"
  | "rust"
  | "csharp"
  | "php"
  | "sql"
  | "graphql"
  | "other";

export type GraphView =
  | "neural"
  | "module"
  | "folder"
  | "dependency"
  | "business"
  | "api"
  | "database"
  | "execution";

export type ExportFormat =
  | "markdown"
  | "json"
  | "yaml"
  | "mermaid"
  | "graphviz"
  | "svg"
  | "png";
