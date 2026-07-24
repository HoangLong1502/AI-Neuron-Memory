import type {
  ArchitecturalLayer,
  EdgeKind,
  Language,
  NodeKind,
  ProjectType,
} from "../../shared/types/index.js";

/** A semantic node in the knowledge graph — independently understandable. */
export interface SemanticNode {
  id: string;
  kind: NodeKind;
  name: string;
  path?: string;
  purpose: string;
  responsibilities: string[];
  inputs: string[];
  outputs: string[];
  exports: string[];
  dependencies: string[];
  importedBy: string[];
  businessDomain: string;
  layer: ArchitecturalLayer;
  related: string[];
  /** Concise summary — target < 100 tokens. */
  summary: string;
  metadata: Record<string, unknown>;
}

export interface SemanticEdge {
  id: string;
  source: string;
  target: string;
  kind: EdgeKind;
  weight?: number;
  label?: string;
  metadata?: Record<string, unknown>;
}

export interface SymbolInfo {
  id: string;
  name: string;
  kind: NodeKind;
  fileId: string;
  line?: number;
  column?: number;
  signature?: string;
  exported: boolean;
  summary: string;
}

export interface FileAnalysis {
  id: string;
  path: string;
  relativePath: string;
  language: Language;
  hash: string;
  size: number;
  purpose: string;
  responsibilities: string[];
  inputs: string[];
  outputs: string[];
  exports: string[];
  imports: ImportRef[];
  symbols: SymbolInfo[];
  dependencies: string[];
  importedBy: string[];
  businessDomain: string;
  layer: ArchitecturalLayer;
  related: string[];
  summary: string;
  roles: NodeKind[];
}

export interface ImportRef {
  source: string;
  specifiers: string[];
  isRelative: boolean;
  resolvedPath?: string;
}

export interface FolderAnalysis {
  id: string;
  path: string;
  relativePath: string;
  purpose: string;
  responsibilities: string[];
  relatedModules: string[];
  fileIds: string[];
  children: string[];
  layer: ArchitecturalLayer;
  businessDomain: string;
  summary: string;
}

export interface BusinessModule {
  id: string;
  name: string;
  purpose: string;
  entryPoints: string[];
  relatedApis: string[];
  relatedDb: string[];
  relatedUi: string[];
  relatedServices: string[];
  fileIds: string[];
  summary: string;
}

export interface ApiEndpoint {
  id: string;
  method: string;
  path: string;
  handler: string;
  controller?: string;
  service?: string;
  repository?: string;
  entity?: string;
  summary: string;
}

export interface DbEntity {
  id: string;
  name: string;
  table?: string;
  fields: string[];
  relations: Array<{ target: string; kind: string }>;
  fileId?: string;
  summary: string;
}

export interface FlowStep {
  id: string;
  name: string;
  order: number;
  relatedNodes: string[];
  summary: string;
}

export interface BusinessFlow {
  id: string;
  name: string;
  steps: FlowStep[];
  summary: string;
}

export interface ProjectInfo {
  root: string;
  name: string;
  types: ProjectType[];
  primaryType: ProjectType;
  languages: Language[];
  packageManager?: string;
  frameworks: string[];
}

export interface ScanResult {
  project: ProjectInfo;
  files: ScannedFile[];
  folders: string[];
  ignoredCount: number;
  scannedAt: string;
}

export interface ScannedFile {
  path: string;
  relativePath: string;
  language: Language;
  hash: string;
  size: number;
  mtimeMs: number;
}

export interface ParseResult {
  file: ScannedFile;
  imports: ImportRef[];
  exports: string[];
  symbols: SymbolInfo[];
  roles: NodeKind[];
  apis: ApiEndpoint[];
  entities: DbEntity[];
  raw?: unknown;
}

export interface KnowledgeGraph {
  version: string;
  generatedAt: string;
  project: ProjectInfo;
  nodes: SemanticNode[];
  edges: SemanticEdge[];
  files: FileAnalysis[];
  folders: FolderAnalysis[];
  modules: BusinessModule[];
  symbols: SymbolInfo[];
  apis: ApiEndpoint[];
  entities: DbEntity[];
  flows: BusinessFlow[];
  executionRoots: string[];
  tokenMap: TokenMapEntry[];
  stats: GraphStats;
}

export interface TokenMapEntry {
  nodeId: string;
  estimatedTokens: number;
  refs: string[];
}

export interface GraphStats {
  fileCount: number;
  folderCount: number;
  symbolCount: number;
  edgeCount: number;
  moduleCount: number;
  apiCount: number;
  entityCount: number;
  estimatedSourceTokens: number;
  estimatedContextTokens: number;
  tokenReductionPct: number;
}

export interface CacheEntry {
  hash: string;
  mtimeMs: number;
  parse?: ParseResult;
  analysis?: FileAnalysis;
  cachedAt: string;
}

export interface CacheStore {
  version: string;
  files: Record<string, CacheEntry>;
  graphHash?: string;
}
