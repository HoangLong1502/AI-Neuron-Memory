#!/usr/bin/env node
import("../dist/presentation/cli/main.js").catch((err) => {
  console.error("Failed to start NeuroGraph:", err.message);
  process.exit(1);
});
