#!/usr/bin/env node
/**
 * Entry for `npx` / global install.
 * Auto-builds dist on first run when installing from GitHub without a prior prepare.
 */
import { existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const mainJs = path.join(root, "dist", "presentation", "cli", "main.js");

function ensureBuild() {
  if (existsSync(mainJs)) return true;
  console.error("NeuroGraph: building once (first run)…");
  const result = spawnSync("npm", ["run", "build"], {
    cwd: root,
    stdio: "inherit",
    shell: true,
    env: process.env,
  });
  if (result.status !== 0) {
    console.error(
      "NeuroGraph: build failed. From the package folder run: npm install && npm run build"
    );
    return false;
  }
  return existsSync(mainJs);
}

if (!ensureBuild()) {
  process.exit(1);
}

await import("../dist/presentation/cli/main.js");
