/** Default directories and patterns ignored during project scans. */
export const DEFAULT_IGNORE = [
  "**/node_modules/**",
  "**/.git/**",
  "**/.next/**",
  "**/dist/**",
  "**/coverage/**",
  "**/build/**",
  "**/vendor/**",
  "**/target/**",
  "**/logs/**",
  "**/tmp/**",
  "**/.ai-context/**",
  "**/.neurograph/**",
  "**/__pycache__/**",
  "**/.venv/**",
  "**/venv/**",
  "**/bin/**",
  "**/obj/**",
  "**/.turbo/**",
  "**/.cache/**",
  "**/out/**",
  "**/*.min.js",
  "**/*.min.css",
  "**/*.map",
  "**/*.lock",
  "**/package-lock.json",
  "**/yarn.lock",
  "**/pnpm-lock.yaml",
  "**/Cargo.lock",
  "**/go.sum",
];

export const SOURCE_EXTENSIONS = new Set([
  ".ts",
  ".tsx",
  ".js",
  ".jsx",
  ".mjs",
  ".cjs",
  ".py",
  ".go",
  ".java",
  ".rs",
  ".cs",
  ".php",
  ".sql",
  ".graphql",
  ".gql",
  ".vue",
  ".svelte",
  ".kt",
  ".scala",
  ".rb",
]);

export const CONTEXT_OUTPUT_DIR = ".ai-context";
export const CACHE_DIR = ".neurograph";
export const CACHE_FILE = "cache.json";
export const GRAPH_VERSION = "1.0.0";

export const FOLDER_PURPOSE_MAP: Record<string, { purpose: string; responsibilities: string[] }> = {
  pages: {
    purpose: "UI pages and route-level views",
    responsibilities: ["Render page layouts", "Wire page-level data", "Handle route params"],
  },
  app: {
    purpose: "Application entry and routing shell",
    responsibilities: ["Bootstrap app", "Define routes", "Provide root layout"],
  },
  components: {
    purpose: "Reusable UI components",
    responsibilities: ["Render UI primitives", "Encapsulate presentation logic"],
  },
  services: {
    purpose: "Business logic and application services",
    responsibilities: ["Orchestrate domain operations", "Coordinate repositories and APIs"],
  },
  repositories: {
    purpose: "Database and persistence access",
    responsibilities: ["Query/persist entities", "Abstract storage details"],
  },
  controllers: {
    purpose: "HTTP/API request handlers",
    responsibilities: ["Validate requests", "Delegate to services", "Return responses"],
  },
  models: {
    purpose: "Domain or data models",
    responsibilities: ["Define entity shapes", "Hold domain invariants"],
  },
  entities: {
    purpose: "Database entities / ORM models",
    responsibilities: ["Map tables to objects", "Declare relations"],
  },
  hooks: {
    purpose: "Reusable React hooks",
    responsibilities: ["Encapsulate stateful logic", "Share side-effect patterns"],
  },
  middleware: {
    purpose: "Request/response middleware",
    responsibilities: ["Cross-cutting concerns", "Auth, logging, validation"],
  },
  routes: {
    purpose: "Route definitions",
    responsibilities: ["Map URLs to handlers", "Group API surfaces"],
  },
  store: {
    purpose: "Client state management",
    responsibilities: ["Hold shared UI/domain state", "Expose selectors and actions"],
  },
  stores: {
    purpose: "Client state management",
    responsibilities: ["Hold shared UI/domain state", "Expose selectors and actions"],
  },
  context: {
    purpose: "React context providers",
    responsibilities: ["Share state via context", "Provide domain-scoped values"],
  },
  utils: {
    purpose: "Shared utility helpers",
    responsibilities: ["Pure helpers", "Cross-cutting utilities"],
  },
  lib: {
    purpose: "Shared libraries and helpers",
    responsibilities: ["Reusable infrastructure", "Shared utilities"],
  },
  api: {
    purpose: "API layer",
    responsibilities: ["Expose HTTP endpoints", "Serialize responses"],
  },
  domain: {
    purpose: "Domain layer",
    responsibilities: ["Business rules", "Domain entities and policies"],
  },
  infrastructure: {
    purpose: "Infrastructure adapters",
    responsibilities: ["External systems", "Persistence and messaging"],
  },
  tests: {
    purpose: "Test suites",
    responsibilities: ["Verify behavior", "Regression coverage"],
  },
  __tests__: {
    purpose: "Test suites",
    responsibilities: ["Verify behavior", "Regression coverage"],
  },
};
