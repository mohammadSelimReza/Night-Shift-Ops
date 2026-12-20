import type { Machine, ShellStream } from "../machine/containerManager";

export class FakeMachine implements Machine {
  checks: Record<string, boolean> = {};
  setups: string[] = [];
  ensureError: Error | null = null;
  ensureCalls = 0;
  recreates = 0;
  stops = 0;
  delayMs = 0;
  shells: { data: (s: string) => void; exit: () => void }[] = [];

  private wait = () => new Promise((r) => setTimeout(r, this.delayMs));
  async ensure() { this.ensureCalls++; await this.wait(); if (this.ensureError) throw this.ensureError; }
  async recreate() { this.recreates++; await this.wait(); this.exitShells(); if (this.ensureError) throw this.ensureError; }
  async stop() { this.stops++; }
  async runCheck(_q: string, o: string) { return this.checks[o] ?? false; }
  async runSetup(q: string) { this.setups.push(q); }
  async openShell(): Promise<ShellStream> {
    const handlers = { data: (_: string) => {}, exit: () => {} };
    this.shells.push(handlers);
    return {
      write: (d) => handlers.data(`echo:${d}`),
      resize: async () => {},
      onData: (cb) => (handlers.data = cb),
      onExit: (cb) => (handlers.exit = cb),
      close: () => {},
    };
  }
  exitShells() { this.shells.forEach((s) => s.exit()); }
}
