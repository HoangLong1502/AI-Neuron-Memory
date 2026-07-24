import path from "node:path";
import type { GraphBuilder, GraphBuildInput } from "../../domain/ports/index.js";
import type {
  ApiEndpoint,
  BusinessFlow,
  DbEntity,
  FlowStep,
  KnowledgeGraph,
  SemanticEdge,
  SemanticNode,
  TokenMapEntry,
} from "../../domain/entities/index.js";
import { GRAPH_VERSION } from "../../shared/constants.js";
import { estimateTokens, nodeId, toPosix } from "../../shared/utils/index.js";

export class SemanticGraphBuilder implements GraphBuilder {
  build(input: GraphBuildInput): KnowledgeGraph {
    const { project, files, folders, modules, parses } = input;
    const nodes: SemanticNode[] = [];
    const edges: SemanticEdge[] = [];
    const edgeKeys = new Set<string>();

    const addEdge = (
      source: string,
      target: string,
      kind: SemanticEdge["kind"],
      label?: string
    ) => {
      const id = `${source}->${target}:${kind}`;
      if (edgeKeys.has(id) || source === target) return;
      edgeKeys.add(id);
      edges.push({ id, source, target, kind, label });
    };

    // Project root node
    const projectNodeId = nodeId("project", project.name);
    nodes.push({
      id: projectNodeId,
      kind: "project",
      name: project.name,
      purpose: `${project.name} — ${project.primaryType} project`,
      responsibilities: [
        `Primary stack: ${project.types.join(", ")}`,
        `Languages: ${project.languages.join(", ")}`,
      ],
      inputs: [],
      outputs: [],
      exports: [],
      dependencies: [],
      importedBy: [],
      businessDomain: "root",
      layer: "unknown",
      related: folders.slice(0, 10).map((f) => f.id),
      summary: `${project.name} (${project.primaryType}): ${files.length} files, ${modules.length} modules.`,
      metadata: { types: project.types, frameworks: project.frameworks },
    });

    // Folder nodes
    for (const folder of folders) {
      nodes.push({
        id: folder.id,
        kind: "folder",
        name: path.posix.basename(folder.relativePath) || folder.relativePath,
        path: folder.relativePath,
        purpose: folder.purpose,
        responsibilities: folder.responsibilities,
        inputs: [],
        outputs: [],
        exports: [],
        dependencies: [],
        importedBy: [],
        businessDomain: folder.businessDomain,
        layer: folder.layer,
        related: [...folder.fileIds.slice(0, 10), ...folder.children.slice(0, 10)],
        summary: folder.summary,
        metadata: { fileCount: folder.fileIds.length },
      });

      const parent = path.posix.dirname(folder.relativePath);
      if (parent && parent !== ".") {
        addEdge(nodeId("folder", parent), folder.id, "contains");
      } else {
        addEdge(projectNodeId, folder.id, "owns");
      }
      for (const child of folder.children) {
        addEdge(folder.id, child, "contains");
      }
    }

    // File nodes + import edges
    const fileByRel = new Map(files.map((f) => [f.relativePath, f]));
    for (const file of files) {
      nodes.push({
        id: file.id,
        kind: "file",
        name: path.posix.basename(file.relativePath),
        path: file.relativePath,
        purpose: file.purpose,
        responsibilities: file.responsibilities,
        inputs: file.inputs,
        outputs: file.outputs,
        exports: file.exports,
        dependencies: file.dependencies,
        importedBy: file.importedBy,
        businessDomain: file.businessDomain,
        layer: file.layer,
        related: file.related,
        summary: file.summary,
        metadata: {
          language: file.language,
          roles: file.roles,
          symbolCount: file.symbols.length,
        },
      });

      const dir = path.posix.dirname(file.relativePath);
      if (dir && dir !== ".") {
        addEdge(nodeId("folder", dir), file.id, "contains");
      } else {
        addEdge(projectNodeId, file.id, "owns");
      }

      for (const dep of file.dependencies) {
        const target = resolveFileTarget(dep, fileByRel);
        if (target) addEdge(file.id, target.id, "imports");
      }

      for (const role of file.roles) {
        if (
          ["controller", "service", "repository", "component", "hook", "middleware", "entity"].includes(
            role
          )
        ) {
          // annotate via related role node reference in metadata only — avoid explosion
        }
      }

      // Symbol ownership
      for (const sym of file.symbols.slice(0, 50)) {
        nodes.push({
          id: sym.id,
          kind: sym.kind,
          name: sym.name,
          path: file.relativePath,
          purpose: sym.summary,
          responsibilities: [],
          inputs: [],
          outputs: [],
          exports: sym.exported ? [sym.name] : [],
          dependencies: [],
          importedBy: [],
          businessDomain: file.businessDomain,
          layer: file.layer,
          related: [file.id],
          summary: sym.summary,
          metadata: { signature: sym.signature, line: sym.line },
        });
        addEdge(file.id, sym.id, "owns");
      }
    }

    // Module nodes
    for (const mod of modules) {
      nodes.push({
        id: mod.id,
        kind: "module",
        name: mod.name,
        purpose: mod.purpose,
        responsibilities: [
          ...(mod.relatedServices.length ? [`Services: ${mod.relatedServices.length}`] : []),
          ...(mod.relatedApis.length ? [`APIs: ${mod.relatedApis.length}`] : []),
          ...(mod.relatedDb.length ? [`Persistence: ${mod.relatedDb.length}`] : []),
        ],
        inputs: mod.entryPoints,
        outputs: mod.relatedApis,
        exports: mod.entryPoints,
        dependencies: mod.relatedServices,
        importedBy: [],
        businessDomain: mod.name.toLowerCase(),
        layer: "application",
        related: [
          ...mod.relatedUi.slice(0, 5),
          ...mod.relatedServices.slice(0, 5),
          ...mod.relatedDb.slice(0, 5),
        ],
        summary: mod.summary,
        metadata: {
          entryPoints: mod.entryPoints,
          relatedApis: mod.relatedApis,
          relatedDb: mod.relatedDb,
          relatedUi: mod.relatedUi,
          relatedServices: mod.relatedServices,
          fileIds: mod.fileIds,
        },
      });
      addEdge(projectNodeId, mod.id, "owns");
      for (const fid of mod.fileIds.slice(0, 40)) {
        addEdge(mod.id, fid, "belongsTo");
      }
    }

    // APIs
    const apis: ApiEndpoint[] = [];
    const entities: DbEntity[] = [];
    for (const p of parses) {
      for (const api of p.apis) {
        apis.push(api);
        nodes.push({
          id: api.id,
          kind: "api",
          name: `${api.method} ${api.path}`,
          path: api.handler,
          purpose: api.summary,
          responsibilities: ["HTTP endpoint"],
          inputs: ["request"],
          outputs: ["response"],
          exports: [],
          dependencies: api.handler ? [nodeId("file", api.handler)] : [],
          importedBy: [],
          businessDomain: inferDomainFromPath(api.path),
          layer: "presentation",
          related: [api.handler, api.controller, api.service, api.repository].filter(
            Boolean
          ) as string[],
          summary: api.summary,
          metadata: { method: api.method, route: api.path },
        });
        if (api.handler) {
          addEdge(api.id, nodeId("file", api.handler), "uses");
        }
        // Wire API → controller → service → repository by naming
        wireApiChain(api, files, addEdge);
      }
      for (const ent of p.entities) {
        entities.push(ent);
        nodes.push({
          id: ent.id,
          kind: "entity",
          name: ent.name,
          path: ent.fileId,
          purpose: ent.summary,
          responsibilities: ent.fields.length ? [`Fields: ${ent.fields.join(", ")}`] : ["Persist domain data"],
          inputs: [],
          outputs: [],
          exports: [ent.name],
          dependencies: [],
          importedBy: [],
          businessDomain: ent.name.toLowerCase(),
          layer: "infrastructure",
          related: ent.relations.map((r) => r.target),
          summary: ent.summary,
          metadata: { table: ent.table, fields: ent.fields },
        });
        for (const rel of ent.relations) {
          addEdge(ent.id, nodeId("entity", rel.target), "relatedTo", rel.kind);
        }
      }
    }

    // Infer DB relations from name co-occurrence in modules
    inferEntityRelations(entities, addEdge);

    // Business flows
    const flows = buildBusinessFlows(modules, files);
    for (const flow of flows) {
      nodes.push({
        id: flow.id,
        kind: "flow",
        name: flow.name,
        purpose: flow.summary,
        responsibilities: flow.steps.map((s) => s.name),
        inputs: [],
        outputs: [],
        exports: [],
        dependencies: [],
        importedBy: [],
        businessDomain: flow.name.toLowerCase(),
        layer: "application",
        related: flow.steps.flatMap((s) => s.relatedNodes).slice(0, 10),
        summary: flow.summary,
        metadata: { steps: flow.steps.map((s) => s.name) },
      });
      addEdge(projectNodeId, flow.id, "owns");
      for (let i = 0; i < flow.steps.length; i++) {
        const step = flow.steps[i];
        nodes.push({
          id: step.id,
          kind: "step",
          name: step.name,
          purpose: step.summary,
          responsibilities: [],
          inputs: [],
          outputs: [],
          exports: [],
          dependencies: [],
          importedBy: [],
          businessDomain: flow.name.toLowerCase(),
          layer: "application",
          related: step.relatedNodes,
          summary: step.summary,
          metadata: { order: step.order },
        });
        addEdge(flow.id, step.id, "contains");
        if (i > 0) addEdge(flow.steps[i - 1].id, step.id, "flowsTo");
      }
    }

    // Execution roots
    const executionRoots = findExecutionRoots(files);

    // Token map — cross-ref only, no duplication of full text
    const tokenMap: TokenMapEntry[] = nodes.map((n) => ({
      nodeId: n.id,
      estimatedTokens: estimateTokens(
        [n.purpose, n.summary, ...n.responsibilities, ...n.exports].join(" ")
      ),
      refs: n.related.slice(0, 8),
    }));

    const estimatedSourceTokens = files.reduce(
      (acc, f) => acc + Math.ceil(f.size / 4),
      0
    );
    const estimatedContextTokens = tokenMap.reduce((a, t) => a + t.estimatedTokens, 0);
    const tokenReductionPct =
      estimatedSourceTokens > 0
        ? Math.round((1 - estimatedContextTokens / estimatedSourceTokens) * 1000) / 10
        : 0;

    const symbols = files.flatMap((f) => f.symbols);

    return {
      version: GRAPH_VERSION,
      generatedAt: new Date().toISOString(),
      project,
      nodes,
      edges,
      files,
      folders,
      modules,
      symbols,
      apis,
      entities,
      flows,
      executionRoots,
      tokenMap,
      stats: {
        fileCount: files.length,
        folderCount: folders.length,
        symbolCount: symbols.length,
        edgeCount: edges.length,
        moduleCount: modules.length,
        apiCount: apis.length,
        entityCount: entities.length,
        estimatedSourceTokens,
        estimatedContextTokens,
        tokenReductionPct: Math.max(0, Math.min(99.9, tokenReductionPct)),
      },
    };
  }
}

function resolveFileTarget(
  dep: string,
  fileByRel: Map<string, { id: string; relativePath: string }>
) {
  const candidates = [
    dep,
    `${dep}.ts`,
    `${dep}.tsx`,
    `${dep}.js`,
    `${dep}.jsx`,
    `${dep}.py`,
    `${dep}.go`,
    `${dep}/index.ts`,
    `${dep}/index.tsx`,
    `${dep}/index.js`,
  ];
  for (const c of candidates) {
    const hit = fileByRel.get(toPosix(c));
    if (hit) return hit;
  }
  // fuzzy basename match
  const base = path.posix.basename(dep);
  for (const [rel, f] of fileByRel) {
    if (path.posix.basename(rel, path.posix.extname(rel)) === base) return f;
  }
  return undefined;
}

function wireApiChain(
  api: ApiEndpoint,
  files: GraphBuildInput["files"],
  addEdge: (s: string, t: string, k: SemanticEdge["kind"], l?: string) => void
) {
  const handlerFile = files.find((f) => f.relativePath === api.handler);
  if (!handlerFile) return;
  const domain = handlerFile.businessDomain;
  const service = files.find(
    (f) => f.businessDomain === domain && f.roles.includes("service")
  );
  const repo = files.find(
    (f) => f.businessDomain === domain && f.roles.includes("repository")
  );
  if (service) {
    addEdge(handlerFile.id, service.id, "calls");
    api.service = service.relativePath;
  }
  if (repo) {
    if (service) addEdge(service.id, repo.id, "calls");
    else addEdge(handlerFile.id, repo.id, "calls");
    api.repository = repo.relativePath;
  }
  const entity = files.find(
    (f) => f.businessDomain === domain && f.roles.includes("entity")
  );
  if (entity && repo) {
    addEdge(repo.id, entity.id, "persists");
    api.entity = entity.relativePath;
  }
}

function inferEntityRelations(
  entities: DbEntity[],
  addEdge: (s: string, t: string, k: SemanticEdge["kind"], l?: string) => void
) {
  // Simple name-based FK heuristic: Movie -> Showtime, Showtime -> Seat, etc.
  const byName = new Map(entities.map((e) => [e.name.toLowerCase(), e]));
  for (const e of entities) {
    for (const other of entities) {
      if (e.id === other.id) continue;
      if (e.name.toLowerCase().includes(other.name.toLowerCase()) && other.name.length > 2) {
        addEdge(e.id, other.id, "relatedTo", "references");
        e.relations.push({ target: other.name, kind: "references" });
      }
    }
  }
  void byName;
}

function buildBusinessFlows(
  modules: GraphBuildInput["modules"],
  files: GraphBuildInput["files"]
): BusinessFlow[] {
  const flows: BusinessFlow[] = [];

  for (const mod of modules.slice(0, 20)) {
    const steps: FlowStep[] = [];
    const ui = mod.relatedUi[0];
    const api = mod.relatedApis[0];
    const service = mod.relatedServices[0];
    const db = mod.relatedDb[0];

    let order = 0;
    const push = (name: string, related: string[]) => {
      steps.push({
        id: nodeId("step", mod.name, String(order), name),
        name,
        order: order++,
        relatedNodes: related.filter(Boolean),
        summary: `${name} in ${mod.name}`,
      });
    };

    if (ui) push(`Open ${mod.name} UI`, [ui]);
    if (api) push(`Call ${mod.name} API`, [api]);
    if (service) push(`Run ${mod.name} service logic`, [service]);
    if (db) push(`Persist ${mod.name} data`, [db]);
    if (steps.length === 0 && mod.entryPoints[0]) {
      push(`Enter ${mod.name}`, [mod.entryPoints[0]]);
    }
    if (steps.length >= 2) {
      flows.push({
        id: nodeId("flow", mod.name),
        name: mod.name,
        steps,
        summary: `${mod.name} flow across ${steps.length} stages`,
      });
    }
  }

  // Special-case booking-like flows when keywords present
  const allPaths = files.map((f) => f.relativePath.toLowerCase()).join(" ");
  if (allPaths.includes("booking") || allPaths.includes("ticket")) {
    const names = ["Choose Movie", "Choose Showtime", "Choose Seat", "Payment", "Generate Ticket", "Send Email"];
    const steps = names.map((name, order) => ({
      id: nodeId("step", "BookingJourney", String(order), name),
      name,
      order,
      relatedNodes: files
        .filter((f) => f.relativePath.toLowerCase().includes(name.split(" ").pop()!.toLowerCase()))
        .slice(0, 3)
        .map((f) => f.id),
      summary: name,
    }));
    flows.unshift({
      id: nodeId("flow", "BookingJourney"),
      name: "Booking",
      steps,
      summary: "End-to-end booking business flow",
    });
  }

  return flows;
}

function findExecutionRoots(files: GraphBuildInput["files"]): string[] {
  const patterns = [
    /(^|\/)main\.(tsx?|jsx?|go|py|rs|cs)$/,
    /(^|\/)index\.(tsx?|jsx?)$/,
    /(^|\/)app\.(tsx?|jsx?)$/,
    /(^|\/)Program\.cs$/,
    /(^|\/)manage\.py$/,
    /(^|\/)server\.(tsx?|jsx?|py)$/,
  ];
  return files
    .filter((f) => patterns.some((p) => p.test(f.relativePath)))
    .map((f) => f.id)
    .slice(0, 10);
}

function inferDomainFromPath(p: string): string {
  const parts = p.split("/").filter(Boolean);
  return (parts[0] || "api").toLowerCase();
}
