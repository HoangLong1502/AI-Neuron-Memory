import http from "node:http";
import fs from "node:fs/promises";
import path from "node:path";
import { exec } from "node:child_process";
import type { KnowledgeGraph } from "../domain/entities/index.js";
import { BuildKnowledgeGraphUseCase } from "../application/usecases/build-graph.js";
import { buildNeuronMap, type NeuronMap } from "../infrastructure/neuron/build-neuron-map.js";
import { toForceGraph3D, renderNeuron3DHtml } from "../infrastructure/neuron/render-3d.js";
import { RealtimeProjectWatcher } from "../infrastructure/neuron/realtime-watcher.js";
import { CONTEXT_OUTPUT_DIR } from "../shared/constants.js";

export interface Neuron3DServerOptions {
  root: string;
  graph: KnowledgeGraph;
  port?: number;
  realtime?: boolean;
  openBrowser?: boolean;
}

/**
 * Serve interactive 3D neuron map and optionally rebuild on file changes.
 * Opens the browser automatically — animation runs without user input.
 */
export async function launchNeuron3D(options: Neuron3DServerOptions): Promise<void> {
  const root = options.root;
  const port = options.port ?? 4848;
  const realtime = options.realtime !== false;
  let graph = options.graph;
  let map = buildNeuronMap(graph);
  let html = renderNeuron3DHtml(map);
  let payload = toForceGraph3D(map);
  const clients = new Set<http.ServerResponse>();
  let busy = false;

  await writeArtifacts(root, map, html, payload);

  const rebuild = async (reason: string) => {
    if (busy) return;
    busy = true;
    try {
      const result = await new BuildKnowledgeGraphUseCase().execute({ root });
      graph = result.graph;
      map = buildNeuronMap(graph);
      html = renderNeuron3DHtml(map);
      payload = toForceGraph3D(map);
      await writeArtifacts(root, map, html, payload);
      await fs.mkdir(path.join(root, ".neurograph"), { recursive: true });
      await fs.writeFile(
        path.join(root, ".neurograph", "graph.json"),
        JSON.stringify(graph),
        "utf8"
      );
      const body = JSON.stringify(payload);
      for (const res of clients) {
        res.write(`data: ${body}\n\n`);
      }
      console.log(`[neuron-3d] rebuilt (${reason}) — ${map.stats.neuronCount} nodes / ${map.stats.synapseCount} links`);
    } catch (err) {
      console.error("[neuron-3d] rebuild failed:", (err as Error).message);
    } finally {
      busy = false;
    }
  };

  const server = http.createServer(async (req, res) => {
    const url = req.url ?? "/";
    try {
      if (url.startsWith("/api/graph.json")) {
        res.writeHead(200, {
          "Content-Type": "application/json; charset=utf-8",
          "Cache-Control": "no-store",
          "Access-Control-Allow-Origin": "*",
        });
        res.end(JSON.stringify(payload));
        return;
      }
      if (url.startsWith("/api/events")) {
        res.writeHead(200, {
          "Content-Type": "text/event-stream",
          "Cache-Control": "no-cache",
          Connection: "keep-alive",
          "Access-Control-Allow-Origin": "*",
        });
        res.write(`data: ${JSON.stringify(payload)}\n\n`);
        clients.add(res);
        req.on("close", () => clients.delete(res));
        return;
      }
      // default: 3D page (always fresh render from current map)
      html = renderNeuron3DHtml(map);
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
      res.end(html);
    } catch (err) {
      res.writeHead(500);
      res.end(String(err));
    }
  });

  await new Promise<void>((resolve, reject) => {
    server.listen(port, "127.0.0.1", () => resolve());
    server.on("error", reject);
  });

  const url = `http://127.0.0.1:${port}/`;
  console.log(`\n  🧠 3D Neuron Map → ${url}`);
  console.log(`     nodes pulse · synapses = imports/calls · auto-orbit`);
  if (realtime) console.log(`     realtime watch ON — edit source to update the brain\n`);
  else console.log(`     realtime watch OFF\n`);

  if (options.openBrowser !== false) {
    openBrowser(url);
  }

  let watcher: RealtimeProjectWatcher | undefined;
  if (realtime) {
    watcher = new RealtimeProjectWatcher(root, (changed) => {
      const rel = path.relative(root, changed);
      void rebuild(rel || "change");
    });
    watcher.start();
  }

  await new Promise<void>((resolve) => {
    const stop = () => {
      watcher?.stop();
      server.close(() => resolve());
    };
    process.on("SIGINT", stop);
    process.on("SIGTERM", stop);
  });
}

async function writeArtifacts(
  root: string,
  map: NeuronMap,
  html: string,
  payload: ReturnType<typeof toForceGraph3D>
): Promise<void> {
  const dir = path.join(root, CONTEXT_OUTPUT_DIR);
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(path.join(dir, "neuron_map.json"), JSON.stringify(map, null, 2), "utf8");
  await fs.writeFile(path.join(dir, "neuron_graph_3d.json"), JSON.stringify(payload, null, 2), "utf8");
  await fs.writeFile(path.join(dir, "neuron_map_3d.html"), html, "utf8");
}

function openBrowser(url: string): void {
  const platform = process.platform;
  const cmd =
    platform === "win32"
      ? `cmd /c start "" "${url}"`
      : platform === "darwin"
        ? `open "${url}"`
        : `xdg-open "${url}"`;
  exec(cmd, () => undefined);
}
