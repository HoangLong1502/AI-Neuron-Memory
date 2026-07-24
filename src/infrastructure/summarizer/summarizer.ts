import type { Summarizer } from "../../domain/ports/index.js";
import type {
  BusinessModule,
  FileAnalysis,
  FolderAnalysis,
  SemanticNode,
} from "../../domain/entities/index.js";
import { truncateSummary } from "../../shared/utils/index.js";

/**
 * Deterministic, token-efficient summarizer.
 * Designed so each node is independently understandable without duplication.
 */
export class HeuristicSummarizer implements Summarizer {
  summarizeFile(analysis: Omit<FileAnalysis, "summary">, _content: string): string {
    const roles = analysis.roles?.length
      ? analysis.roles.slice(0, 3).join("/")
      : analysis.layer;
    const exports =
      analysis.exports.length > 0
        ? ` Exports: ${analysis.exports.slice(0, 4).join(", ")}.`
        : "";
    const deps =
      analysis.dependencies.length > 0
        ? ` Depends on ${analysis.dependencies.length} local module(s).`
        : "";
    return truncateSummary(
      `${analysis.purpose}. Layer: ${analysis.layer} (${roles}). Domain: ${analysis.businessDomain}.${exports}${deps}`
    );
  }

  summarizeFolder(folder: Omit<FolderAnalysis, "summary">): string {
    return truncateSummary(
      `${folder.purpose}. ${folder.fileIds.length} files, ${folder.children.length} subfolders. Domain: ${folder.businessDomain}. Layer: ${folder.layer}.`
    );
  }

  summarizeModule(module: Omit<BusinessModule, "summary">): string {
    const parts = [
      `${module.purpose}.`,
      module.entryPoints.length ? `Entries: ${module.entryPoints.slice(0, 3).join(", ")}.` : "",
      module.relatedServices.length ? `Services: ${module.relatedServices.length}.` : "",
      module.relatedApis.length ? `APIs: ${module.relatedApis.length}.` : "",
      module.relatedDb.length ? `DB: ${module.relatedDb.length}.` : "",
      module.relatedUi.length ? `UI: ${module.relatedUi.length}.` : "",
      `Files: ${module.fileIds.length}.`,
    ];
    return truncateSummary(parts.filter(Boolean).join(" "));
  }

  summarizeNode(node: Omit<SemanticNode, "summary">): string {
    return truncateSummary(
      `${node.purpose}. ${node.responsibilities.slice(0, 3).join("; ")}. Domain: ${node.businessDomain}.`
    );
  }
}
