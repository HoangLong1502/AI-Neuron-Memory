import React, { useCallback, useEffect, useRef, useState } from "react";
import { render } from "ink";
import fs from "node:fs/promises";
import path from "node:path";
import type { KnowledgeGraph } from "../../domain/entities/index.js";
import { BuildKnowledgeGraphUseCase } from "../../application/usecases/build-graph.js";
import {
  buildNeuronMap,
  neuronMapToMarkdown,
  type NeuronMap,
} from "../../infrastructure/neuron/build-neuron-map.js";
import { RealtimeProjectWatcher } from "../../infrastructure/neuron/realtime-watcher.js";
import { NeuralGraphApp } from "./App.js";
import { NeuronMapApp } from "./NeuronMapApp.js";
import { CONTEXT_OUTPUT_DIR } from "../../shared/constants.js";

export interface LaunchOptions {
  /** Prefer neuron brain map (default true). */
  neuronMap?: boolean;
  /** Watch filesystem and rebuild map live. */
  realtime?: boolean;
  root?: string;
}

export async function launchTui(
  graph: KnowledgeGraph,
  options: LaunchOptions = {}
): Promise<void> {
  const useNeuron = options.neuronMap !== false;
  const realtime = options.realtime !== false;
  const root = options.root ?? graph.project.root;

  if (!useNeuron) {
    const instance = render(<NeuralGraphApp graph={graph} />);
    await instance.waitUntilExit();
    return;
  }

  await persistNeuronArtifacts(root, buildNeuronMap(graph));

  const instance = render(
    <RealtimeNeuronShell initialGraph={graph} root={root} realtime={realtime} />
  );
  await instance.waitUntilExit();
}

function RealtimeNeuronShell({
  initialGraph,
  root,
  realtime,
}: {
  initialGraph: KnowledgeGraph;
  root: string;
  realtime: boolean;
}) {
  const [graph, setGraph] = useState(initialGraph);
  const [map, setMap] = useState(() => buildNeuronMap(initialGraph));
  const [status, setStatus] = useState(
    realtime ? "live watching — edit a file to fire synapses" : "static map"
  );
  const [rebuilding, setRebuilding] = useState(false);
  const busy = useRef(false);

  const rebuild = useCallback(async (reason: string) => {
    if (busy.current) return;
    busy.current = true;
    setRebuilding(true);
    setStatus(`rebuilding… (${reason})`);
    try {
      const result = await new BuildKnowledgeGraphUseCase().execute({
        root,
        onProgress: (e) => setStatus(`${e.phase}: ${e.message}`),
      });
      const next = buildNeuronMap(result.graph);
      setGraph(result.graph);
      setMap(next);
      await persistNeuronArtifacts(root, next);
      await persistGraph(root, result.graph);
      setStatus(`live · updated ${new Date().toLocaleTimeString()} · ${next.stats.synapseCount} synapses`);
    } catch (err) {
      setStatus(`watch error: ${(err as Error).message}`);
    } finally {
      busy.current = false;
      setRebuilding(false);
    }
  }, [root]);

  useEffect(() => {
    if (!realtime) return;
    const watcher = new RealtimeProjectWatcher(root, (changed) => {
      const rel = path.relative(root, changed);
      void rebuild(rel || "change");
    });
    watcher.start();
    return () => watcher.stop();
  }, [root, realtime, rebuild]);

  return (
    <NeuronMapApp
      graph={graph}
      liveMap={map}
      liveStatus={rebuilding ? status : status}
      onRequestRebuild={() => void rebuild("manual")}
    />
  );
}

export async function persistNeuronArtifacts(
  root: string,
  map: NeuronMap
): Promise<string[]> {
  const dir = path.join(root, CONTEXT_OUTPUT_DIR);
  await fs.mkdir(dir, { recursive: true });
  const jsonPath = path.join(dir, "neuron_map.json");
  const mdPath = path.join(dir, "neuron_map.md");
  const { renderNeuron3DHtml, toForceGraph3D } = await import(
    "../../infrastructure/neuron/render-3d.js"
  );
  const htmlPath = path.join(dir, "neuron_map_3d.html");
  const g3dPath = path.join(dir, "neuron_graph_3d.json");
  await fs.writeFile(jsonPath, JSON.stringify(map, null, 2), "utf8");
  await fs.writeFile(mdPath, neuronMapToMarkdown(map), "utf8");
  await fs.writeFile(htmlPath, renderNeuron3DHtml(map), "utf8");
  await fs.writeFile(g3dPath, JSON.stringify(toForceGraph3D(map), null, 2), "utf8");

  const ng = path.join(root, ".neurograph");
  await fs.mkdir(ng, { recursive: true });
  await fs.writeFile(path.join(ng, "neuron_map.json"), JSON.stringify(map), "utf8");

  return [jsonPath, mdPath, htmlPath, g3dPath];
}

async function persistGraph(root: string, graph: KnowledgeGraph): Promise<void> {
  const dir = path.join(root, ".neurograph");
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(path.join(dir, "graph.json"), JSON.stringify(graph), "utf8");
}
