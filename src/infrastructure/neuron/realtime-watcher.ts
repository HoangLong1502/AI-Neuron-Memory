import fs from "node:fs";
import path from "node:path";
import { DEFAULT_IGNORE, SOURCE_EXTENSIONS } from "../../shared/constants.js";

export type WatchHandler = (changedPath: string) => void;

/**
 * Realtime project watcher — fires on source file changes.
 * Uses native fs.watch (recursive where supported) + debounce.
 */
export class RealtimeProjectWatcher {
  private watchers: fs.FSWatcher[] = [];
  private timer: ReturnType<typeof setTimeout> | null = null;
  private closed = false;

  constructor(
    private readonly root: string,
    private readonly onChange: WatchHandler,
    private readonly debounceMs = 600
  ) {}

  start(): void {
    const ignoreRoots = new Set(
      DEFAULT_IGNORE.map((p) =>
        p.replace(/^\*\*\//, "").replace(/\/\*\*$/, "").replace(/\*\*/g, "")
      ).filter((p) => p && !p.includes("*"))
    );

    try {
      const w = fs.watch(this.root, { recursive: true }, (_event, filename) => {
        if (!filename || this.closed) return;
        const rel = filename.split(path.sep).join("/");
        if (shouldIgnore(rel, ignoreRoots)) return;
        const ext = path.extname(rel).toLowerCase();
        if (!SOURCE_EXTENSIONS.has(ext) && !isConfigFile(rel)) return;
        this.schedule(path.join(this.root, filename));
      });
      this.watchers.push(w);
    } catch {
      // Fallback: watch top-level dirs non-recursively
      this.watchShallow(ignoreRoots);
    }
  }

  private watchShallow(ignoreRoots: Set<string>): void {
    const walk = (dir: string, depth: number) => {
      if (depth > 6 || this.closed) return;
      let entries: fs.Dirent[];
      try {
        entries = fs.readdirSync(dir, { withFileTypes: true });
      } catch {
        return;
      }
      try {
        const w = fs.watch(dir, () => this.schedule(dir));
        this.watchers.push(w);
      } catch {
        /* ignore */
      }
      for (const e of entries) {
        if (!e.isDirectory()) continue;
        if (ignoreRoots.has(e.name) || e.name.startsWith(".")) continue;
        walk(path.join(dir, e.name), depth + 1);
      }
    };
    walk(this.root, 0);
  }

  private schedule(changedPath: string): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      if (!this.closed) this.onChange(changedPath);
    }, this.debounceMs);
  }

  stop(): void {
    this.closed = true;
    if (this.timer) clearTimeout(this.timer);
    for (const w of this.watchers) {
      try {
        w.close();
      } catch {
        /* ignore */
      }
    }
    this.watchers = [];
  }
}

function shouldIgnore(rel: string, ignoreRoots: Set<string>): boolean {
  const parts = rel.split("/");
  if (parts.some((p) => ignoreRoots.has(p))) return true;
  if (rel.includes("node_modules") || rel.includes(".git") || rel.includes(".ai-context"))
    return true;
  if (rel.includes(".neurograph")) return true;
  return false;
}

function isConfigFile(rel: string): boolean {
  const base = path.basename(rel).toLowerCase();
  return [
    "package.json",
    "tsconfig.json",
    "go.mod",
    "cargo.toml",
    "composer.json",
    "pom.xml",
    "requirements.txt",
  ].includes(base);
}
