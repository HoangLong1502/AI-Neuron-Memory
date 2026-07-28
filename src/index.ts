/**
 * NeuroGraph — public API for programmatic use.
 *
 * @example
 * ```ts
 * import { BuildKnowledgeGraphUseCase } from "neurograph";
 * const result = await new BuildKnowledgeGraphUseCase().execute({ root: "." });
 * ```
 */
export { BuildKnowledgeGraphUseCase } from "./application/usecases/build-graph.js";
export type { BuildOptions, BuildResult, ProgressEvent } from "./application/usecases/build-graph.js";

export type * from "./domain/entities/index.js";
export type * from "./domain/ports/index.js";
export type * from "./shared/types/index.js";

export { DefaultProjectDetector } from "./infrastructure/scanner/detector.js";
export { FileSystemScanner } from "./infrastructure/scanner/scanner.js";
export { DefaultParserRegistry } from "./infrastructure/parser/registry.js";
export { TypeScriptParser } from "./infrastructure/parser/plugins/typescript.js";
export { PythonParser } from "./infrastructure/parser/plugins/python.js";
export { SemanticGraphBuilder } from "./infrastructure/graph/builder.js";
export { AiContextGenerator } from "./infrastructure/context/generator.js";
export { MultiFormatExporter } from "./infrastructure/export/exporter.js";
export { FuzzySearchIndex, LocalAiAssistant } from "./infrastructure/search/search.js";
export { PluginEngine } from "./infrastructure/plugins/engine.js";
export { FileCacheManager } from "./infrastructure/cache/cache.js";
export {
  buildNeuronMap,
  neuronMapToMarkdown,
} from "./infrastructure/neuron/build-neuron-map.js";
export type {
  NeuronMap,
  NeuronNode,
  Synapse,
} from "./infrastructure/neuron/build-neuron-map.js";
export {
  renderNeuron3DHtml,
  toForceGraph3D,
} from "./infrastructure/neuron/render-3d.js";
export { RealtimeProjectWatcher } from "./infrastructure/neuron/realtime-watcher.js";

export { CONTEXT_OUTPUT_DIR, CACHE_DIR, GRAPH_VERSION } from "./shared/constants.js";
