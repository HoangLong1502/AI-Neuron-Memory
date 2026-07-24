<div align="center">

```
 ███╗   ██╗███████╗██╗   ██╗██████╗  ██████╗  ██████╗ ██████╗  █████╗ ██████╗ ██╗  ██╗
 ████╗  ██║██╔════╝██║   ██║██╔══██╗██╔═══██╗██╔════╝ ██╔══██╗██╔══██╗██╔══██╗██║  ██║
 ██╔██╗ ██║█████╗  ██║   ██║██████╔╝██║   ██║██║  ███╗██████╔╝███████║██████╔╝███████║
 ██║╚██╗██║██╔══╝  ██║   ██║██╔══██╗██║   ██║██║   ██║██╔══██╗██╔══██║██╔═══╝ ██╔══██║
 ██║ ╚████║███████╗╚██████╔╝██║  ██║╚██████╔╝╚██████╔╝██║  ██║██║  ██║██║     ██║  ██║
 ╚═╝  ╚═══╝╚══════╝ ╚═════╝ ╚═╝  ╚═╝ ╚═════╝  ╚═════╝ ╚═╝  ╚═╝╚═╝  ╚═╝╚═╝     ╚═╝  ╚═╝
```

# NeuroGraph

### AI Context Generator for the LLM era

**Turn any codebase into a semantic knowledge graph.**  
LLMs understand your architecture — without reading every file.

[![License: MIT](https://img.shields.io/badge/License-MIT-22d3ee?style=for-the-badge&logo=opensourceinitiative&logoColor=white)](LICENSE)
[![Node.js](https://img.shields.io/badge/Node-%3E%3D18-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)](https://nodejs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![npm](https://img.shields.io/badge/npx-neurograph-ef4444?style=for-the-badge&logo=npm&logoColor=white)](#-quick-start)

```bash
npx neurograph
```

**Not a file explorer. A neural map of your software.**

[Features](#-why-neurograph) · [Quick Start](#-quick-start) · [Output](#-what-you-get) · [TUI](#-interactive-neural-graph) · [Docs](#-documentation)

<br/>

```
                         ★ Project
                    ╱───────┼───────╲
               ■ src              ■ backend
            ╱──┼──╲            ╱──┼──╲
         pages services     controller repository
           ●      ◆              ▲        ▣
              ╲    │    ╱─────────╱
               Booking ── Payment ── Ticket
```

</div>

---

## The problem

| Today | With NeuroGraph |
|------:|:----------------|
| Dump 200k tokens of source into ChatGPT | Load ~10k tokens of `.ai-context/` |
| Model guesses architecture | Model reads dependency + API + DB graphs |
| “Where do I change booking?” | Jump to the **Booking** module node |
| Context window burns money | **80–90%+ token reduction** on real projects |

> Self-scan of this repo: **34 files → 81.7% fewer tokens**, full architectural fidelity retained.

---

## Why NeuroGraph

<table>
<tr>
<td width="50%">

### Semantic, not syntactic
Every file, folder, and module gets **purpose**, **responsibilities**, **layer**, **domain**, and a &lt;100-token summary.

</td>
<td width="50%">

### Graphs LLMs can traverse
Dependency · Execution · API · Database · Business flow — edges, not walls of text.

</td>
</tr>
<tr>
<td width="50%">

### Interactive neural TUI
Fullscreen terminal UI: pan, zoom, search, collapse, inspect — your codebase as a living network.

</td>
<td width="50%">

### Incremental & parallel
AST cache + worker pool. Rescan only what changed. Built for large trees.

</td>
</tr>
</table>

**Stack detection out of the box**

`React` `Next.js` `Vue` `Angular` `Node` `Express` `NestJS` `Spring Boot` `Python` `Django` `Flask` `FastAPI` `Go` `Rust` `C#` `Laravel`

---

## Quick start

```bash
# one-shot — any project
npx neurograph

# or install globally
npm i -g neurograph
cd your-project
neurograph
```

```bash
neurograph . --no-ui              # generate .ai-context only
neurograph doctor                 # detect project type
neurograph export -f mermaid      # ship a diagram
neurograph --export svg --view dependency
```

**That’s it.** NeuroGraph scans → parses AST → builds graphs → writes `.ai-context/` → launches the neural UI.

---

## What you get

After one run, your repo contains:

```
.ai-context/
├── README_AI.md            ← hand this to your LLM first
├── overview.md             ← identity + token budget
├── architecture.md         ← layers & entry points
├── business_modules.md     ← Booking, Auth, Payment…
├── file_summary.json       ← every file, semantically
├── folder_summary.json
├── function_index.json
├── symbol_index.json
├── dependency_graph.json   ← imports / calls / uses
├── execution_graph.json    ← main → … → DB
├── api_graph.json          ← GET /movies → …
├── database_graph.json     ← Movie → Showtime → Seat
├── semantic_graph.json     ← full node/edge model
└── token_map.json          ← cross-refs, zero duplication
```

### Example: file node

```text
BookingService.ts
─────────────────────────────────
Purpose          Booking business logic
Responsibilities Reserve seats · Calculate total · Call payment
Exports          createBooking() · cancelBooking()
Dependencies     SeatRepository · PaymentService
Imported by      BookingController · BookingWorker
Layer            application · Domain: booking
Summary          Handles every booking operation.
```

### Example: execution chain

```text
main.tsx → App → Router → BookingPage
        → BookingService → BookingController
        → BookingRepository → PostgreSQL
```

---

## Interactive neural graph

The TUI is the primary interface — **not** a wall of logs.

| Key | Action |
|:---:|--------|
| `← → ↑ ↓` | Move focus |
| `Shift + arrows` | Pan the network |
| `Enter` | Open side panel |
| `Esc` | Back |
| `Tab` | Collapse / expand |
| `/` | Fuzzy search (file · class · API · module) |
| `M` `F` `D` `B` | Module · Folder · Dependency · Business views |
| `A` | AI assistant — architecture, risks, reading order |
| `+` `-` | Zoom |
| `Q` | Quit |

```
┌─ ◉ NeuroGraph  mini-app · 4 files · 2 modules · 81% tokens saved ─┐
│ view:neural  zoom:1.00                                               │
│                                                                      │
│          ★ mini-app                                                  │
│         ╱    │    ╲                                                  │
│     ■ services  ■ controllers  ■ repositories                        │
│         │           │                │                               │
│    ◆ Booking   ▲ BookingCtrl    ▣ SeatRepo                           │
│                                                                      │
├──────────────────────────────────┬───────────────────────────────────┤
│                                  │ BookingService.ts                 │
│                                  │ Purpose  Booking business logic   │
│                                  │ Exports  createBooking() …        │
└──────────────────────────────────┴───────────────────────────────────┘
```

---

## How it works

```mermaid
flowchart LR
  A[Detect stack] --> B[Scan sources]
  B --> C[Parse AST]
  C --> D[Analyze + Summarize]
  D --> E[Business modules]
  E --> F[Build graphs]
  F --> G[".ai-context/"]
  G --> H[Neural TUI]
```

| Stage | What happens |
|-------|----------------|
| **Detect** | Reads `package.json`, `go.mod`, `pom.xml`, `artisan`, … |
| **Scan** | Ignores `node_modules`, `.git`, `dist`, `vendor`, `target`, … |
| **Parse** | Babel AST for TS/JS · structural parsers for Py/Go/Java/Rust/C#/PHP |
| **Analyze** | Purpose · layer · domain · imports · who-imports-me |
| **Modules** | Clusters Booking / Payment / Auth / Dashboard… |
| **Graphs** | Dependency · execution · API · DB · business flow |
| **Cache** | `.neurograph/cache.json` — only dirty files reparse |
| **Export** | `markdown` `json` `yaml` `mermaid` `graphviz` `svg` |

Clean Architecture under the hood:

```
domain → application → infrastructure → presentation (CLI + TUI)
         ↑ plugins register parsers / detectors / analyzers
```

---

## Feed it to Cursor / Claude / GPT / Copilot

Paste this into your system prompt or chat:

```text
You are working on a codebase described by NeuroGraph in .ai-context/.
Prefer those files over the full repository.
Start with README_AI.md + overview.md + architecture.md.
Traverse node IDs via dependency_graph.json and semantic_graph.json.
Only open raw source when writing a precise patch.
```

---

## Plugins

Extend NeuroGraph without forking:

```js
// .neurograph/plugins/my-analyzer.mjs
export default {
  id: "my-analyzer",
  name: "My Analyzer",
  version: "1.0.0",
  register(api) {
    api.registerAnalyzer({
      id: "tag-legacy",
      afterAnalyze(analysis) {
        if (analysis.relativePath.includes("legacy")) {
          analysis.responsibilities.push("Legacy — prefer not to extend");
        }
        return analysis;
      },
    });
  },
};
```

Hooks: `registerParser` · `registerDetector` · `registerAnalyzer`  
See [`docs/PLUGINS.md`](docs/PLUGINS.md).

---

## Programmatic API

```ts
import { BuildKnowledgeGraphUseCase } from "neurograph";

const { graph, contextFiles } = await new BuildKnowledgeGraphUseCase().execute({
  root: process.cwd(),
  onProgress: (e) => console.log(e.phase, e.message),
});

console.log(graph.stats.tokenReductionPct + "% tokens saved");
```

---

## CLI reference

```text
neurograph [path] [options]

  -o, --output <dir>       Context output directory
  -c, --concurrency <n>    Parallel workers
  --no-cache               Full rescan
  --no-ui                  Skip interactive TUI
  --ui-only                Open TUI from cached graph
  --plugins <dir>          Custom plugin directory
  --export <format>        markdown|json|yaml|mermaid|graphviz|svg|png
  --view <view>            neural|module|folder|dependency|business|api|database|execution

  neurograph doctor [path]
  neurograph export -f mermaid -o graph.mmd
```

---

## Development

```bash
git clone https://github.com/neurograph-ai/neurograph.git
cd neurograph
npm install
npm run build
npm test
npm run dev -- ./test/fixtures/mini-app --no-ui
```

| Script | Purpose |
|--------|---------|
| `npm run build` | Bundle CLI + library |
| `npm test` | Vitest suite |
| `npm run typecheck` | Strict TypeScript |
| `npm run dev` | Run via `tsx` |

---

## Documentation

- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — Clean Architecture map
- [`docs/PLUGINS.md`](docs/PLUGINS.md) — write custom analyzers
- [`docs/AI_CONTEXT.md`](docs/AI_CONTEXT.md) — how LLMs should read the pack
- [`CONTRIBUTING.md`](CONTRIBUTING.md) — PR guidelines

---

## Roadmap

- [ ] Tree-sitter parsers for deeper multi-language AST
- [ ] Live watch mode (rebuild graph on save)
- [ ] VS Code / Cursor extension that embeds the neural view
- [ ] Optional LLM-refined summaries (local or API)
- [ ] Native PNG export via sharp

PRs welcome — especially language plugins and real-world fixture repos.

---

<div align="center">

### Stop pasting your entire repo into the model.

### Give it a brain.

```bash
npx neurograph
```

**MIT License** · Built for developers who ship with AI

⭐ Star the repo if NeuroGraph saves you tokens — or your sanity.

</div>
# AI-Neuron-Memory
