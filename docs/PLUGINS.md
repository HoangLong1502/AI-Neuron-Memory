# Plugin Development

## Quick start

1. Create `.neurograph/plugins/hello.mjs` in the target project
2. Export a default plugin object
3. Run `neurograph`

```js
/** @type {import('neurograph').Plugin} */
export default {
  id: "hello",
  name: "Hello Plugin",
  version: "0.1.0",
  register(api) {
    api.registerAnalyzer({
      id: "hello-hook",
      afterParse(result) {
        return result;
      },
      afterAnalyze(analysis) {
        analysis.metadata = {
          ...analysis.metadata,
          plugin: "hello",
        };
        return analysis;
      },
    });
  },
};
```

## Custom language parser

```js
export default {
  id: "kotlin-lite",
  name: "Kotlin Lite",
  version: "0.1.0",
  register(api) {
    api.registerParser({
      id: "kotlin",
      languages: ["other"],
      extensions: [".kt"],
      canParse(file) {
        return file.relativePath.endsWith(".kt");
      },
      async parse(file, content) {
        const exports = [...content.matchAll(/^(?:class|fun|object)\s+(\w+)/gm)].map((m) => m[1]);
        return {
          file,
          imports: [],
          exports,
          symbols: exports.map((name) => ({
            id: `class:${file.relativePath}:${name}`,
            name,
            kind: "class",
            fileId: `file:${file.relativePath}`,
            exported: true,
            summary: `Kotlin symbol ${name}`,
          })),
          roles: ["class"],
          apis: [],
          entities: [],
        };
      },
    });
  },
};
```

## Project type detector

```js
api.registerDetector({
  id: "remix",
  priority: 82,
  detect(_root, signals) {
    return signals.packageJson && signals.packageJson.dependencies?.["@remix-run/react"]
      ? "react"
      : null;
  },
});
```
