# NeuroGraph Architecture

## Goals

1. Produce LLM-consumable context that preserves architecture with minimal tokens.
2. Keep language support extensible via plugins.
3. Make the interactive neural graph the primary human UI.

## Clean Architecture map

| Layer | Responsibility | Location |
|-------|----------------|----------|
| Domain | Entities, ports (interfaces) | `src/domain` |
| Application | Orchestrate scan → parse → analyze → graph → context | `src/application` |
| Infrastructure | FS, Babel AST, heuristics, cache, export | `src/infrastructure` |
| Presentation | Commander CLI + Ink TUI | `src/presentation` |

Dependencies point **inward**. Parsers never import the TUI; the TUI never imports Babel.

## Pipeline

```
detect → scan → (cache?) → parse AST → analyze file
      → analyze folders → detect modules
      → build graphs (dep / exec / api / db / flow)
      → write .ai-context → launch TUI
```

## Graph model

- **Nodes**: project, folder, file, module, symbol kinds, api, entity, flow, step
- **Edges**: imports, calls, extends, implements, injects, uses, owns, renders, belongsTo, contains, flowsTo, persists, relatedTo

Each node is independently understandable: purpose, responsibilities, summary, related IDs.

## Incremental cache

`.neurograph/cache.json` maps `relativePath → { hash, parse, analysis }`.
Rebuild skips parse/analyze when hash matches.

## Extensibility

`PluginEngine` exposes:

- `registerParser`
- `registerDetector`
- `registerAnalyzer` (afterParse / afterAnalyze hooks)
