import { describe, expect, it } from "vitest";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DefaultProjectDetector } from "../src/infrastructure/scanner/detector.js";
import { TypeScriptParser } from "../src/infrastructure/parser/plugins/typescript.js";
import { HeuristicSummarizer } from "../src/infrastructure/summarizer/summarizer.js";
import { SemanticGraphBuilder } from "../src/infrastructure/graph/builder.js";
import { nodeId, estimateTokens, truncateSummary } from "../src/shared/utils/index.js";
import type { FileAnalysis, FolderAnalysis, ParseResult, ProjectInfo } from "../src/domain/entities/index.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const fixtureRoot = path.join(__dirname, "fixtures", "mini-app");

describe("utils", () => {
  it("builds stable node ids", () => {
    expect(nodeId("file", "src/a.ts")).toBe("file:src/a.ts");
  });

  it("estimates tokens and truncates summaries", () => {
    expect(estimateTokens("abcd")).toBe(1);
    const long = "word ".repeat(200);
    expect(truncateSummary(long, 10).endsWith("...")).toBe(true);
  });
});

describe("project detector", () => {
  it("detects react/node from fixture package.json", async () => {
    const detector = new DefaultProjectDetector();
    const info = await detector.detect(fixtureRoot);
    expect(info.types).toContain("react");
    expect(info.languages).toContain("typescript");
  });
});

describe("typescript parser", () => {
  it("extracts imports, exports, and roles from AST", async () => {
    const parser = new TypeScriptParser();
    const content = `
import { SeatRepository } from "./SeatRepository";
import { PaymentService } from "../payment/PaymentService";

export class BookingService {
  async createBooking() {}
  async cancelBooking() {}
}

export function useBooking() {
  return null;
}
`;
    const file = {
      path: "/x/BookingService.ts",
      relativePath: "services/BookingService.ts",
      language: "typescript" as const,
      hash: "abc",
      size: content.length,
      mtimeMs: 0,
    };
    const result = await parser.parse(file, content);
    expect(result.imports.length).toBe(2);
    expect(result.exports).toContain("BookingService");
    expect(result.roles).toContain("service");
    expect(result.symbols.some((s) => s.kind === "hook")).toBe(true);
  });
});

describe("summarizer + graph builder", () => {
  it("builds a compact knowledge graph with edges", () => {
    const project: ProjectInfo = {
      root: fixtureRoot,
      name: "mini-app",
      types: ["react"],
      primaryType: "react",
      languages: ["typescript"],
      frameworks: ["react"],
    };

    const file: FileAnalysis = {
      id: nodeId("file", "services/BookingService.ts"),
      path: path.join(fixtureRoot, "services/BookingService.ts"),
      relativePath: "services/BookingService.ts",
      language: "typescript",
      hash: "1",
      size: 100,
      purpose: "Booking business logic",
      responsibilities: ["Reserve seats", "Call payment"],
      inputs: ["./SeatRepository"],
      outputs: ["createBooking", "cancelBooking"],
      exports: ["BookingService", "createBooking", "cancelBooking"],
      imports: [],
      symbols: [],
      dependencies: ["repositories/SeatRepository.ts"],
      importedBy: ["controllers/BookingController.ts"],
      businessDomain: "booking",
      layer: "application",
      related: [],
      summary: "Handles booking operations.",
      roles: ["service"],
    };

    const folder: FolderAnalysis = {
      id: nodeId("folder", "services"),
      path: "services",
      relativePath: "services",
      purpose: "Business logic",
      responsibilities: ["Orchestrate domain ops"],
      relatedModules: ["booking"],
      fileIds: [file.id],
      children: [],
      layer: "application",
      businessDomain: "booking",
      summary: "Services folder",
    };

    const parse: ParseResult = {
      file: {
        path: file.path,
        relativePath: file.relativePath,
        language: "typescript",
        hash: "1",
        size: 100,
        mtimeMs: 0,
      },
      imports: [],
      exports: file.exports,
      symbols: [],
      roles: ["service"],
      apis: [],
      entities: [],
    };

    const graph = new SemanticGraphBuilder().build({
      project,
      files: [file],
      folders: [folder],
      modules: [
        {
          id: nodeId("module", "booking"),
          name: "Booking",
          purpose: "Booking capability",
          entryPoints: [file.relativePath],
          relatedApis: [],
          relatedDb: [],
          relatedUi: [],
          relatedServices: [file.relativePath],
          fileIds: [file.id],
          summary: "Booking module",
        },
      ],
      parses: [parse],
    });

    expect(graph.nodes.length).toBeGreaterThan(2);
    expect(graph.edges.length).toBeGreaterThan(0);
    expect(graph.stats.fileCount).toBe(1);
    expect(graph.tokenMap.length).toBe(graph.nodes.length);

    const summarizer = new HeuristicSummarizer();
    const s = summarizer.summarizeFile(
      { ...file, summary: undefined as never },
      ""
    );
    expect(s.length).toBeGreaterThan(10);
  });
});
