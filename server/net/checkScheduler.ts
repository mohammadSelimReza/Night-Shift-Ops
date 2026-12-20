/** Debounces check runs: waits for typing to settle, never runs twice at once. */
export class CheckScheduler {
  private timer: NodeJS.Timeout | null = null;
  private running = false;
  private pending = false;

  constructor(private readonly run: () => Promise<void>, private readonly debounceMs = 600) {}

  poke(): void {
    if (this.running) { this.pending = true; return; }
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => this.fire(), this.debounceMs);
  }

  private async fire(): Promise<void> {
    this.timer = null;
    this.running = true;
    try { await this.run(); } catch { /* a failed run is retried on the next poke */ }
    this.running = false;
    if (this.pending) { this.pending = false; this.poke(); }
  }
}
