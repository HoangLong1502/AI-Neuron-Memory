import React, { useEffect, useMemo, useState } from "react";
import { Box, Text, useApp, useInput } from "ink";
import TextInput from "ink-text-input";
import type { KnowledgeGraph } from "../../domain/entities/index.js";
import {
  buildNeuronMap,
  type NeuronMap,
  type NeuronNode,
  type Synapse,
} from "../../infrastructure/neuron/build-neuron-map.js";

export interface NeuronMapAppProps {
  graph: KnowledgeGraph;
  /** Live map — parent updates this when watcher rebuilds. */
  liveMap?: NeuronMap | null;
  liveStatus?: string;
  onRequestRebuild?: () => void;
}

type Mode = "brain" | "search" | "detail";

export function NeuronMapApp({
  graph,
  liveMap,
  liveStatus = "watching…",
  onRequestRebuild,
}: NeuronMapAppProps) {
  const { exit } = useApp();
  const fallbackMap = useMemo(() => buildNeuronMap(graph), [graph]);
  const map = liveMap ?? fallbackMap;
  const [mode, setMode] = useState<Mode>("brain");
  const [cursor, setCursor] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [tick, setTick] = useState(0);
  const [offsetX, setOffsetX] = useState(0);
  const [offsetY, setOffsetY] = useState(0);
  const [pulseIds, setPulseIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    const t = setInterval(() => setTick((x) => x + 1), 350);
    return () => clearInterval(t);
  }, []);

  // Flash recently updated neurons when liveMap changes
  useEffect(() => {
    if (!liveMap) return;
    const hubs = new Set(liveMap.hubs);
    setPulseIds(hubs);
    const t = setTimeout(() => setPulseIds(new Set()), 2000);
    return () => clearTimeout(t);
  }, [liveMap?.generatedAt]);

  const sorted = useMemo(
    () => [...map.neurons].sort((a, b) => b.degree - a.degree),
    [map]
  );

  const filtered = useMemo(() => {
    if (!search.trim()) return sorted;
    const q = search.toLowerCase();
    return sorted.filter(
      (n) =>
        n.name.toLowerCase().includes(q) ||
        n.path.toLowerCase().includes(q) ||
        n.domain.toLowerCase().includes(q) ||
        n.purpose.toLowerCase().includes(q)
    );
  }, [sorted, search]);

  const focus = filtered[Math.min(cursor, Math.max(0, filtered.length - 1))];
  const selected = selectedId
    ? map.neurons.find((n) => n.id === selectedId) ?? null
    : focus ?? null;

  const synapsesOf = useMemo(() => {
    if (!selected) return [] as Synapse[];
    return map.synapses.filter((s) => s.from === selected.id || s.to === selected.id);
  }, [map, selected]);

  useInput((input, key) => {
    if (mode === "search") {
      if (key.escape) {
        setMode("brain");
        return;
      }
      if (key.return && filtered[0]) {
        setSelectedId(filtered[0].id);
        setMode("detail");
        setCursor(0);
      }
      return;
    }

    if (mode === "detail") {
      if (key.escape || input === "b") setMode("brain");
      if (input === "r") onRequestRebuild?.();
      return;
    }

    if (input === "q" || (key.ctrl && input === "c")) {
      exit();
      return;
    }
    if (input === "/") {
      setMode("search");
      setSearch("");
      return;
    }
    if (input === "r") {
      onRequestRebuild?.();
      return;
    }
    if (key.return && focus) {
      setSelectedId(focus.id);
      setMode("detail");
      return;
    }
    if (key.leftArrow) {
      if (key.shift) setOffsetX((x) => x + 3);
      else setCursor((c) => Math.max(0, c - 1));
      return;
    }
    if (key.rightArrow) {
      if (key.shift) setOffsetX((x) => x - 3);
      else setCursor((c) => Math.min(filtered.length - 1, c + 1));
      return;
    }
    if (key.upArrow) {
      if (key.shift) setOffsetY((y) => y + 1);
      else setCursor((c) => Math.max(0, c - 1));
      return;
    }
    if (key.downArrow) {
      if (key.shift) setOffsetY((y) => y - 1);
      else setCursor((c) => Math.min(filtered.length - 1, c + 1));
      return;
    }
  });

  const pulse = tick % 2 === 0;

  return (
    <Box flexDirection="column" width="100%">
      <Header map={map} liveStatus={liveStatus} pulse={pulse} />
      <Box flexGrow={1}>
        <Box
          flexDirection="column"
          width={mode === "detail" ? "55%" : "100%"}
          borderStyle="round"
          borderColor="cyan"
        >
          <BrainCanvas
            map={map}
            focusId={focus?.id}
            selectedId={selected?.id}
            offsetX={offsetX}
            offsetY={offsetY}
            pulse={pulse}
            pulseIds={pulseIds}
          />
        </Box>
        {mode === "detail" && selected && (
          <Box width="45%" borderStyle="single" borderColor="magenta" paddingX={1} flexDirection="column">
            <DetailPanel neuron={selected} synapses={synapsesOf} map={map} />
          </Box>
        )}
      </Box>
      {mode === "search" && (
        <Box borderStyle="single" borderColor="yellow" paddingX={1}>
          <Text color="yellow">Find neuron: </Text>
          <TextInput value={search} onChange={setSearch} placeholder="file · domain · purpose" />
        </Box>
      )}
      <Footer mode={mode} focus={focus} synapseCount={synapsesOf.length} />
    </Box>
  );
}

function Header({
  map,
  liveStatus,
  pulse,
}: {
  map: NeuronMap;
  liveStatus: string;
  pulse: boolean;
}) {
  return (
    <Box flexDirection="column">
      <Box>
        <Text bold color="cyan">
          {pulse ? "◉" : "◎"} NEURON MAP
        </Text>
        <Text>  {map.project}</Text>
        <Text dimColor>
          {" "}
          · {map.stats.neuronCount} neurons · {map.stats.synapseCount} synapses ·{" "}
          {map.stats.hubCount} hubs
        </Text>
      </Box>
      <Box>
        <Text color={liveStatus.includes("live") || liveStatus.includes("watching") ? "green" : "yellow"}>
          ● {liveStatus}
        </Text>
        <Text dimColor>  domains: {map.stats.domains.slice(0, 8).join(", ")}</Text>
      </Box>
    </Box>
  );
}

function Footer({
  mode,
  focus,
  synapseCount,
}: {
  mode: Mode;
  focus?: NeuronNode;
  synapseCount: number;
}) {
  return (
    <Box>
      <Text dimColor>
        [{mode}] ←→ neurons · Enter open · / search · R rebuild · Shift+arrows pan · Q quit
        {focus ? ` · focus: ${focus.name}` : ""}
        {mode === "detail" ? ` · ${synapseCount} links` : ""}
      </Text>
    </Box>
  );
}

function BrainCanvas({
  map,
  focusId,
  selectedId,
  offsetX,
  offsetY,
  pulse,
  pulseIds,
}: {
  map: NeuronMap;
  focusId?: string;
  selectedId?: string;
  offsetX: number;
  offsetY: number;
  pulse: boolean;
  pulseIds: Set<string>;
}) {
  const W = 72;
  const H = 18;
  const grid: string[][] = Array.from({ length: H }, () =>
    Array.from({ length: W }, () => " ")
  );

  const pos = new Map(
    map.neurons.map((n) => [
      n.id,
      {
        x: Math.round(n.x) + offsetX,
        y: Math.round(n.y) + offsetY,
      },
    ])
  );

  // Draw synapses (axons) first
  const strong = map.synapses
    .filter((s) => s.kind !== "related" || s.weight >= 0.5)
    .slice(0, 180);
  for (const s of strong) {
    const a = pos.get(s.from);
    const b = pos.get(s.to);
    if (!a || !b) continue;
    const ch = s.kind === "imports" || s.kind === "calls" ? (pulse ? "·" : "˙") : "∙";
    drawLine(grid, a.x, a.y, b.x, b.y, ch);
  }

  // Core nucleus
  const nx = 36 + offsetX;
  const ny = 10 + offsetY;
  if (ny >= 0 && ny < H && nx >= 0 && nx < W) {
    grid[ny][nx] = "✦";
  }

  // Neurons
  for (const n of map.neurons) {
    const p = pos.get(n.id)!;
    if (p.y < 0 || p.y >= H || p.x < 0 || p.x >= W) continue;
    const isFocus = n.id === focusId || n.id === selectedId;
    const isHub = map.hubs.includes(n.id);
    const isPulse = pulseIds.has(n.id);
    let glyph = "●";
    if (isFocus) glyph = pulse ? "◉" : "◎";
    else if (isHub) glyph = "◆";
    else if (isPulse) glyph = pulse ? "✦" : "●";
    grid[p.y][p.x] = glyph;
    const label = n.name.replace(/\.[^.]+$/, "").slice(0, 10);
    for (let i = 0; i < label.length; i++) {
      const lx = p.x + 2 + i;
      if (lx < W && grid[p.y][lx] === " ") grid[p.y][lx] = label[i];
    }
  }

  return (
    <Box flexDirection="column">
      {grid.map((row, yi) => (
        <Text key={yi}>
          {row.map((ch, xi) => {
            if (ch === "◉" || ch === "◎")
              return (
                <Text key={xi} color="cyan" bold>
                  {ch}
                </Text>
              );
            if (ch === "◆" || ch === "✦")
              return (
                <Text key={xi} color="magenta">
                  {ch}
                </Text>
              );
            if (ch === "●")
              return (
                <Text key={xi} color={pulse ? "green" : "blue"}>
                  {ch}
                </Text>
              );
            if (ch === "·" || ch === "˙" || ch === "∙")
              return (
                <Text key={xi} color="gray">
                  {ch}
                </Text>
              );
            return <Text key={xi}>{ch}</Text>;
          })}
        </Text>
      ))}
    </Box>
  );
}

function DetailPanel({
  neuron,
  synapses,
  map,
}: {
  neuron: NeuronNode;
  synapses: Synapse[];
  map: NeuronMap;
}) {
  const out = synapses.filter((s) => s.from === neuron.id);
  const inn = synapses.filter((s) => s.to === neuron.id);

  return (
    <Box flexDirection="column">
      <Text bold color="magenta">
        {neuron.name}
      </Text>
      <Text dimColor>{neuron.path}</Text>
      <Text>
        {" "}
      </Text>
      <Text color="yellow">Purpose</Text>
      <Text>{neuron.purpose}</Text>
      <Text>
        {" "}
      </Text>
      <Text color="yellow">Summary</Text>
      <Text>{neuron.summary}</Text>
      <Text>
        {" "}
      </Text>
      <Text dimColor>
        domain:{neuron.domain} · layer:{neuron.layer} · degree:{neuron.degree}
        {map.hubs.includes(neuron.id) ? " · HUB" : ""}
      </Text>
      <Text color="cyan">Exports</Text>
      <Text>{neuron.exports.slice(0, 8).join(", ") || "—"}</Text>
      <Text>
        {" "}
      </Text>
      <Text color="green">→ Links out ({out.length})</Text>
      {out.slice(0, 8).map((s) => (
        <Text key={s.id}>
          · [{s.kind}] {shortName(s.toPath)}
          {"\n"}  {s.description.slice(0, 70)}
        </Text>
      ))}
      <Text>
        {" "}
      </Text>
      <Text color="blue">← Links in ({inn.length})</Text>
      {inn.slice(0, 8).map((s) => (
        <Text key={s.id}>
          · [{s.kind}] {shortName(s.fromPath)}
          {"\n"}  {s.description.slice(0, 70)}
        </Text>
      ))}
      <Text dimColor>Esc back · R rebuild realtime</Text>
    </Box>
  );
}

function shortName(p: string): string {
  return p.split("/").pop() ?? p;
}

function drawLine(
  grid: string[][],
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  ch: string
) {
  const h = grid.length;
  const w = grid[0]?.length ?? 0;
  const dx = Math.abs(x1 - x0);
  const dy = Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx - dy;
  let x = x0;
  let y = y0;
  for (let i = 0; i < 220; i++) {
    if (x >= 0 && y >= 0 && x < w && y < h && grid[y][x] === " ") {
      grid[y][x] = ch;
    }
    if (x === x1 && y === y1) break;
    const e2 = 2 * err;
    if (e2 > -dy) {
      err -= dy;
      x += sx;
    }
    if (e2 < dx) {
      err += dx;
      y += sy;
    }
  }
}
