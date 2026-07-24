# Using .ai-context with LLMs

## System prompt snippet

```
You are working on a codebase described by a NeuroGraph context pack in .ai-context/.
Prefer these files over requesting the full repository.
Traverse node IDs via dependency_graph.json and semantic_graph.json.
Only open raw source when implementing a precise patch.
```

## Cursor / Copilot

- Add `.ai-context/README_AI.md` and `overview.md` to the chat/context
- For focused work, also attach the relevant business module section and `api_graph.json`

## Suggested load order

1. `README_AI.md`
2. `overview.md`
3. `architecture.md`
4. `business_modules.md`
5. Graphs as needed (`api`, `database`, `execution`, `dependency`)
6. `file_summary.json` entries by ID
