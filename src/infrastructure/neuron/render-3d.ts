import type { NeuronMap } from "./build-neuron-map.js";

/** Futuristic teal scale — darker = leaf, brighter = hub. */
const TEAL = {
  dim: "#0f766e",
  mid: "#14b8a6",
  bright: "#2dd4bf",
  glow: "#5eead4",
  link: "rgba(45, 212, 191, 0.28)",
  linkStrong: "rgba(94, 234, 212, 0.45)",
  bg: "#000000",
};

export interface ForceGraph3DPayload {
  nodes: Array<{
    id: string;
    name: string;
    path: string;
    group: string;
    color: string;
    val: number;
    purpose: string;
    summary: string;
    degree: number;
    layer: string;
  }>;
  links: Array<{
    source: string;
    target: string;
    kind: string;
    description: string;
    weight: number;
  }>;
  meta: {
    project: string;
    generatedAt: string;
    neuronCount: number;
    synapseCount: number;
  };
}

/** Convert NeuronMap → 3d-force-graph data (cyan futuristic palette). */
export function toForceGraph3D(map: NeuronMap): ForceGraph3DPayload {
  const hubSet = new Set(map.hubs);
  const maxDeg = Math.max(1, ...map.neurons.map((n) => n.degree));

  return {
    nodes: map.neurons.map((n) => {
      const t = n.degree / maxDeg;
      const color = hubSet.has(n.id) || t > 0.65 ? TEAL.glow : t > 0.3 ? TEAL.bright : TEAL.mid;
      // Tiny nodes — hubs slightly larger
      const val = 0.35 + t * 0.55 + (hubSet.has(n.id) ? 0.25 : 0);
      return {
        id: n.id,
        name: n.name,
        path: n.path,
        group: n.domain,
        color,
        val,
        purpose: n.purpose,
        summary: n.summary,
        degree: n.degree,
        layer: n.layer,
      };
    }),
    links: map.synapses.map((s) => ({
      source: s.from,
      target: s.to,
      kind: s.kind,
      description: s.description,
      weight: s.weight,
    })),
    meta: {
      project: map.project,
      generatedAt: map.generatedAt,
      neuronCount: map.stats.neuronCount,
      synapseCount: map.stats.synapseCount,
    },
  };
}

/** Self-contained HTML — static tiny cyan nodes, black void, zoomable 3D. */
export function renderNeuron3DHtml(map: NeuronMap): string {
  const data = toForceGraph3D(map);
  const json = JSON.stringify(data).replace(/</g, "\\u003c");

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>NeuroGraph — ${escapeHtml(map.project)}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;600&family=Orbitron:wght@500;700&display=swap" rel="stylesheet" />
  <style>
    :root {
      --teal: #2dd4bf;
      --teal-dim: rgba(45, 212, 191, 0.14);
      --teal-border: rgba(45, 212, 191, 0.35);
      --ink: #000;
      --muted: rgba(167, 243, 208, 0.55);
    }
    * { box-sizing: border-box; }
    html, body {
      margin: 0; height: 100%; background: var(--ink); overflow: hidden;
      font-family: "JetBrains Mono", ui-monospace, monospace;
    }
    #graph { width: 100vw; height: 100vh; background: #000; }
    /* vignette */
    #vignette {
      pointer-events: none; position: fixed; inset: 0; z-index: 5;
      background:
        radial-gradient(ellipse at center, transparent 40%, rgba(0,0,0,.75) 100%),
        linear-gradient(180deg, rgba(0,40,40,.12), transparent 30%, transparent 70%, rgba(0,0,0,.4));
    }
    #scan {
      pointer-events: none; position: fixed; inset: 0; z-index: 4; opacity: .04;
      background: repeating-linear-gradient(
        0deg,
        transparent,
        transparent 2px,
        rgba(45,212,191,.35) 3px
      );
    }
    #hud {
      position: fixed; top: 20px; left: 20px; z-index: 10;
      color: var(--teal); pointer-events: none;
      background: rgba(0,0,0,.55);
      border: 1px solid var(--teal-border);
      box-shadow: 0 0 24px rgba(45,212,191,.12), inset 0 0 24px rgba(45,212,191,.04);
      border-radius: 2px; padding: 14px 18px;
      max-width: min(440px, 92vw);
      backdrop-filter: blur(10px);
    }
    #hud::before {
      content: ""; position: absolute; top: 0; left: 0; width: 28px; height: 1px;
      background: var(--teal); box-shadow: 40px 0 0 var(--teal);
    }
    #hud h1 {
      margin: 0 0 6px; font-family: Orbitron, sans-serif;
      font-size: 13px; font-weight: 700; letter-spacing: .18em;
      color: var(--teal); text-shadow: 0 0 18px rgba(45,212,191,.45);
    }
    #hud .sub { font-size: 11px; color: var(--muted); line-height: 1.55; }
    #hud .live { color: var(--teal); }
    #hud .dot {
      display: inline-block; width: 6px; height: 6px; border-radius: 50%;
      background: var(--teal); margin-right: 8px;
      box-shadow: 0 0 10px var(--teal);
    }
    #hint {
      position: fixed; bottom: 20px; left: 50%; transform: translateX(-50%);
      z-index: 10; pointer-events: none;
      font-size: 10px; letter-spacing: .14em; text-transform: uppercase;
      color: rgba(45,212,191,.45);
      border: 1px solid rgba(45,212,191,.15);
      padding: 8px 14px; background: rgba(0,0,0,.5);
    }
    #tip {
      position: fixed; z-index: 20; display: none; pointer-events: none;
      background: rgba(0,0,0,.92); color: #ecfdf5;
      border: 1px solid var(--teal-border);
      box-shadow: 0 0 30px rgba(45,212,191,.15);
      border-radius: 2px; padding: 12px 14px; font-size: 11px; max-width: 360px;
    }
    #tip b { color: var(--teal); font-family: Orbitron, sans-serif; font-size: 12px; letter-spacing: .06em; }
    #tip .muted { color: var(--muted); margin-top: 4px; }
    #tip .path { color: #5eead4; opacity: .8; margin-top: 2px; word-break: break-all; }
  </style>
  <script src="https://unpkg.com/3d-force-graph@1.73.3/dist/3d-force-graph.min.js"></script>
</head>
<body>
  <div id="vignette"></div>
  <div id="scan"></div>
  <div id="hud">
    <h1>NEUROGRAPH // NEURAL FIELD</h1>
    <div class="sub">
      <span class="dot"></span><span class="live" id="live">STATIC FIELD</span>
      · <span id="stats">${data.meta.neuronCount} nodes · ${data.meta.synapseCount} links</span><br/>
      ${escapeHtml(map.project)} — scroll to zoom · drag to orbit · click node to focus
    </div>
  </div>
  <div id="hint">scroll = zoom &nbsp;·&nbsp; drag = rotate &nbsp;·&nbsp; nodes locked after layout</div>
  <div id="tip"></div>
  <div id="graph"></div>
  <script>
    const INITIAL = ${json};
    const el = document.getElementById('graph');
    const tip = document.getElementById('tip');
    const liveEl = document.getElementById('live');
    const statsEl = document.getElementById('stats');

    function escapeHtml(s) {
      return String(s).replace(/[&<>"']/g, m => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
    }

    function freezeNodes(graph) {
      const { nodes } = graph.graphData();
      for (const n of nodes) {
        n.fx = n.x;
        n.fy = n.y;
        n.fz = n.z;
      }
      // halt layout energy so nodes stay put
      try { graph.d3AlphaTarget(0); } catch (_) {}
      liveEl.textContent = 'STATIC FIELD';
    }

    const Graph = ForceGraph3D()(el)
      .backgroundColor('#000000')
      .showNavInfo(false)
      .nodeId('id')
      .nodeLabel(n => n.name)
      .nodeRelSize(0.9)
      .nodeVal(n => n.val)
      .nodeColor(n => n.color)
      .nodeOpacity(0.92)
      .nodeResolution(12)
      .linkSource('source')
      .linkTarget('target')
      .linkColor(l => (l.kind === 'imports' || l.kind === 'calls')
        ? 'rgba(94, 234, 212, 0.42)'
        : 'rgba(45, 212, 191, 0.18)')
      .linkWidth(l => Math.max(0.15, Math.min(0.55, (l.weight || 1) * 0.25)))
      .linkOpacity(0.85)
      .linkDirectionalParticles(l => (l.kind === 'imports' || l.kind === 'calls') ? 1 : 0)
      .linkDirectionalParticleWidth(0.6)
      .linkDirectionalParticleSpeed(0.0025)
      .linkDirectionalParticleColor(() => '#5eead4')
      .enableNodeDrag(false)
      .cooldownTicks(90)
      .cooldownTime(2800)
      .onEngineStop(() => freezeNodes(Graph))
      .onNodeHover(n => {
        el.style.cursor = n ? 'pointer' : 'grab';
        if (!n) { tip.style.display = 'none'; return; }
        tip.style.display = 'block';
        tip.innerHTML = '<b>'+escapeHtml(n.name)+'</b>'
          + '<div class="path">'+escapeHtml(n.path)+'</div>'
          + '<div style="margin-top:8px">'+escapeHtml(n.purpose||'')+'</div>'
          + '<div class="muted">'+escapeHtml(n.summary||'')+'</div>';
      })
      .onNodeClick(n => {
        if (!n) return;
        const dist = 38;
        Graph.cameraPosition(
          { x: (n.x||0), y: (n.y||0) + dist * 0.35, z: (n.z||0) + dist },
          n,
          900
        );
      })
      .graphData({
        nodes: INITIAL.nodes.map(n => ({ ...n })),
        links: INITIAL.links.map(l => ({ ...l }))
      });

    // Tight neural packing, then freeze
    Graph.d3Force('charge').strength(-18);
    Graph.d3Force('link').distance(18).strength(0.55);
    if (Graph.d3Force('center')) Graph.d3Force('center').strength(0.35);

    // Camera: start pulled back; user zooms with scroll (TrackballControls)
    Graph.cameraPosition({ x: 0, y: 40, z: 160 });
    const controls = Graph.controls();
    if (controls) {
      controls.noPan = false;
      controls.rotateSpeed = 0.6;
      controls.zoomSpeed = 1.15;
      controls.minDistance = 8;
      controls.maxDistance = 900;
      // stop any auto-rotate if present
      if ('autoRotate' in controls) controls.autoRotate = false;
    }

    // Safety freeze if engine doesn't stop promptly
    setTimeout(() => freezeNodes(Graph), 3200);

    window.addEventListener('mousemove', e => {
      tip.style.left = (e.clientX + 14) + 'px';
      tip.style.top = (e.clientY + 14) + 'px';
    });

    async function applyPayload(payload) {
      if (!payload || !payload.nodes) return;
      // unpin, relayout briefly, then freeze again
      Graph.cooldownTicks(90);
      Graph.graphData({
        nodes: payload.nodes.map(n => ({ ...n })),
        links: payload.links.map(l => ({ ...l }))
      });
      Graph.d3Force('charge').strength(-18);
      Graph.d3Force('link').distance(18).strength(0.55);
      liveEl.textContent = 'RECOMPUTING…';
      statsEl.textContent = payload.meta.neuronCount + ' nodes · ' + payload.meta.synapseCount + ' links';
      setTimeout(() => freezeNodes(Graph), 3000);
    }

    async function poll() {
      try {
        const r = await fetch('/api/graph.json?ts=' + Date.now(), { cache: 'no-store' });
        if (r.ok) {
          const payload = await r.json();
          const cur = Graph.graphData();
          if (payload.meta && (
            payload.meta.synapseCount !== (INITIAL._lastSyn ?? INITIAL.meta.synapseCount) ||
            payload.meta.neuronCount !== (INITIAL._lastNeu ?? INITIAL.meta.neuronCount) ||
            payload.meta.generatedAt !== (INITIAL._lastAt ?? INITIAL.meta.generatedAt)
          )) {
            INITIAL._lastSyn = payload.meta.synapseCount;
            INITIAL._lastNeu = payload.meta.neuronCount;
            INITIAL._lastAt = payload.meta.generatedAt;
            // only rebuild when data actually changed
            if (payload.meta.generatedAt !== INITIAL.meta.generatedAt) {
              INITIAL.meta = payload.meta;
              await applyPayload(payload);
            }
          }
          void cur;
        }
      } catch (_) {}
    }
    setInterval(poll, 4000);

    if (typeof EventSource !== 'undefined') {
      try {
        const es = new EventSource('/api/events');
        es.onmessage = (ev) => {
          try {
            const payload = JSON.parse(ev.data);
            if (payload.meta && payload.meta.generatedAt !== INITIAL.meta.generatedAt) {
              INITIAL.meta = payload.meta;
              applyPayload(payload);
            }
          } catch (_) {}
        };
      } catch (_) {}
    }
  </script>
</body>
</html>`;
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
