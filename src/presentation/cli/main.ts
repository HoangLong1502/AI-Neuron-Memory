import { Command } from "commander";
import chalk from "chalk";
import ora from "ora";
import path from "node:path";
import { BuildKnowledgeGraphUseCase } from "../../application/usecases/build-graph.js";
import { MultiFormatExporter } from "../../infrastructure/export/exporter.js";
import { buildNeuronMap } from "../../infrastructure/neuron/build-neuron-map.js";
import type { ExportFormat, GraphView } from "../../shared/types/index.js";
import type { KnowledgeGraph } from "../../domain/entities/index.js";

const VERSION = "1.0.0";

async function main(): Promise<void> {
  const program = new Command();

  program
    .name("neurograph")
    .description(
      "AI Context Generator — convert any software project into a semantic knowledge graph for LLMs"
    )
    .version(VERSION)
    .argument("[path]", "Project root (default: cwd)", ".")
    .option("-o, --output <dir>", "Output directory for .ai-context")
    .option("-c, --concurrency <n>", "Parallel workers", (v) => parseInt(v, 10))
    .option("--no-cache", "Disable incremental AST/summary cache")
    .option("--no-ui", "Skip interactive neural graph TUI")
    .option("--ui-only", "Load existing graph context and open TUI only")
    .option("--classic-ui", "Use classic hierarchy TUI instead of 3D neuron map")
    .option("--tui", "Use terminal TUI instead of 3D browser map")
    .option("--no-watch", "Disable realtime filesystem watching in neuron map")
    .option("--port <n>", "3D map server port", "4848")
    .option("--plugins <dir>", "Custom plugin directory")
    .option(
      "--export <format>",
      "Export graph (markdown|json|yaml|mermaid|graphviz|svg|png)"
    )
    .option("--export-out <file>", "Export output file path")
    .option(
      "--view <view>",
      "Export/view focus (neural|module|folder|dependency|business|api|database|execution)"
    )
    .action(async (projectPath: string, opts, command) => {
      const flags = typeof command?.optsWithGlobals === "function" ? command.optsWithGlobals() : opts;
      const root = path.resolve(projectPath || ".");

      if (flags.uiOnly) {
        const graph = await loadExistingGraph(root);
        if (!graph) {
          console.error(chalk.red("No existing graph found. Run `neurograph` first."));
          process.exit(1);
        }
        await openUi(graph, flags.ui !== false, {
          root,
          neuronMap: !flags.classicUi,
          realtime: flags.watch !== false,
          tui: Boolean(flags.tui || flags.classicUi),
          port: Number(flags.port) || 4848,
        });
        return;
      }

      printBanner();

      const spinner = ora("Initializing NeuroGraph…").start();
      const usecase = new BuildKnowledgeGraphUseCase();

      try {
        const result = await usecase.execute({
          root,
          concurrency: flags.concurrency,
          skipCache: flags.cache === false,
          pluginDir: flags.plugins,
          outputDir: flags.output
            ? path.resolve(flags.output)
            : path.join(root, ".ai-context"),
          onProgress: (e) => {
            const pct =
              e.total && e.current != null
                ? ` (${e.current}/${e.total})`
                : "";
            spinner.text = `${e.message}${pct}`;
          },
        });

        const neuron = buildNeuronMap(result.graph);
        const { persistNeuronArtifacts } = await import("../tui/launch.js");
        await persistNeuronArtifacts(root, neuron);

        spinner.succeed(
          chalk.green(
            `Graph ready in ${(result.durationMs / 1000).toFixed(2)}s — ` +
              `${result.graph.stats.fileCount} files · ${neuron.stats.synapseCount} synapses · ` +
              `${result.graph.stats.tokenReductionPct}% token reduction`
          )
        );

        console.log();
        console.log(chalk.cyan("Project "), result.graph.project.name);
        console.log(
          chalk.cyan("Type    "),
          `${result.graph.project.primaryType} (${result.graph.project.types.join(", ")})`
        );
        console.log(
          chalk.cyan("Cache   "),
          `${result.cacheHits} hits / ${result.cacheMisses} misses`
        );
        console.log(
          chalk.cyan("Neurons "),
          `${neuron.stats.neuronCount} files · ${neuron.stats.synapseCount} links · ${neuron.stats.hubCount} hubs`
        );
        console.log(
          chalk.cyan("Context "),
          result.contextFiles[0] ? path.dirname(result.contextFiles[0]) : ".ai-context"
        );
        console.log(chalk.cyan("Map 3D  "), path.join(root, ".ai-context", "neuron_map_3d.html"));
        console.log();

        if (flags.export) {
          const format = flags.export as ExportFormat;
          const out =
            flags.exportOut ||
            path.join(root, `.ai-context`, `export.${format === "graphviz" ? "dot" : format}`);
          const exporter = new MultiFormatExporter();
          await exporter.export(result.graph, format, out, flags.view as GraphView | undefined);
          console.log(chalk.green(`Exported ${format} → ${out}`));
        }

        await persistGraph(root, result.graph);

        if (flags.ui !== false) {
          console.log(
            chalk.dim("Opening 3D neuron map in browser (auto-orbit · pulsing nodes · import links)…\n")
          );
          await openUi(result.graph, true, {
            root,
            neuronMap: !flags.classicUi,
            realtime: flags.watch !== false,
            tui: Boolean(flags.tui || flags.classicUi),
            port: Number(flags.port) || 4848,
          });
        }
      } catch (err) {
        spinner.fail(chalk.red((err as Error).message));
        if (process.env.DEBUG) console.error(err);
        process.exit(1);
      }
    });

  program
    .command("map")
    .description(
      "Realtime brain-neuron map: every file is a neuron, links describe file ↔ file relations"
    )
    .argument("[path]", "Project root", ".")
    .option("--no-watch", "Disable realtime rebuild on file change")
    .option("--rebuild", "Force full rescan before opening map")
    .option("--tui", "Open terminal TUI instead of 3D browser")
    .option("--classic-ui", "Open classic hierarchy TUI instead")
    .option("--port <n>", "3D map server port", "4848")
    .action(async (projectPath: string, opts, command) => {
      const flags = typeof command?.optsWithGlobals === "function" ? command.optsWithGlobals() : opts;
      const root = path.resolve(projectPath || ".");
      printBanner();

      let graph = await loadExistingGraph(root);
      if (!graph || flags.rebuild) {
        const spinner = ora("Building knowledge graph for neuron map…").start();
        try {
          const result = await new BuildKnowledgeGraphUseCase().execute({
            root,
            onProgress: (e) => {
              spinner.text = e.message;
            },
          });
          graph = result.graph;
          await persistGraph(root, graph);
          spinner.succeed("Graph ready");
        } catch (err) {
          spinner.fail((err as Error).message);
          process.exit(1);
        }
      }

      const neuron = buildNeuronMap(graph);
      const { persistNeuronArtifacts } = await import("../tui/launch.js");
      const files = await persistNeuronArtifacts(root, neuron);
      console.log(
        chalk.cyan("Neuron map"),
        `${neuron.stats.neuronCount} neurons · ${neuron.stats.synapseCount} synapses`
      );
      console.log(chalk.cyan("Written  "), files.join(", "));
      console.log();

      await openUi(graph, true, {
        root,
        neuronMap: true,
        realtime: flags.watch !== false,
        tui: Boolean(flags.tui || flags.classicUi),
        port: Number(flags.port) || 4848,
      });
    });

  program
    .command("export")
    .description("Export an existing knowledge graph")
    .argument("[path]", "Project root", ".")
    .requiredOption("-f, --format <format>", "markdown|json|yaml|mermaid|graphviz|svg|png")
    .option("-o, --out <file>", "Output file")
    .option("--view <view>", "Graph view filter")
    .action(async (projectPath: string, opts) => {
      const root = path.resolve(projectPath || ".");
      const graph = await loadExistingGraph(root);
      if (!graph) {
        console.error(chalk.red("No graph found. Run neurograph first."));
        process.exit(1);
      }
      const format = opts.format as ExportFormat;
      const out =
        opts.out ||
        path.join(root, ".ai-context", `export.${format === "graphviz" ? "dot" : format}`);
      await new MultiFormatExporter().export(graph, format, out, opts.view as GraphView | undefined);
      console.log(chalk.green(`Exported → ${out}`));
    });

  program
    .command("doctor")
    .description("Validate environment and project detectability")
    .argument("[path]", "Project root", ".")
    .action(async (projectPath: string) => {
      const { DefaultProjectDetector } = await import("../../infrastructure/scanner/detector.js");
      const root = path.resolve(projectPath || ".");
      const info = await new DefaultProjectDetector().detect(root);
      console.log(chalk.cyan("Root     "), root);
      console.log(chalk.cyan("Name     "), info.name);
      console.log(chalk.cyan("Primary  "), info.primaryType);
      console.log(chalk.cyan("Types    "), info.types.join(", "));
      console.log(chalk.cyan("Languages"), info.languages.join(", "));
      console.log(chalk.cyan("Frameworks"), info.frameworks.join(", ") || "—");
      console.log(chalk.cyan("Pkg mgr  "), info.packageManager ?? "—");
      console.log(chalk.green("OK"));
    });

  await program.parseAsync(process.argv);
}

function printBanner(): void {
  console.log(
    chalk.cyan(`
  ╔═══════════════════════════════════════╗
  ║           N E U R O G R A P H         ║
  ║     AI Context Generator  v${VERSION}      ║
  ╚═══════════════════════════════════════╝
`)
  );
}

async function openUi(
  graph: KnowledgeGraph,
  enabled: boolean,
  opts: { root: string; neuronMap: boolean; realtime: boolean; tui?: boolean; port?: number }
): Promise<void> {
  if (!enabled) return;

  // Default: 3D browser neuron map (pulsing nodes + import synapses)
  if (opts.neuronMap && !opts.tui) {
    const { launchNeuron3D } = await import("../neuron-3d-server.js");
    await launchNeuron3D({
      root: opts.root,
      graph,
      port: opts.port,
      realtime: opts.realtime,
      openBrowser: true,
    });
    return;
  }

  const { launchTui } = await import("../tui/launch.js");
  await launchTui(graph, opts);
}

async function persistGraph(root: string, graph: KnowledgeGraph): Promise<void> {
  const fs = await import("node:fs/promises");
  const dir = path.join(root, ".neurograph");
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(path.join(dir, "graph.json"), JSON.stringify(graph), "utf8");
}

async function loadExistingGraph(root: string): Promise<KnowledgeGraph | null> {
  const fs = await import("node:fs/promises");
  try {
    const raw = await fs.readFile(path.join(root, ".neurograph", "graph.json"), "utf8");
    return JSON.parse(raw) as KnowledgeGraph;
  } catch {
    return null;
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
