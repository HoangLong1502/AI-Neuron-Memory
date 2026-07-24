import fs from "node:fs/promises";
import path from "node:path";
import type {
  AnalyzerHook,
  LanguageParser,
  Plugin,
  PluginAPI,
  ProjectTypeDetector,
} from "../../domain/ports/index.js";
import type { DefaultParserRegistry } from "../parser/registry.js";
import type { DefaultProjectDetector } from "../scanner/detector.js";

export class PluginEngine {
  private hooks: AnalyzerHook[] = [];

  constructor(
    private readonly parsers: DefaultParserRegistry,
    private readonly detector: DefaultProjectDetector
  ) {}

  createAPI(): PluginAPI {
    return {
      registerParser: (parser: LanguageParser) => this.parsers.register(parser),
      registerDetector: (detector: ProjectTypeDetector) => this.detector.addDetector(detector),
      registerAnalyzer: (hook: AnalyzerHook) => this.hooks.push(hook),
    };
  }

  async loadBuiltin(): Promise<void> {
    const { TypeScriptParser } = await import("../parser/plugins/typescript.js");
    const { PythonParser } = await import("../parser/plugins/python.js");
    const { createGenericParsers } = await import("../parser/plugins/generic.js");

    const api = this.createAPI();
    api.registerParser(new TypeScriptParser());
    api.registerParser(new PythonParser());
    for (const p of createGenericParsers()) api.registerParser(p);
  }

  async loadFromDirectory(dir: string): Promise<string[]> {
    const loaded: string[] = [];
    let entries: string[] = [];
    try {
      entries = await fs.readdir(dir);
    } catch {
      return loaded;
    }
    const api = this.createAPI();
    for (const entry of entries) {
      if (!entry.endsWith(".js") && !entry.endsWith(".mjs") && !entry.endsWith(".cjs")) continue;
      try {
        const mod = await import(pathToFileUrl(path.join(dir, entry)));
        const plugin: Plugin | undefined = mod.default ?? mod.plugin;
        if (plugin?.register) {
          await plugin.register(api);
          loaded.push(plugin.id ?? entry);
        }
      } catch (err) {
        console.warn(`Failed to load plugin ${entry}:`, (err as Error).message);
      }
    }
    return loaded;
  }

  getHooks(): AnalyzerHook[] {
    return this.hooks;
  }
}

function pathToFileUrl(p: string): string {
  const resolved = path.resolve(p);
  let url = resolved.replace(/\\/g, "/");
  if (!url.startsWith("/")) url = `/${url}`;
  return `file://${url}`;
}
