import fs from "node:fs/promises";
import path from "node:path";
import type { CacheManager } from "../../domain/ports/index.js";
import type { CacheEntry, CacheStore, ScannedFile } from "../../domain/entities/index.js";
import { CACHE_DIR, CACHE_FILE, GRAPH_VERSION } from "../../shared/constants.js";

export class FileCacheManager implements CacheManager {
  private cachePath(root: string): string {
    return path.join(root, CACHE_DIR, CACHE_FILE);
  }

  async load(root: string): Promise<CacheStore> {
    try {
      const raw = await fs.readFile(this.cachePath(root), "utf8");
      const store = JSON.parse(raw) as CacheStore;
      if (store.version !== GRAPH_VERSION) {
        return { version: GRAPH_VERSION, files: {} };
      }
      return store;
    } catch {
      return { version: GRAPH_VERSION, files: {} };
    }
  }

  async save(root: string, store: CacheStore): Promise<void> {
    const dir = path.join(root, CACHE_DIR);
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(this.cachePath(root), JSON.stringify(store, null, 2), "utf8");
  }

  get(store: CacheStore, relativePath: string, hash: string): CacheEntry | undefined {
    const entry = store.files[relativePath];
    if (!entry || entry.hash !== hash) return undefined;
    return entry;
  }

  set(store: CacheStore, relativePath: string, entry: CacheEntry): void {
    store.files[relativePath] = entry;
  }

  isStale(store: CacheStore, file: ScannedFile): boolean {
    const entry = store.files[file.relativePath];
    if (!entry) return true;
    return entry.hash !== file.hash || entry.mtimeMs !== file.mtimeMs;
  }
}
