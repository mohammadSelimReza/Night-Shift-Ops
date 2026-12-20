import Docker from "dockerode";
import type { Duplex } from "node:stream";

export interface ShellStream {
  write(data: string): void;
  resize(cols: number, rows: number): Promise<void>;
  onData(cb: (s: string) => void): void;
  onExit(cb: () => void): void;
  close(): void;
}

export interface Machine {
  ensure(): Promise<void>;
  recreate(): Promise<void>;
  stop(): Promise<void>;
  runCheck(questId: string, objectiveId: string): Promise<boolean>;
  runSetup(questId: string): Promise<void>;
  openShell(cols: number, rows: number): Promise<ShellStream>;
}

export class MachineError extends Error {
  constructor(message: string, readonly hint: string) {
    super(message);
  }
}

interface Options {
  image?: string;
  name?: string;
  checkTimeoutMs?: number;
}

const withTimeout = <T>(p: Promise<T>, ms: number) =>
  Promise.race([p, new Promise<never>((_, reject) => setTimeout(() => reject(new Error("timeout")), ms).unref())]);

const SHELL_LIVENESS_MS = 2000;
const WORLD_READY = "/var/lib/dq/world-ready";
const questScript = (questId: string, file: string) => `/opt/quest/${questId}/${file}`;

export class DockerMachine implements Machine {
  private readonly docker = new Docker();
  private readonly image: string;
  private readonly name: string;
  private readonly checkTimeoutMs: number;

  constructor({ image = "dq-sandbox:dev", name = "dq-player", checkTimeoutMs = 5000 }: Options = {}) {
    this.image = image;
    this.name = name;
    this.checkTimeoutMs = checkTimeoutMs;
  }

  async ensure(): Promise<void> {
    await withTimeout(this.docker.ping(), 5000).catch(() => {
      throw new MachineError("Docker is not reachable", "Start Docker Desktop (or dockerd) and reload.");
    });
    const container = this.docker.getContainer(this.name);
    const info = await container.inspect().catch(() => null);
    if (!info) await this.create();
    else if (!info.State.Running) await container.start();
    await this.waitForWorld();
  }

  async recreate(): Promise<void> {
    await this.docker.getContainer(this.name).remove({ force: true }).catch(() => {});
    await this.ensure();
  }

  async stop(): Promise<void> {
    await this.docker.getContainer(this.name).stop({ t: 2 }).catch(() => {});
  }

  async runCheck(questId: string, objectiveId: string): Promise<boolean> {
    const script = questScript(questId, `checks/${objectiveId}.sh`);
    const exitCode = await this.run(["bash", script], this.checkTimeoutMs);
    if (exitCode === null) await this.run(["pkill", "-f", script], this.checkTimeoutMs);
    return exitCode === 0;
  }

  async runSetup(questId: string): Promise<void> {
    const exitCode = await this.run(["bash", questScript(questId, "setup.sh")], 60_000);
    if (exitCode !== 0) throw new MachineError(`Setup for ${questId} failed`, "Use 'Restore machine' and try again.");
  }

  async openShell(cols: number, rows: number): Promise<ShellStream> {
    const exec = await this.docker.getContainer(this.name).exec({
      Cmd: ["su", "-", "player"],
      Env: ["TERM=xterm-256color"],
      Tty: true,
      AttachStdin: true,
      AttachStdout: true,
      AttachStderr: true,
    });
    const stream = (await exec.start({ hijack: true, stdin: true, Tty: true })) as Duplex;
    stream.setEncoding("utf8");
    await exec.resize({ w: cols, h: rows }).catch(() => {});
    let ended = false;
    const exitHandlers: (() => void)[] = [];
    // The attach stream does not always end when the container disappears, so also watch the exec itself.
    const liveness = setInterval(() => {
      exec.inspect().then((info) => { if (!info.Running) finish(); }, finish);
    }, SHELL_LIVENESS_MS);
    liveness.unref();
    const finish = () => {
      if (ended) return;
      ended = true;
      clearInterval(liveness);
      exitHandlers.forEach((cb) => cb());
    };
    stream.on("end", finish).on("close", finish).on("error", finish);
    return {
      write: (data) => { if (!ended) stream.write(data); },
      resize: (c, r) => exec.resize({ w: c, h: r }).then(() => {}, () => {}),
      onData: (cb) => stream.on("data", cb),
      onExit: (cb) => exitHandlers.push(cb),
      close: () => { clearInterval(liveness); stream.destroy(); },
    };
  }

  private async create(): Promise<void> {
    await this.docker.getImage(this.image).inspect().catch(() => {
      throw new MachineError(`Image ${this.image} not found`, "Run: npm run sandbox:build");
    });
    const container = await this.docker.createContainer({
      name: this.name,
      Image: this.image,
      Hostname: "linux-town",
      HostConfig: {
        NetworkMode: "none",
        Memory: 1024 ** 3,
        MemorySwap: 1024 ** 3,
        NanoCpus: 1e9,
        PidsLimit: 256,
        Privileged: false,
        CapDrop: ["NET_RAW", "MKNOD", "SETFCAP", "SYS_CHROOT", "NET_BIND_SERVICE"],
      },
    });
    await container.start();
  }

  private async waitForWorld(): Promise<void> {
    for (let i = 0; i < 60; i++) {
      if ((await this.run(["test", "-f", WORLD_READY], 5000)) === 0) return;
      await new Promise((r) => setTimeout(r, 500));
    }
    throw new MachineError("The machine did not finish starting", "Use 'Restore machine' to rebuild it.");
  }

  /** Runs a command as root; resolves to its exit code, or null if it timed out. */
  private async run(cmd: string[], timeoutMs: number): Promise<number | null> {
    const exec = await this.docker.getContainer(this.name).exec({ Cmd: cmd, AttachStdout: true, AttachStderr: true });
    const stream = await exec.start({});
    stream.on("error", () => {});
    stream.resume();
    const finished = new Promise<"done">((resolve) => stream.on("end", () => resolve("done")));
    const timedOut = new Promise<"timeout">((resolve) => setTimeout(() => resolve("timeout"), timeoutMs).unref());
    if ((await Promise.race([finished, timedOut])) === "timeout") {
      stream.destroy();
      return null;
    }
    return (await exec.inspect()).ExitCode ?? null;
  }
}
