import { createHash } from "node:crypto";
import path from "node:path";

export function hashContent(content: string | Buffer): string {
  return createHash("sha256").update(content).digest("hex").slice(0, 16);
}

export function toPosix(p: string): string {
  return p.split(path.sep).join("/");
}

export function relativePosix(from: string, to: string): string {
  return toPosix(path.relative(from, to));
}

export function nodeId(kind: string, ...parts: string[]): string {
  const slug = parts
    .map((p) => toPosix(p).replace(/[^a-zA-Z0-9/_.-]/g, "_"))
    .join(":");
  return `${kind}:${slug}`;
}

export function estimateTokens(text: string): number {
  if (!text) return 0;
  // ~4 chars per token heuristic for English/code mix
  return Math.max(1, Math.ceil(text.length / 4));
}

export function truncateSummary(text: string, maxTokens = 100): string {
  const maxChars = maxTokens * 4;
  const cleaned = text.replace(/\s+/g, " ").trim();
  if (cleaned.length <= maxChars) return cleaned;
  return cleaned.slice(0, maxChars - 3).trimEnd() + "...";
}

export function capitalize(s: string): string {
  if (!s) return s;
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function humanizeName(name: string): string {
  return name
    .replace(/\.[^.]+$/, "")
    .replace(/[-_]/g, " ")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/\s+/g, " ")
    .trim();
}

export function domainFromPath(relativePath: string): string {
  const parts = toPosix(relativePath)
    .split("/")
    .filter((p) => p && p !== "." && p !== "src" && p !== "lib" && p !== "app");
  if (parts.length === 0) return "core";
  const candidate = parts[0] === "components" || parts[0] === "pages" || parts[0] === "services"
    ? parts[1] ?? parts[0]
    : parts[0];
  return humanizeName(candidate).toLowerCase() || "core";
}

export function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}
