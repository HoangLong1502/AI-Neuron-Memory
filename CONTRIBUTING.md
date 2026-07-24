# Contributing to NeuroGraph

## Setup

```bash
npm install
npm run build
npm test
npm run dev -- ./test/fixtures/mini-app --no-ui
```

## Principles

1. Keep Clean Architecture boundaries (domain has no infrastructure imports).
2. Prefer AST parsers over regex; regex only as fallback / non-TS languages until tree-sitter plugins land.
3. Summaries must stay under ~100 tokens; cross-reference IDs instead of duplicating text.
4. Every new language support should be a plugin implementing `LanguageParser`.

## Pull requests

- Include tests for parser/analyzer changes
- Run `npm run typecheck && npm test && npm run build`
- Update docs if CLI flags or `.ai-context` schema change
