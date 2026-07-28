import { describe, expect, it } from "vitest";
import { buildNeuronMap } from "../src/infrastructure/neuron/build-neuron-map.js";
import { SemanticGraphBuilder } from "../src/infrastructure/graph/builder.js";
import { nodeId } from "../src/shared/utils/index.js";
import type { FileAnalysis, KnowledgeGraph } from "../src/domain/entities/index.js";

function file(rel: string, deps: string[], importedBy: string[]): FileAnalysis {
  return {
    id: nodeId("file", rel),
    path: rel,
    relativePath: rel,
    language: "typescript",
    hash: "x",
    size: 40,
    purpose: `Purpose of ${rel}`,
    responsibilities: ["r"],
    inputs: deps,
    outputs: [],
    exports: ["ex"],
    imports: [],
    symbols: [],
    dependencies: deps,
    importedBy,
    businessDomain: rel.includes("booking") || rel.includes("Booking") ? "booking" : "core",
    layer: "application",
    related: deps,
    summary: `Summary ${rel}`,
    roles: rel.includes("Service") ? ["service"] : rel.includes("Repository") ? ["repository"] : ["controller"],
  };
}

describe("neuron map", () => {
  it("maps file-to-file synapses with descriptions", () => {
    const a = file("services/BookingService.ts", ["repositories/SeatRepository.ts"], [
      "controllers/BookingController.ts",
    ]);
    const b = file("repositories/SeatRepository.ts", [], ["services/BookingService.ts"]);
    const c = file("controllers/BookingController.ts", ["services/BookingService.ts"], []);

    const graph: KnowledgeGraph = new SemanticGraphBuilder().build({
      project: {
        root: "/tmp",
        name: "demo",
        types: ["react"],
        primaryType: "react",
        languages: ["typescript"],
        frameworks: [],
      },
      files: [a, b, c],
      folders: [],
      modules: [],
      parses: [],
    });

    const map = buildNeuronMap(graph);
    expect(map.neurons.length).toBe(3);
    expect(map.synapses.length).toBeGreaterThan(0);
    expect(map.synapses.some((s) => s.fromPath.includes("BookingService"))).toBe(true);
    expect(map.synapses.every((s) => s.description.length > 10)).toBe(true);
    expect(map.hubs.length).toBeGreaterThan(0);
  });
});
