const MAX_COMMANDS = 10;
const MAX_OUTPUT = 2048;

/** Remembers what the player typed and saw, so hints can react to it. */
export class TerminalHistory {
  private line = "";
  private readonly lines: string[] = [];
  private tail = "";

  input(data: string): void {
    for (const ch of data) {
      if (ch === "\r") { this.commit(); continue; }
      if (ch === "\x7f") { this.line = this.line.slice(0, -1); continue; }
      if (ch === "\x03") { this.line = ""; continue; }
      if (ch >= " ") this.line += ch;
    }
  }

  output(chunk?: string): string {
    if (chunk !== undefined) this.tail = (this.tail + chunk.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, "")).slice(-MAX_OUTPUT);
    return this.tail;
  }

  commands(): string[] {
    return [...this.lines];
  }

  private commit(): void {
    const cmd = this.line.trim();
    this.line = "";
    if (!cmd) return;
    this.lines.push(cmd);
    if (this.lines.length > MAX_COMMANDS) this.lines.shift();
  }
}
