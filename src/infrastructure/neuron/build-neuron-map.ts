import path from "node:path";
import type { FileAnalysis, KnowledgeGraph, SemanticEdge } from "../../domain/entities/index.js";

/** A neuron = one source file in the brain map. */
export interface NeuronNode {
  id: string;
  path: string;
  name: string;
  domain: string;
  layer: string;
  purpose: string;
  summary: string;
  roles: string[];
  /** How many synapses touch this neuron — hubs sit nearer the core. */
  degree: number;
  exports: string[];
  /** Polar layout (brain cortex style). */
  angle: number;
  radius: number;
  x: number;
  y: number;
}

/** A synapse = directed link describing why file A relates to file B. */
export interface Synapse {
  id: string;
  from: string;
  to: string;
  fromPath: string;
  toPath: string;
  kind: "imports" | "importedBy" | "calls" | "related" | "belongs";
  weight: number;
  description: string;
}

export interface NeuronMap {
  version: string;
  generatedAt: string;
  project: string;
  root: string;
  neurons: NeuronNode[];
  synapses: Synapse[];
  hubs: string[];
  stats: {
    neuronCount: number;
    synapseCount: number;
    hubCount: number;
    domains: string[];
  };
}

const CX = 36;
const CY = 10;

/**
 * Build a brain-like neuron map: each file is a neuron,
 * each import/call/related edge is a synapse with a human description.
 */
export function buildNeuronMap(graph: KnowledgeGraph): NeuronMap {
  const files = graph.files;
  const fileById = new Map(files.map((f) => [f.id, f]));
  const fileByPath = new Map(files.map((f) => [f.relativePath, f]));

  const synapseMap = new Map<string, Synapse>();

  const addSynapse = (
    from: FileAnalysis,
    to: FileAnalysis,
    kind: Synapse["kind"],
    weight: number,
    description: string
  ) => {
    const id = `${from.id}->${to.id}:${kind}`;
    const existing = synapseMap.get(id);
    if (existing) {
      existing.weight = Math.max(existing.weight, weight);
      return;
    }
    synapseMap.set(id, {
      id,
      from: from.id,
      to: to.id,
      fromPath: from.relativePath,
      toPath: to.relativePath,
      kind,
      weight,
      description,
    });
  };

  // Import edges from file analysis (dependencies + raw import refs)
  for (const file of files) {
    const importTargets = new Set<string>([...file.dependencies]);
    for (const imp of file.imports ?? []) {
      if (imp.resolvedPath) importTargets.add(imp.resolvedPath);
      else if (imp.isRelative) importTargets.add(imp.source);
    }

    for (const dep of importTargets) {
      const target = fileByPath.get(dep) || resolveLoose(dep, fileByPath, file.relativePath);
      if (!target || target.id === file.id) continue;
      const specs =
        file.imports
          ?.find((i) => i.resolvedPath === target.relativePath || i.source === dep)
          ?.specifiers?.slice(0, 4)
          .join(", ") || target.exports.slice(0, 3).join(", ");
      addSynapse(
        file,
        target,
        "imports",
        1.2,
        `${file.relativePath} imports ${target.relativePath}` +
          (specs ? ` {${specs}}` : "") +
          ` — ${shortWhy(file, target, "imports")}`
      );
    }

    for (const importer of file.importedBy) {
      const source = fileByPath.get(importer) || resolveLoose(importer, fileByPath);
      if (!source) continue;
      const importId = `${source.id}->${file.id}:imports`;
      if (synapseMap.has(importId)) continue;
      addSynapse(
        source,
        file,
        "imports",
        1.2,
        `${source.relativePath} imports ${file.relativePath} — ${shortWhy(source, file, "imports")}`
      );
    }
  }

  // Graph edges (calls, uses, related)
  for (const edge of graph.edges) {
    if (!["imports", "calls", "uses", "relatedTo", "dependsOn"].includes(edge.kind)) continue;
    const from = resolveNodeToFile(edge.source, fileById, fileByPath, graph);
    const to = resolveNodeToFile(edge.target, fileById, fileByPath, graph);
    if (!from || !to || from.id === to.id) continue;
    const kind: Synapse["kind"] =
      edge.kind === "calls" ? "calls" : edge.kind === "imports" ? "imports" : "related";
    addSynapse(
      from,
      to,
      kind,
      edge.weight ?? 1,
      `${from.relativePath} ${edge.kind} ${to.relativePath} — ${shortWhy(from, to, kind)}`
    );
  }

  // Same-folder dense mesh (like intra-cluster wiring in the reference image)
  const byFolder = new Map<string, FileAnalysis[]>();
  for (const f of files) {
    const folder = path.posix.dirname(f.relativePath) || ".";
    if (!byFolder.has(folder)) byFolder.set(folder, []);
    byFolder.get(folder)!.push(f);
  }
  for (const [folder, group] of byFolder) {
    if (group.length < 2) continue;
    const cap = Math.min(group.length, 18);
    for (let i = 0; i < cap; i++) {
      for (let j = i + 1; j < cap; j++) {
        const a = group[i];
        const b = group[j];
        addSynapse(
          a,
          b,
          "related",
          0.45,
          `${a.relativePath} ↔ ${b.relativePath} co-located in ${folder}/`
        );
      }
    }
  }

  // Same-domain relatedness (weaker synapses — associative cortex)
  const byDomain = new Map<string, FileAnalysis[]>();
  for (const f of files) {
    if (!byDomain.has(f.businessDomain)) byDomain.set(f.businessDomain, []);
    byDomain.get(f.businessDomain)!.push(f);
  }
  for (const [domain, group] of byDomain) {
    if (group.length < 2) continue;
    const cap = Math.min(group.length, 20);
    for (let i = 0; i < cap; i++) {
      for (let j = i + 1; j < Math.min(cap, i + 6); j++) {
        const a = group[i];
        const b = group[j];
        addSynapse(
          a,
          b,
          "related",
          0.3,
          `${a.relativePath} ↔ ${b.relativePath} share domain "${domain}"`
        );
      }
    }
  }

  const synapses = [...synapseMap.values()];
  const degree = new Map<string, number>();
  for (const s of synapses) {
    degree.set(s.from, (degree.get(s.from) ?? 0) + s.weight);
    degree.set(s.to, (degree.get(s.to) ?? 0) + s.weight);
  }

  // Domain rings (like cortical regions)
  const domains = [...new Set(files.map((f) => f.businessDomain))].sort();
  const domainIndex = new Map(domains.map((d, i) => [d, i]));

  const maxDeg = Math.max(1, ...[...degree.values()]);
  const neurons: NeuronNode[] = files.map((f, i) => {
    const deg = degree.get(f.id) ?? 0;
    const di = domainIndex.get(f.businessDomain) ?? 0;
    const sector = (2 * Math.PI * di) / Math.max(domains.length, 1);
    const jitter = ((i % 7) - 3) * 0.08;
    // High-degree hubs pull toward the core (like association cortex hubs)
    const radius = 3 + (1 - deg / maxDeg) * 9 + (i % 3) * 0.3;
    const angle = sector + jitter + (i % 5) * 0.05;
    return {
      id: f.id,
      path: f.relativePath,
      name: path.posix.basename(f.relativePath),
      domain: f.businessDomain,
      layer: f.layer,
      purpose: f.purpose,
      summary: f.summary,
      roles: f.roles,
      degree: Math.round(deg * 10) / 10,
      exports: f.exports.slice(0, 12),
      angle,
      radius,
      x: CX + radius * Math.cos(angle) * 2.2,
      y: CY + radius * Math.sin(angle) * 0.55,
    };
  });

  const hubs = [...neurons]
    .sort((a, b) => b.degree - a.degree)
    .slice(0, Math.min(8, neurons.length))
    .map((n) => n.id);

  return {
    version: graph.version,
    generatedAt: new Date().toISOString(),
    project: graph.project.name,
    root: graph.project.root,
    neurons,
    synapses,
    hubs,
    stats: {
      neuronCount: neurons.length,
      synapseCount: synapses.length,
      hubCount: hubs.length,
      domains,
    },
  };
}

function shortWhy(from: FileAnalysis, to: FileAnalysis, kind: string): string {
  if (kind === "imports" || kind === "importedBy") {
    if (to.roles.includes("repository")) return "data access";
    if (to.roles.includes("service")) return "business logic";
    if (to.roles.includes("controller")) return "HTTP boundary";
    if (to.roles.includes("component")) return "UI composition";
    if (from.roles.includes("controller") && to.roles.includes("service"))
      return "controller delegates to service";
    if (from.roles.includes("service") && to.roles.includes("repository"))
      return "service persists via repository";
  }
  if (kind === "calls") return "runtime call path";
  return `${from.layer} → ${to.layer}`;
}

function resolveLoose(
  dep: string,
  fileByPath: Map<string, FileAnalysis>,
  fromFile?: string
): FileAnalysis | undefined {
  const normalized = dep.replace(/\\/g, "/").replace(/\.(js|ts|tsx|jsx|mjs|cjs)$/, "");
  const candidates = [
    dep,
    normalized,
    `${normalized}.ts`,
    `${normalized}.tsx`,
    `${normalized}.js`,
    `${normalized}.jsx`,
    `${normalized}/index.ts`,
    `${normalized}/index.tsx`,
    `${normalized}/index.js`,
  ];
  if (fromFile) {
    const dir = path.posix.dirname(fromFile);
    const joined = path.posix.normalize(path.posix.join(dir, dep));
    const joinedNoExt = joined.replace(/\.(js|ts|tsx|jsx|mjs|cjs)$/, "");
    candidates.push(
      joined,
      joinedNoExt,
      `${joinedNoExt}.ts`,
      `${joinedNoExt}.tsx`,
      `${joinedNoExt}.js`,
      `${joinedNoExt}/index.ts`
    );
  }
  for (const c of candidates) {
    const hit = fileByPath.get(c.replace(/\\/g, "/"));
    if (hit) return hit;
  }
  const base = path.posix.basename(normalized);
  for (const [rel, f] of fileByPath) {
    if (path.posix.basename(rel, path.posix.extname(rel)) === base) return f;
  }
  return undefined;
}

function resolveNodeToFile(
  nodeId: string,
  fileById: Map<string, FileAnalysis>,
  fileByPath: Map<string, FileAnalysis>,
  graph: KnowledgeGraph
): FileAnalysis | undefined {
  if (fileById.has(nodeId)) return fileById.get(nodeId);
  if (nodeId.startsWith("file:")) {
    const rel = nodeId.slice("file:".length);
    return fileByPath.get(rel);
  }
  const node = graph.nodes.find((n) => n.id === nodeId);
  if (node?.path && fileByPath.has(node.path)) return fileByPath.get(node.path);
  return undefined;
}

export function neuronMapToMarkdown(map: NeuronMap): string {
  const lines = [
    `# Neuron Map — ${map.project}`,
    "",
    `Generated: ${map.generatedAt}`,
    `Neurons: ${map.stats.neuronCount} · Synapses: ${map.stats.synapseCount} · Hubs: ${map.stats.hubCount}`,
    "",
    "## Hubs (high connectivity)",
    "",
  ];
  for (const id of map.hubs) {
    const n = map.neurons.find((x) => x.id === id);
    if (!n) continue;
    lines.push(`- **${n.name}** (\`${n.path}\`) degree=${n.degree} — ${n.purpose}`);
  }
  lines.push("", "## Synapses (file → file)", "");
  const strong = map.synapses
    .filter((s) => s.kind !== "related" || s.weight >= 0.5)
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 200);
  for (const s of strong) {
    lines.push(`- \`${s.fromPath}\` —[${s.kind}]→ \`${s.toPath}\``);
    lines.push(`  ${s.description}`);
  }
  lines.push("", "## Neurons by domain", "");
  for (const domain of map.stats.domains) {
    const group = map.neurons.filter((n) => n.domain === domain);
    lines.push(`### ${domain}`, "");
    for (const n of group) {
      lines.push(`- \`${n.path}\` — ${n.summary}`);
    }
    lines.push("");
  }
  return lines.join("\n");
}

export type { SemanticEdge };
