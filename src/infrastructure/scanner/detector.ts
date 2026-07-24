import fs from "node:fs/promises";
import path from "node:path";
import type { DetectionSignals, ProjectDetector, ProjectTypeDetector } from "../../domain/ports/index.js";
import type { ProjectInfo } from "../../domain/entities/index.js";
import type { Language, ProjectType } from "../../shared/types/index.js";

const BUILTIN_DETECTORS: ProjectTypeDetector[] = [
  {
    id: "nextjs",
    priority: 100,
    detect: (_root, s) => {
      if (s.dirs.has("app") && hasDep(s, "next")) return "nextjs";
      if (hasDep(s, "next")) return "nextjs";
      return null;
    },
  },
  {
    id: "nestjs",
    priority: 95,
    detect: (_r, s) => (hasDep(s, "@nestjs/core") ? "nestjs" : null),
  },
  {
    id: "angular",
    priority: 90,
    detect: (_r, s) =>
      s.files.has("angular.json") || hasDep(s, "@angular/core") ? "angular" : null,
  },
  {
    id: "vue",
    priority: 85,
    detect: (_r, s) => (hasDep(s, "vue") || s.files.has("vue.config.js") ? "vue" : null),
  },
  {
    id: "react",
    priority: 80,
    detect: (_r, s) => (hasDep(s, "react") ? "react" : null),
  },
  {
    id: "express",
    priority: 75,
    detect: (_r, s) => (hasDep(s, "express") ? "express" : null),
  },
  {
    id: "django",
    priority: 70,
    detect: (_r, s) =>
      s.files.has("manage.py") || includes(s.requirementsTxt, "django") ? "django" : null,
  },
  {
    id: "fastapi",
    priority: 68,
    detect: (_r, s) => (includes(s.requirementsTxt, "fastapi") ? "fastapi" : null),
  },
  {
    id: "flask",
    priority: 66,
    detect: (_r, s) => (includes(s.requirementsTxt, "flask") ? "flask" : null),
  },
  {
    id: "spring-boot",
    priority: 65,
    detect: (_r, s) =>
      includes(s.pomXml, "spring-boot") || s.files.has("build.gradle") ? "spring-boot" : null,
  },
  {
    id: "laravel",
    priority: 60,
    detect: (_r, s) =>
      hasComposer(s, "laravel/framework") || s.files.has("artisan") ? "laravel" : null,
  },
  {
    id: "go",
    priority: 55,
    detect: (_r, s) => (s.files.has("go.mod") ? "go" : null),
  },
  {
    id: "rust",
    priority: 50,
    detect: (_r, s) => (s.files.has("Cargo.toml") ? "rust" : null),
  },
  {
    id: "csharp",
    priority: 45,
    detect: (_r, s) =>
      (s.csproj && s.csproj.length > 0) || s.files.has("Program.cs") ? "csharp" : null,
  },
  {
    id: "python",
    priority: 40,
    detect: (_r, s) =>
      s.files.has("requirements.txt") ||
      s.files.has("pyproject.toml") ||
      s.files.has("setup.py")
        ? "python"
        : null,
  },
  {
    id: "node",
    priority: 30,
    detect: (_r, s) => (s.files.has("package.json") ? "node" : null),
  },
];

function hasDep(s: DetectionSignals, name: string): boolean {
  const pkg = s.packageJson;
  if (!pkg) return false;
  const deps = {
    ...(pkg.dependencies as Record<string, string> | undefined),
    ...(pkg.devDependencies as Record<string, string> | undefined),
    ...(pkg.peerDependencies as Record<string, string> | undefined),
  };
  return Boolean(deps[name]);
}

function hasComposer(s: DetectionSignals, name: string): boolean {
  const c = s.composerJson;
  if (!c) return false;
  const req = {
    ...(c.require as Record<string, string> | undefined),
    ...(c["require-dev"] as Record<string, string> | undefined),
  };
  return Boolean(req[name]);
}

function includes(text: string | undefined, needle: string): boolean {
  return Boolean(text && text.toLowerCase().includes(needle.toLowerCase()));
}

export class DefaultProjectDetector implements ProjectDetector {
  private detectors: ProjectTypeDetector[];

  constructor(extra: ProjectTypeDetector[] = []) {
    this.detectors = [...BUILTIN_DETECTORS, ...extra].sort(
      (a, b) => b.priority - a.priority
    );
  }

  addDetector(detector: ProjectTypeDetector): void {
    this.detectors.push(detector);
    this.detectors.sort((a, b) => b.priority - a.priority);
  }

  async detect(root: string): Promise<ProjectInfo> {
    const signals = await collectSignals(root);
    const types: ProjectType[] = [];
    for (const d of this.detectors) {
      const t = d.detect(root, signals);
      if (t && !types.includes(t)) types.push(t);
    }
    if (types.length === 0) types.push("unknown");

    const languages = inferLanguages(signals, types);
    const frameworks = types.filter((t) => t !== "node" && t !== "python" && t !== "unknown");
    const name =
      (signals.packageJson?.name as string) ||
      path.basename(root) ||
      "project";

    return {
      root,
      name,
      types,
      primaryType: types[0],
      languages,
      packageManager: detectPackageManager(signals),
      frameworks,
    };
  }
}

async function collectSignals(root: string): Promise<DetectionSignals> {
  const files = new Set<string>();
  const dirs = new Set<string>();
  const entries = await fs.readdir(root, { withFileTypes: true }).catch(() => []);
  for (const e of entries) {
    if (e.isDirectory()) dirs.add(e.name);
    else files.add(e.name);
  }

  const signals: DetectionSignals = { files, dirs };

  if (files.has("package.json")) {
    signals.packageJson = await readJson(path.join(root, "package.json"));
  }
  if (files.has("requirements.txt")) {
    signals.requirementsTxt = await readText(path.join(root, "requirements.txt"));
  }
  if (files.has("go.mod")) {
    signals.goMod = await readText(path.join(root, "go.mod"));
  }
  if (files.has("Cargo.toml")) {
    signals.cargoToml = await readText(path.join(root, "Cargo.toml"));
  }
  if (files.has("composer.json")) {
    signals.composerJson = await readJson(path.join(root, "composer.json"));
  }
  if (files.has("pom.xml")) {
    signals.pomXml = await readText(path.join(root, "pom.xml"));
  }

  const csproj = entries
    .filter((e) => e.isFile() && e.name.endsWith(".csproj"))
    .map((e) => e.name);
  if (csproj.length) signals.csproj = csproj;

  return signals;
}

function inferLanguages(signals: DetectionSignals, types: ProjectType[]): Language[] {
  const langs = new Set<Language>();
  if (signals.packageJson) {
    langs.add("typescript");
    langs.add("javascript");
  }
  if (
    types.includes("python") ||
    types.includes("django") ||
    types.includes("flask") ||
    types.includes("fastapi")
  ) {
    langs.add("python");
  }
  if (types.includes("go")) langs.add("go");
  if (types.includes("rust")) langs.add("rust");
  if (types.includes("spring-boot")) langs.add("java");
  if (types.includes("csharp")) langs.add("csharp");
  if (types.includes("laravel")) langs.add("php");
  if (langs.size === 0) langs.add("other");
  return [...langs];
}

function detectPackageManager(signals: DetectionSignals): string | undefined {
  if (signals.files.has("pnpm-lock.yaml")) return "pnpm";
  if (signals.files.has("yarn.lock")) return "yarn";
  if (signals.files.has("package-lock.json")) return "npm";
  if (signals.files.has("bun.lockb")) return "bun";
  if (signals.packageJson) return "npm";
  if (signals.files.has("go.mod")) return "go";
  if (signals.files.has("Cargo.toml")) return "cargo";
  if (signals.files.has("composer.json")) return "composer";
  if (signals.files.has("requirements.txt") || signals.files.has("pyproject.toml"))
    return "pip";
  return undefined;
}

async function readJson(p: string): Promise<Record<string, unknown> | undefined> {
  try {
    return JSON.parse(await fs.readFile(p, "utf8")) as Record<string, unknown>;
  } catch {
    return undefined;
  }
}

async function readText(p: string): Promise<string | undefined> {
  try {
    return await fs.readFile(p, "utf8");
  } catch {
    return undefined;
  }
}
