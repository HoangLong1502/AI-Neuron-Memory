import type { LanguageParser, ParserRegistry } from "../../domain/ports/index.js";
import type { ScannedFile } from "../../domain/entities/index.js";

export class DefaultParserRegistry implements ParserRegistry {
  private parsers: LanguageParser[] = [];

  register(parser: LanguageParser): void {
    this.parsers = this.parsers.filter((p) => p.id !== parser.id);
    this.parsers.push(parser);
  }

  getForFile(file: ScannedFile): LanguageParser | undefined {
    return this.parsers.find((p) => p.canParse(file));
  }

  all(): LanguageParser[] {
    return [...this.parsers];
  }
}
