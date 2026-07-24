import fs from "node:fs/promises";
import path from "node:path";
import fg from "fast-glob";
import ignore from "ignore";
import type { ProjectScanner, ScanOptions } from "../../domain/ports/index.js";
import type { ScannedFile, ScanResult } from "../../domain/entities/index.js";
import type { Language } from "../../shared/types/index.js";
import { DEFAULT_IGNORE, SOURCE_EXTENSIONS } from "../../shared/constants.js";
import { hashContent, relativePosix, toPosix } from "../../shared/utils/index.js";
import { DefaultProjectDetector } from "./detector.js";

const EXT_TO_LANG: Record<string, Language> = {
  ".ts": "typescript",
  ".tsx": "typescript",
  ".js": "javascript",
  ".jsx": "javascript",
  ".mjs": "javascript",
  ".cjs": "javascript",
  ".py": "python",
  ".go": "go",
  ".java": "java",
  ".rs": "rust",
  ".cs": "csharp",
  ".php": "php",
  ".sql": "sql",
  ".graphql": "graphql",
  ".gql": "graphql",
  ".vue": "javascript",
  ".svelte": "javascript",
};

export class FileSystemScanner implements ProjectScanner {
  constructor(private readonly detector = new DefaultProjectDetector()) {}

  async scan(root: string, options: ScanOptions = {}): Promise<ScanResult> {
    const absRoot = path.resolve(root);
    const project = await this.detector.detect(absRoot);
    const ignorePatterns = [...DEFAULT_IGNORE, ...(options.ignorePatterns ?? [])];
    const maxSize = options.maxFileSize ?? 2_000_000;

    const gitignore = await loadGitignore(absRoot);
    const ig = ignore().add(gitignore);

    const patterns = options.includePatterns ?? ["**/*"];
    const entries = await fg(patterns, {
      cwd: absRoot,
      onlyFiles: true,
      dot: false,
      absolute: false,
      ignore: ignorePatterns,
      followSymbolicLinks: false,
      suppressErrors: true,
    });

    const files: ScannedFile[] = [];
    let ignoredCount = 0;
    const folderSet = new Set<string>();

    for (const rel of entries) {
      const posixRel = toPosix(rel);
      if (ig.ignores(posixRel)) {
        ignoredCount++;
        continue;
      }
      const ext = path.extname(posixRel).toLowerCase();
      if (!SOURCE_EXTENSIONS.has(ext) && !isConfigSignal(posixRel)) {
        ignoredCount++;
        continue;
      }

      const abs = path.join(absRoot, rel);
      let stat;
      try {
        stat = await fs.stat(abs);
      } catch {
        ignoredCount++;
        continue;
      }
      if (stat.size > maxSize) {
        ignoredCount++;
        continue;
      }

      let content: Buffer;
      try {
        content = await fs.readFile(abs);
      } catch {
        ignoredCount++;
        continue;
      }

      // Track folders
      let dir = path.posix.dirname(posixRel);
      while (dir && dir !== ".") {
        folderSet.add(dir);
        dir = path.posix.dirname(dir);
      }

      files.push({
        path: abs,
        relativePath: posixRel,
        language: EXT_TO_LANG[ext] ?? "other",
        hash: hashContent(content),
        size: stat.size,
        mtimeMs: stat.mtimeMs,
      });
    }

    files.sort((a, b) => a.relativePath.localeCompare(b.relativePath));

    return {
      project: { ...project, root: absRoot },
      files,
      folders: [...folderSet].sort(),
      ignoredCount,
      scannedAt: new Date().toISOString(),
    };
  }
}

function isConfigSignal(rel: string): boolean {
  const base = path.basename(rel).toLowerCase();
  return [
    "package.json",
    "tsconfig.json",
    "go.mod",
    "cargo.toml",
    "composer.json",
    "pom.xml",
    "requirements.txt",
    "pyproject.toml",
    "manage.py",
    "artisan",
  ].includes(base);
}

async function loadGitignore(root: string): Promise<string[]> {
  try {
    const text = await fs.readFile(path.join(root, ".gitignore"), "utf8");
    return text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith("#"));
  } catch {
    return [];
  }
}

export { relativePosix };
