import Fuse from "fuse.js";
import type { AiAssistant, SearchHit, SearchIndex } from "../../domain/ports/index.js";
import type { KnowledgeGraph, SemanticNode } from "../../domain/entities/index.js";

export class FuzzySearchIndex implements SearchIndex {
  private fuse: Fuse<SearchHit> | null = null;
  private items: SearchHit[] = [];

  rebuild(graph: KnowledgeGraph): void {
    this.items = [];
    for (const n of graph.nodes) {
      this.items.push({
        id: n.id,
        kind: n.kind,
        name: n.name,
        path: n.path,
        score: 1,
        snippet: n.summary,
      });
    }
    for (const a of graph.apis) {
      this.items.push({
        id: a.id,
        kind: "api",
        name: `${a.method} ${a.path}`,
        path: a.handler,
        score: 1,
        snippet: a.summary,
      });
    }
    this.fuse = new Fuse(this.items, {
      keys: ["name", "path", "kind", "snippet"],
      threshold: 0.4,
      includeScore: true,
    });
  }

  search(query: string, limit = 20): SearchHit[] {
    if (!this.fuse || !query.trim()) return this.items.slice(0, limit);
    return this.fuse.search(query, { limit }).map((r) => ({
      ...r.item,
      score: 1 - (r.score ?? 0),
    }));
  }
}

export class LocalAiAssistant implements AiAssistant {
  explainBusiness(graph: KnowledgeGraph, nodeId?: string): string {
    if (nodeId) {
      const n = find(graph, nodeId);
      if (!n) return `Node ${nodeId} not found.`;
      return [
        `## Business: ${n.name}`,
        n.purpose,
        "",
        "Responsibilities:",
        ...n.responsibilities.map((r) => `- ${r}`),
        "",
        `Domain: ${n.businessDomain}`,
        `Related: ${n.related.slice(0, 8).join(", ") || "—"}`,
      ].join("\n");
    }
    return [
      `## Business overview — ${graph.project.name}`,
      "",
      ...graph.modules.slice(0, 12).map((m) => `- **${m.name}**: ${m.summary}`),
      "",
      "Flows:",
      ...graph.flows.slice(0, 8).map((f) => `- ${f.name}: ${f.steps.map((s) => s.name).join(" → ")}`),
    ].join("\n");
  }

  explainArchitecture(graph: KnowledgeGraph): string {
    const layers = countBy(graph.files.map((f) => f.layer));
    return [
      `## Architecture — ${graph.project.name}`,
      `Stack: ${graph.project.types.join(", ")}`,
      "",
      "Layers:",
      ...Object.entries(layers).map(([k, v]) => `- ${k}: ${v} files`),
      "",
      "Entry points:",
      ...graph.executionRoots.map((id) => {
        const n = find(graph, id);
        return `- ${n?.path ?? id}`;
      }),
      "",
      `Dependency edges: ${graph.edges.filter((e) => e.kind === "imports" || e.kind === "calls").length}`,
      `Token reduction vs source: ${graph.stats.tokenReductionPct}%`,
    ].join("\n");
  }

  analyzeRisks(graph: KnowledgeGraph, nodeId?: string): string {
    const risks: string[] = [];
    const fanIn = new Map<string, number>();
    for (const e of graph.edges) {
      if (e.kind === "imports" || e.kind === "calls") {
        fanIn.set(e.target, (fanIn.get(e.target) ?? 0) + 1);
      }
    }
    const hotspots = [...fanIn.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);
    risks.push("## Risk analysis");
    risks.push("");
    risks.push("High fan-in hotspots (changes ripple widely):");
    for (const [id, n] of hotspots) {
      const node = find(graph, id);
      risks.push(`- ${node?.path ?? id} (imported/called by ${n})`);
    }

    const orphans = graph.files.filter((f) => f.importedBy.length === 0 && f.dependencies.length === 0);
    if (orphans.length) {
      risks.push("");
      risks.push(`Isolated files (no local deps): ${orphans.length} — e.g. ${orphans.slice(0, 5).map((f) => f.relativePath).join(", ")}`);
    }

    const god = graph.files.filter((f) => f.exports.length > 20 || f.symbols.length > 40);
    if (god.length) {
      risks.push("");
      risks.push("Possible god-files:");
      for (const f of god.slice(0, 5)) {
        risks.push(`- ${f.relativePath} (${f.symbols.length} symbols, ${f.exports.length} exports)`);
      }
    }

    if (nodeId) {
      const n = find(graph, nodeId);
      if (n) {
        risks.push("");
        risks.push(`Focus node: ${n.name}`);
        risks.push(`- Dependencies: ${n.dependencies.length}`);
        risks.push(`- Imported by: ${n.importedBy.length}`);
        risks.push(`- Layer: ${n.layer}`);
      }
    }
    return risks.join("\n");
  }

  suggestReadingOrder(graph: KnowledgeGraph, topic?: string): string[] {
    const order: string[] = [];
    order.push("overview.md");
    order.push("architecture.md");
    if (topic) {
      const hits = graph.modules.filter((m) =>
        m.name.toLowerCase().includes(topic.toLowerCase())
      );
      for (const m of hits) {
        order.push(...m.entryPoints.slice(0, 3));
        order.push(...m.relatedServices.slice(0, 2));
      }
    } else {
      order.push("business_modules.md");
      for (const root of graph.executionRoots.slice(0, 3)) {
        const n = find(graph, root);
        if (n?.path) order.push(n.path);
      }
      for (const m of graph.modules.slice(0, 5)) {
        order.push(...m.entryPoints.slice(0, 1));
      }
    }
    order.push("api_graph.json");
    order.push("dependency_graph.json");
    return [...new Set(order)];
  }

  relatedFiles(graph: KnowledgeGraph, nodeId: string): string[] {
    const n = find(graph, nodeId);
    if (!n) return [];
    const related = new Set<string>([...n.related, ...n.dependencies, ...n.importedBy]);
    for (const e of graph.edges) {
      if (e.source === nodeId) related.add(e.target);
      if (e.target === nodeId) related.add(e.source);
    }
    return [...related]
      .map((id) => find(graph, id)?.path ?? id)
      .filter(Boolean)
      .slice(0, 25);
  }

  likelyModifications(graph: KnowledgeGraph, intent: string): string[] {
    const q = intent.toLowerCase();
    const scored = graph.files.map((f) => {
      let score = 0;
      const blob = `${f.relativePath} ${f.purpose} ${f.businessDomain} ${f.exports.join(" ")}`.toLowerCase();
      for (const token of q.split(/\s+/)) {
        if (token.length > 2 && blob.includes(token)) score += 2;
      }
      if (f.roles.includes("controller") && /api|endpoint|route/.test(q)) score += 3;
      if (f.roles.includes("service") && /logic|business|flow/.test(q)) score += 3;
      if (f.roles.includes("repository") && /db|database|persist|sql/.test(q)) score += 3;
      if (f.roles.includes("component") && /ui|page|component/.test(q)) score += 3;
      return { path: f.relativePath, score };
    });
    return scored
      .filter((s) => s.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 15)
      .map((s) => s.path);
  }
}

function find(graph: KnowledgeGraph, id: string): SemanticNode | undefined {
  return graph.nodes.find((n) => n.id === id || n.path === id || n.name === id);
}

function countBy(items: string[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const i of items) out[i] = (out[i] ?? 0) + 1;
  return out;
}
