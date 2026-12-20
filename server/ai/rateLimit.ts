/** Sliding one-minute window; protects the shared AI subscription. */
export class RateLimiter {
  private calls: number[] = [];

  constructor(private readonly maxPerMinute = 6, private readonly now: () => number = Date.now) {}

  allow(): boolean {
    const t = this.now();
    this.calls = this.calls.filter((c) => t - c < 60_000);
    if (this.calls.length >= this.maxPerMinute) return false;
    this.calls.push(t);
    return true;
  }
}
