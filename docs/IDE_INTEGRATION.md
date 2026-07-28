# IDE Integration — Cursor & VS Code

NeuroGraph does **not** replace the editor. It generates a compact brain (`.ai-context/`) that the IDE’s AI can load instead of the whole repo.

## One-time setup (any project)

**Một lệnh** (không cần clone thủ công):

```bash
npx --yes github:HoangLong1502/AI-Neuron-Memory -- --no-ui
```

Hoặc sau khi `npm publish`:

```bash
npx neurograph --no-ui
```

---

## Cursor

### 1. Project rule (recommended)

Copy into the target repo:

`.cursor/rules/neurograph.mdc`

(Already present in this NeuroGraph repo.) The rule tells the Agent to read `.ai-context/` first.

### 2. Chat / Agent context

In Composer or Chat, attach:

| File | When |
|------|------|
| `@.ai-context/README_AI.md` | Always start here |
| `@.ai-context/overview.md` | Project stats + stack |
| `@.ai-context/architecture.md` | Layers / entry points |
| `@.ai-context/business_modules.md` | Domain work |
| `@.ai-context/neuron_map.json` | File ↔ file links |
| `@.ai-context/file_summary.json` | Deep file semantics |

Example prompt:

> Using NeuroGraph context in `.ai-context/`, explain how booking flows from UI to DB. Prefer graphs over opening every source file.

### 3. Terminal

```bash
npx neurograph          # regenerate + open 3D map
npx neurograph map      # 3D map only
npx neurograph --no-ui  # context pack only
```

### 4. Optional: index for @-search

Keep `.ai-context/` in the repo (or generate in CI) so `@` file search finds it. Add to `.gitignore` only if you prefer local-only packs.

---

## VS Code (+ GitHub Copilot)

### 1. Tasks

This repo ships `.vscode/tasks.json`:

- **Terminal → Run Task… → NeuroGraph: Generate AI Context**
- **NeuroGraph: Open 3D Neuron Map**

### 2. Copilot Chat

```
#context .ai-context/README_AI.md
#context .ai-context/overview.md
#context .ai-context/dependency_graph.json
```

Or drag those files into the chat panel.

### 3. Workspace tip

Add a VS Code workspace recommendation / note in README:

> Before asking Copilot about architecture, run task **NeuroGraph: Generate AI Context**.

---

## What the IDE actually uses

```
.ai-context/
  README_AI.md          ← instructions for the model
  overview.md
  architecture.md
  business_modules.md
  file_summary.json
  neuron_map.json       ← A imports B …
  dependency_graph.json
  …
```

The **3D map** (`neurograph map`) is for humans. The **JSON/MD pack** is for Cursor/Copilot/Claude.

---

## Suggested workflow

1. `npx neurograph --no-ui` after big refactors (or on a git hook / CI).
2. In Cursor: rely on the rule + `@.ai-context/…` for hard questions.
3. Only open raw source when applying a patch.
