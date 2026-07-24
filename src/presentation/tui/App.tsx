import React, { useEffect, useMemo, useState } from "react";
import { Box, Text, useApp, useInput } from "ink";
import TextInput from "ink-text-input";
import type { KnowledgeGraph, SemanticNode } from "../../domain/entities/index.js";
import type { GraphView } from "../../shared/types/index.js";
import { FuzzySearchIndex, LocalAiAssistant } from "../../infrastructure/search/search.js";

export interface TuiProps {
  graph: KnowledgeGraph;
}

interface LayoutNode {
  id: string;
  node: SemanticNode;
  x: number;
  y: number;
  depth: number;
}

type Mode = "graph" | "search" | "panel" | "ai";

const VIEW_KEYS: Record<string, GraphView> = {
  m: "module",
  f: "folder",
  d: "dependency",
  b: "business",
};

export function NeuralGraphApp({ graph }: TuiProps) {
  const { exit } = useApp();
  const searchIndex = useMemo(() => {
    const idx = new FuzzySearchIndex();
    idx.rebuild(graph);
    return idx;
  }, [graph]);
  const assistant = useMemo(() => new LocalAiAssistant(), []);

  const [view, setView] = useState<GraphView>("neural");
  const [mode, setMode] = useState<Mode>("graph");
  const [cursor, setCursor] = useState(0);
  const [offsetX, setOffsetX] = useState(0);
  const [offsetY, setOffsetY] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [aiText, setAiText] = useState("");
  const [tick, setTick] = useState(0);
  const [status, setStatus] = useState("Neural graph ready — arrows move · Enter open · / search · A AI");

  // Pulse animation
  useEffect(() => {
    const t = setInterval(() => setTick((x) => x + 1), 400);
    return () => clearInterval(t);
  }, []);

  const layout = useMemo(
    () => buildLayout(graph, view, collapsed),
    [graph, view, collapsed]
  );

  const visible = useMemo(() => {
    return layout.filter((n) => {
      const sx = Math.round(n.x * zoom) + offsetX;
      const sy = Math.round(n.y * zoom) + offsetY;
      return sx >= -2 && sx < 72 && sy >= 0 && sy < 18;
    });
  }, [layout, zoom, offsetX, offsetY]);

  const focusIndex = Math.min(cursor, Math.max(0, visible.length - 1));
  const focused = visible[focusIndex];

  useInput((input, key) => {
    if (mode === "search") {
      if (key.escape) {
        setMode("graph");
        setSearchQuery("");
        return;
      }
      if (key.return) {
        const hits = searchIndex.search(searchQuery, 1);
        if (hits[0]) {
          setSelectedId(hits[0].id);
          setMode("panel");
          jumpToNode(hits[0].id, layout, setOffsetX, setOffsetY, setCursor, visible);
        }
        return;
      }
      return;
    }

    if (mode === "ai") {
      if (key.escape || input === "q") setMode("graph");
      return;
    }

    if (mode === "panel") {
      if (key.escape || input === "q") setMode("graph");
      if (input === "a") {
        setAiText(assistant.explainBusiness(graph, selectedId ?? undefined));
        setMode("ai");
      }
      return;
    }

    // graph mode
    if (input === "q" && key.ctrl) {
      exit();
      return;
    }
    if (input === "q") {
      exit();
      return;
    }
    if (key.escape) {
      setSelectedId(null);
      return;
    }

    if (input === "/") {
      setMode("search");
      setSearchQuery("");
      return;
    }
    if (input === "a" || input === "A") {
      setAiText(
        [
          assistant.explainBusiness(graph, selectedId ?? focused?.id),
          "",
          assistant.explainArchitecture(graph),
          "",
          assistant.analyzeRisks(graph, selectedId ?? focused?.id),
          "",
          "Suggested reading order:",
          ...assistant.suggestReadingOrder(graph).map((x) => `  - ${x}`),
        ].join("\n")
      );
      setMode("ai");
      return;
    }

    if (VIEW_KEYS[input]) {
      setView(VIEW_KEYS[input]);
      setCursor(0);
      setStatus(`View: ${VIEW_KEYS[input]} graph`);
      return;
    }
    if (input === "n") {
      setView("neural");
      setStatus("View: neural graph");
      return;
    }

    if (input === "tab" || key.tab) {
      if (focused) {
        setCollapsed((prev) => {
          const next = new Set(prev);
          if (next.has(focused.id)) next.delete(focused.id);
          else next.add(focused.id);
          return next;
        });
        setStatus(`Toggled collapse on ${focused.node.name}`);
      }
      return;
    }

    if (input === "+" || input === "=") {
      setZoom((z) => Math.min(3, z + 0.25));
      return;
    }
    if (input === "-" || input === "_") {
      setZoom((z) => Math.max(0.5, z - 0.25));
      return;
    }

    if (key.leftArrow) {
      if (key.shift) setOffsetX((x) => x + 4);
      else setCursor((c) => Math.max(0, c - 1));
      return;
    }
    if (key.rightArrow) {
      if (key.shift) setOffsetX((x) => x - 4);
      else setCursor((c) => Math.min(visible.length - 1, c + 1));
      return;
    }
    if (key.upArrow) {
      if (key.shift) setOffsetY((y) => y + 2);
      else moveVertical(visible, focusIndex, -1, setCursor);
      return;
    }
    if (key.downArrow) {
      if (key.shift) setOffsetY((y) => y - 2);
      else moveVertical(visible, focusIndex, 1, setCursor);
      return;
    }

    if (key.return && focused) {
      setSelectedId(focused.id);
      setMode("panel");
      return;
    }
  });

  const selected = selectedId ? graph.nodes.find((n) => n.id === selectedId) : null;
  const pulse = tick % 2 === 0;

  return (
    <Box flexDirection="column" width="100%" height="100%">
      <Header graph={graph} view={view} zoom={zoom} status={status} />
      <Box flexGrow={1}>
        <Box flexDirection="column" width={mode === "panel" || mode === "ai" ? "58%" : "100%"}>
          <GraphCanvas
            nodes={visible}
            allLayout={layout}
            graph={graph}
            focusId={focused?.id}
            zoom={zoom}
            offsetX={offsetX}
            offsetY={offsetY}
            pulse={pulse}
          />
        </Box>
        {(mode === "panel" || mode === "ai") && (
          <Box width="42%" borderStyle="single" borderColor="cyan" flexDirection="column" paddingX={1}>
            {mode === "ai" ? (
              <AiPanel text={aiText} />
            ) : selected ? (
              <SidePanel node={selected} graph={graph} />
            ) : (
              <Text dimColor>No selection</Text>
            )}
          </Box>
        )}
      </Box>
      {mode === "search" && (
        <Box borderStyle="single" borderColor="yellow" paddingX={1}>
          <Text color="yellow">Search: </Text>
          <TextInput
            value={searchQuery}
            onChange={setSearchQuery}
            onSubmit={(q) => {
              const hits = searchIndex.search(q, 1);
              if (hits[0]) {
                setSelectedId(hits[0].id);
                setMode("panel");
              }
            }}
            placeholder="file · class · function · API · module"
          />
          <Text dimColor>  (Enter open · Esc cancel)</Text>
        </Box>
      )}
      <Footer mode={mode} />
    </Box>
  );
}

function Header({
  graph,
  view,
  zoom,
  status,
}: {
  graph: KnowledgeGraph;
  view: GraphView;
  zoom: number;
  status: string;
}) {
  return (
    <Box flexDirection="column" marginBottom={0}>
      <Box>
        <Text bold color="cyan">
          ◉ NeuroGraph
        </Text>
        <Text>  {graph.project.name}</Text>
        <Text dimColor>
          {" "}
          · {graph.stats.fileCount} files · {graph.stats.moduleCount} modules ·{" "}
          {graph.stats.tokenReductionPct}% tokens saved
        </Text>
      </Box>
      <Box>
        <Text color="magenta">view:{view}</Text>
        <Text dimColor>  zoom:{zoom.toFixed(2)}  </Text>
        <Text dimColor>{status}</Text>
      </Box>
    </Box>
  );
}

function Footer({ mode }: { mode: Mode }) {
  return (
    <Box>
      <Text dimColor>
        [{mode}] ←→↑↓ move · Shift+arrows pan · Enter open · Tab collapse · / search · M modules · F
        folders · D deps · B business · A AI · +/- zoom · Q quit
      </Text>
    </Box>
  );
}

function GraphCanvas({
  nodes,
  allLayout,
  graph,
  focusId,
  zoom,
  offsetX,
  offsetY,
  pulse,
}: {
  nodes: LayoutNode[];
  allLayout: LayoutNode[];
  graph: KnowledgeGraph;
  focusId?: string;
  zoom: number;
  offsetX: number;
  offsetY: number;
  pulse: boolean;
}) {
  const width = 70;
  const height = 18;
  const grid: string[][] = Array.from({ length: height }, () =>
    Array.from({ length: width }, () => " ")
  );

  // Draw edges (glow-ish with · and ─)
  const pos = new Map(allLayout.map((n) => [n.id, n]));
  for (const e of graph.edges.slice(0, 400)) {
    const a = pos.get(e.source);
    const b = pos.get(e.target);
    if (!a || !b) continue;
    const ax = Math.round(a.x * zoom) + offsetX;
    const ay = Math.round(a.y * zoom) + offsetY;
    const bx = Math.round(b.x * zoom) + offsetX;
    const by = Math.round(b.y * zoom) + offsetY;
    drawLine(grid, ax, ay, bx, by, pulse ? "·" : "∙");
  }

  // Draw nodes
  for (const n of nodes) {
    const x = Math.round(n.x * zoom) + offsetX;
    const y = Math.round(n.y * zoom) + offsetY;
    if (y < 0 || y >= height || x < 0 || x >= width) continue;
    const focused = n.id === focusId;
    const glyph = focused ? (pulse ? "◉" : "◎") : kindGlyph(n.node.kind);
    grid[y][x] = glyph;
    const label = n.node.name.slice(0, 12);
    for (let i = 0; i < label.length; i++) {
      const lx = x + 2 + i;
      if (lx < width) grid[y][lx] = label[i];
    }
  }

  return (
    <Box flexDirection="column" borderStyle="round" borderColor="blue">
      {grid.map((row, i) => (
        <Text key={i}>
          {row.map((ch, j) => {
            const isFocus =
              focusId &&
              nodes.some((n) => {
                const x = Math.round(n.x * zoom) + offsetX;
                const y = Math.round(n.y * zoom) + offsetY;
                return n.id === focusId && y === i && (j === x || (j >= x + 2 && j < x + 2 + n.node.name.slice(0, 12).length));
              });
            if (ch === "◉" || ch === "◎") return <Text key={j} color="cyan" bold>{ch}</Text>;
            if (ch === "●" || ch === "◆" || ch === "▲" || ch === "■" || ch === "★")
              return <Text key={j} color={pulse ? "magenta" : "green"}>{ch}</Text>;
            if (ch === "·" || ch === "∙") return <Text key={j} color="gray">{ch}</Text>;
            if (isFocus) return <Text key={j} color="cyan">{ch}</Text>;
            return <Text key={j}>{ch}</Text>;
          })}
        </Text>
      ))}
    </Box>
  );
}

function SidePanel({ node, graph }: { node: SemanticNode; graph: KnowledgeGraph }) {
  const relatedNames = node.related
    .slice(0, 8)
    .map((id) => graph.nodes.find((n) => n.id === id || n.path === id)?.name ?? id);

  return (
    <Box flexDirection="column">
      <Text bold color="cyan">
        {node.name}
      </Text>
      <Text dimColor>
        {node.kind}
        {node.path ? ` · ${node.path}` : ""}
      </Text>
      <Text> </Text>
      <Text color="yellow">Purpose</Text>
      <Text>{node.purpose}</Text>
      <Text> </Text>
      <Text color="yellow">Responsibilities</Text>
      {node.responsibilities.slice(0, 6).map((r, i) => (
        <Text key={i}>• {r}</Text>
      ))}
      <Text> </Text>
      <Text color="yellow">Exports</Text>
      <Text>{node.exports.slice(0, 8).join(", ") || "—"}</Text>
      <Text> </Text>
      <Text color="yellow">Dependencies</Text>
      <Text>{node.dependencies.slice(0, 8).join(", ") || "—"}</Text>
      <Text> </Text>
      <Text color="yellow">Imported by</Text>
      <Text>{node.importedBy.slice(0, 8).join(", ") || "—"}</Text>
      <Text> </Text>
      <Text color="yellow">Related</Text>
      <Text>{relatedNames.join(", ") || "—"}</Text>
      <Text> </Text>
      <Text color="yellow">Summary</Text>
      <Text>{node.summary}</Text>
      <Text> </Text>
      <Text dimColor>
        Domain: {node.businessDomain} · Layer: {node.layer}
      </Text>
      <Text dimColor>Esc back · A AI focus</Text>
    </Box>
  );
}

function AiPanel({ text }: { text: string }) {
  const lines = text.split("\n").slice(0, 30);
  return (
    <Box flexDirection="column">
      <Text bold color="magenta">
        AI Assistant
      </Text>
      <Text> </Text>
      {lines.map((l, i) => (
        <Text key={i}>{l}</Text>
      ))}
      <Text> </Text>
      <Text dimColor>Esc back</Text>
    </Box>
  );
}

function buildLayout(
  graph: KnowledgeGraph,
  view: GraphView,
  collapsed: Set<string>
): LayoutNode[] {
  let pool = graph.nodes.filter((n) => {
    if (view === "folder") return n.kind === "folder" || n.kind === "project";
    if (view === "module" || view === "business")
      return n.kind === "module" || n.kind === "flow" || n.kind === "step" || n.kind === "project";
    if (view === "dependency") return n.kind === "file" || n.kind === "module" || n.kind === "project";
    if (view === "api") return n.kind === "api" || n.kind === "controller" || n.kind === "service";
    if (view === "database") return n.kind === "entity" || n.kind === "repository";
    if (view === "execution")
      return (
        n.kind === "file" ||
        n.kind === "component" ||
        n.kind === "service" ||
        n.kind === "controller" ||
        n.kind === "repository"
      );
    // neural: project + folders + top modules + key files
    return (
      n.kind === "project" ||
      n.kind === "folder" ||
      n.kind === "module" ||
      (n.kind === "file" && (n.metadata?.roles as string[] | undefined)?.length)
    );
  });

  // Cap for terminal performance
  pool = pool.slice(0, 120);

  // Hierarchical layout by depth from project
  const project = pool.find((n) => n.kind === "project");
  const depths = new Map<string, number>();
  if (project) depths.set(project.id, 0);

  for (const e of graph.edges) {
    if (!depths.has(e.source)) continue;
    const d = (depths.get(e.source) ?? 0) + 1;
    if (!depths.has(e.target) || depths.get(e.target)! > d) depths.set(e.target, d);
  }

  const byDepth = new Map<number, SemanticNode[]>();
  for (const n of pool) {
    if (collapsed.has(n.id) && n.kind !== "project") continue;
    const d = depths.get(n.id) ?? (n.kind === "project" ? 0 : n.kind === "folder" ? 1 : n.kind === "module" ? 1 : 2);
    if (!byDepth.has(d)) byDepth.set(d, []);
    byDepth.get(d)!.push(n);
  }

  const layout: LayoutNode[] = [];
  const maxDepth = Math.max(0, ...byDepth.keys());
  for (let d = 0; d <= maxDepth; d++) {
    const row = byDepth.get(d) ?? [];
    row.forEach((node, i) => {
      const y = 1 + d * 3;
      const spacing = Math.max(8, Math.floor(66 / Math.max(row.length, 1)));
      const x = 2 + i * spacing;
      layout.push({ id: node.id, node, x, y, depth: d });
    });
  }
  return layout;
}

function kindGlyph(kind: string): string {
  switch (kind) {
    case "project":
      return "★";
    case "module":
      return "◆";
    case "folder":
      return "■";
    case "api":
      return "▲";
    case "entity":
      return "▣";
    default:
      return "●";
  }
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
  for (let i = 0; i < 200; i++) {
    if (x >= 0 && y >= 0 && x < w && y < h) {
      if (grid[y][x] === " ") grid[y][x] = ch;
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

function moveVertical(
  visible: LayoutNode[],
  index: number,
  dir: number,
  setCursor: (fn: (c: number) => number) => void
) {
  if (!visible.length) return;
  const cur = visible[index];
  if (!cur) return;
  let best = -1;
  let bestScore = Infinity;
  visible.forEach((n, i) => {
    if (dir < 0 && n.y >= cur.y) return;
    if (dir > 0 && n.y <= cur.y) return;
    const score = Math.abs(n.x - cur.x) + Math.abs(n.y - cur.y) * 2;
    if (score < bestScore) {
      bestScore = score;
      best = i;
    }
  });
  if (best >= 0) setCursor(() => best);
  else setCursor((c) => Math.max(0, Math.min(visible.length - 1, c + dir)));
}

function jumpToNode(
  id: string,
  layout: LayoutNode[],
  setOffsetX: (n: number) => void,
  setOffsetY: (n: number) => void,
  setCursor: (n: number) => void,
  visible: LayoutNode[]
) {
  const n = layout.find((x) => x.id === id);
  if (!n) return;
  setOffsetX(30 - n.x);
  setOffsetY(8 - n.y);
  const idx = visible.findIndex((v) => v.id === id);
  if (idx >= 0) setCursor(idx);
}
