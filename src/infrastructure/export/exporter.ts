import fs from "node:fs/promises";
import path from "node:path";
import yaml from "js-yaml";
import type { Exporter } from "../../domain/ports/index.js";
import type { KnowledgeGraph } from "../../domain/entities/index.js";
import type { ExportFormat, GraphView } from "../../shared/types/index.js";

export class MultiFormatExporter {
  private exporters: Map<ExportFormat, Exporter>;

  constructor() {
    this.exporters = new Map<ExportFormat, Exporter>([
      ["json", new JsonExporter()],
      ["yaml", new YamlExporter()],
      ["markdown", new MarkdownExporter()],
      ["mermaid", new MermaidExporter()],
      ["graphviz", new GraphvizExporter()],
      ["svg", new SvgExporter()],
      ["png", new PngExporter()],
    ]);
  }

  async export(
    graph: KnowledgeGraph,
    format: ExportFormat,
    outputPath: string,
    view?: GraphView
  ): Promise<void> {
    const exporter = this.exporters.get(format);
    if (!exporter) throw new Error(`Unsupported export format: ${format}`);
    await exporter.export(graph, outputPath, view);
  }
}

class JsonExporter implements Exporter {
  readonly format = "json" as const;
  async export(graph: KnowledgeGraph, outputPath: string): Promise<void> {
    await fs.writeFile(outputPath, JSON.stringify(graph, null, 2), "utf8");
  }
}

class YamlExporter implements Exporter {
  readonly format = "yaml" as const;
  async export(graph: KnowledgeGraph, outputPath: string): Promise<void> {
    const slim = {
      project: graph.project,
      stats: graph.stats,
      modules: graph.modules,
      apis: graph.apis,
      entities: graph.entities,
      flows: graph.flows,
      nodes: graph.nodes.map((n) => ({
        id: n.id,
        kind: n.kind,
        name: n.name,
        summary: n.summary,
      })),
      edges: graph.edges,
    };
    await fs.writeFile(outputPath, yaml.dump(slim), "utf8");
  }
}

class MarkdownExporter implements Exporter {
  readonly format = "markdown" as const;
  async export(graph: KnowledgeGraph, outputPath: string): Promise<void> {
    const md = [
      `# ${graph.project.name}`,
      "",
      `Generated: ${graph.generatedAt}`,
      "",
      `## Stats`,
      "",
      `- Files: ${graph.stats.fileCount}`,
      `- Modules: ${graph.stats.moduleCount}`,
      `- Edges: ${graph.stats.edgeCount}`,
      `- Token reduction: ${graph.stats.tokenReductionPct}%`,
      "",
      `## Modules`,
      "",
      ...graph.modules.map((m) => `### ${m.name}\n\n${m.summary}\n`),
      `## APIs`,
      "",
      ...graph.apis.map((a) => `- \`${a.method} ${a.path}\` → ${a.handler}`),
    ].join("\n");
    await fs.writeFile(outputPath, md, "utf8");
  }
}

class MermaidExporter implements Exporter {
  readonly format = "mermaid" as const;
  async export(graph: KnowledgeGraph, outputPath: string, view?: GraphView): Promise<void> {
    const lines = ["flowchart TD"];
    const relevant = selectEdges(graph, view);
    const nodeIds = new Set<string>();
    for (const e of relevant) {
      nodeIds.add(e.source);
      nodeIds.add(e.target);
    }
    for (const id of nodeIds) {
      const n = graph.nodes.find((x) => x.id === id);
      const label = (n?.name ?? id).replace(/"/g, "'");
      lines.push(`  ${safeId(id)}["${label}"]`);
    }
    for (const e of relevant) {
      lines.push(`  ${safeId(e.source)} -->|${e.kind}| ${safeId(e.target)}`);
    }
    await fs.writeFile(outputPath, lines.join("\n") + "\n", "utf8");
  }
}

class GraphvizExporter implements Exporter {
  readonly format = "graphviz" as const;
  async export(graph: KnowledgeGraph, outputPath: string, view?: GraphView): Promise<void> {
    const lines = ["digraph NeuroGraph {", "  rankdir=LR;", '  node [shape=box, style=rounded];'];
    const relevant = selectEdges(graph, view);
    const nodeIds = new Set<string>();
    for (const e of relevant) {
      nodeIds.add(e.source);
      nodeIds.add(e.target);
    }
    for (const id of nodeIds) {
      const n = graph.nodes.find((x) => x.id === id);
      lines.push(`  "${id}" [label="${(n?.name ?? id).replace(/"/g, '\\"')}"];`);
    }
    for (const e of relevant) {
      lines.push(`  "${e.source}" -> "${e.target}" [label="${e.kind}"];`);
    }
    lines.push("}");
    await fs.writeFile(outputPath, lines.join("\n") + "\n", "utf8");
  }
}

/** SVG is generated as a lightweight force-layout sketch (no native PNG deps). */
class SvgExporter implements Exporter {
  readonly format = "svg" as const;
  async export(graph: KnowledgeGraph, outputPath: string, view?: GraphView): Promise<void> {
    const edges = selectEdges(graph, view).slice(0, 200);
    const ids = [...new Set(edges.flatMap((e) => [e.source, e.target]))];
    const positions = layoutCircle(ids, 400, 400, 320);
    const parts: string[] = [
      `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="800" viewBox="0 0 800 800">`,
      `<rect width="100%" height="100%" fill="#0b1020"/>`,
      `<style>.n{fill:#6ee7ff;stroke:#22d3ee;stroke-width:1.5}.l{stroke:#334155;stroke-width:1}.t{fill:#e2e8f0;font:10px monospace;text-anchor:middle}</style>`,
    ];
    for (const e of edges) {
      const a = positions.get(e.source)!;
      const b = positions.get(e.target)!;
      parts.push(`<line class="l" x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}"/>`);
    }
    for (const [id, pos] of positions) {
      const n = graph.nodes.find((x) => x.id === id);
      parts.push(`<circle class="n" cx="${pos.x}" cy="${pos.y}" r="6"/>`);
      parts.push(`<text class="t" x="${pos.x}" y="${pos.y - 10}">${escapeXml(n?.name ?? id)}</text>`);
    }
    parts.push(`</svg>`);
    await fs.writeFile(outputPath, parts.join("\n"), "utf8");
  }
}

class PngExporter implements Exporter {
  readonly format = "png" as const;
  async export(graph: KnowledgeGraph, outputPath: string, view?: GraphView): Promise<void> {
    // Emit SVG sibling + a note; true PNG requires sharp/canvas which we keep optional.
    const svgPath = outputPath.replace(/\.png$/i, ".svg");
    await new SvgExporter().export(graph, svgPath, view);
    const note = `PNG rasterization requires an optional dependency (e.g. sharp).\nSVG written to: ${svgPath}\nConvert with: npx sharp-cli -i ${path.basename(svgPath)} -o ${path.basename(outputPath)}\n`;
    await fs.writeFile(outputPath.replace(/\.png$/i, ".png.txt"), note, "utf8");
  }
}

function selectEdges(graph: KnowledgeGraph, view?: GraphView) {
  if (!view || view === "neural" || view === "dependency") {
    return graph.edges.filter((e) =>
      ["imports", "calls", "uses", "dependsOn", "injects"].includes(e.kind)
    ).slice(0, 300);
  }
  if (view === "folder") return graph.edges.filter((e) => e.kind === "contains" || e.kind === "owns").slice(0, 300);
  if (view === "module" || view === "business")
    return graph.edges.filter((e) => e.kind === "belongsTo" || e.kind === "flowsTo" || e.kind === "owns").slice(0, 300);
  if (view === "api")
    return graph.edges.filter((e) => e.source.startsWith("api:") || e.kind === "calls").slice(0, 300);
  if (view === "database")
    return graph.edges.filter((e) => e.kind === "persists" || e.kind === "relatedTo").slice(0, 300);
  if (view === "execution")
    return graph.edges.filter((e) => ["imports", "calls", "renders", "uses"].includes(e.kind)).slice(0, 300);
  return graph.edges.slice(0, 300);
}

function safeId(id: string): string {
  return "n_" + id.replace(/[^a-zA-Z0-9]/g, "_").slice(0, 60);
}

function layoutCircle(ids: string[], cx: number, cy: number, r: number) {
  const map = new Map<string, { x: number; y: number }>();
  const n = Math.max(ids.length, 1);
  ids.forEach((id, i) => {
    const angle = (2 * Math.PI * i) / n - Math.PI / 2;
    map.set(id, { x: cx + r * Math.cos(angle), y: cy + r * Math.sin(angle) });
  });
  return map;
}

function escapeXml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
