import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { execFileSync } from "node:child_process";
import Docker from "dockerode";
import { DockerMachine, MachineError } from "./containerManager";

const NAME = "dq-test-machine";
const docker = new Docker();
const dockerUp = await docker.ping().then(() => true, () => false);
const sh = (cmd: string) => execFileSync("docker", ["exec", NAME, "bash", "-c", cmd]);
const remove = () => docker.getContainer(NAME).remove({ force: true }).catch(() => {});

describe.skipIf(!dockerUp)("DockerMachine (needs Docker + dq-sandbox:dev)", () => {
  const machine = new DockerMachine({ name: NAME, checkTimeoutMs: 3000 });
  beforeAll(async () => { await remove(); await machine.ensure(); });
  afterAll(remove);

  it("creates the container isolated: no network, 1g memory, 256 pids", async () => {
    const info = await docker.getContainer(NAME).inspect();
    expect(info.HostConfig.NetworkMode).toBe("none");
    expect(info.HostConfig.Memory).toBe(1024 ** 3);
    expect(info.HostConfig.PidsLimit).toBe(256);
    expect(info.HostConfig.Privileged).toBe(false);
    expect(info.HostConfig.MemorySwap).toBe(1024 ** 3);
    expect(info.HostConfig.CapDrop).toEqual(expect.arrayContaining(["NET_RAW", "MKNOD"]));
  });

  it("ensure is idempotent", async () => {
    const before = (await docker.getContainer(NAME).inspect()).Id;
    await machine.ensure();
    expect((await docker.getContainer(NAME).inspect()).Id).toBe(before);
  });

  it("runCheck is false on a fresh machine and true once solved", async () => {
    expect(await machine.runCheck("town-hall", "groups")).toBe(false);
    sh("groupadd devs && groupadd -g 2000 ops");
    expect(await machine.runCheck("town-hall", "groups")).toBe(true);
  });

  it("runCheck gives up on a hanging script and returns false", async () => {
    sh("mkdir -p /opt/quest/hang/checks && printf 'sleep 60\\n' > /opt/quest/hang/checks/x.sh");
    const started = Date.now();
    expect(await machine.runCheck("hang", "x")).toBe(false);
    expect(Date.now() - started).toBeLessThan(6000);
  });

  it("opens a shell as player", async () => {
    const shell = await machine.openShell(80, 24);
    let out = "";
    shell.onData((s) => (out += s));
    shell.write("whoami\r");
    await expect.poll(() => out, { timeout: 5000 }).toContain("player");
    shell.close();
  });

  it("a shell survives its container vanishing: exit fires, resize does not throw", async () => {
    const shell = await machine.openShell(80, 24);
    let exited = false;
    shell.onExit(() => (exited = true));
    await docker.getContainer(NAME).remove({ force: true });
    await expect.poll(() => exited, { timeout: 5000 }).toBe(true);
    await expect(shell.resize(100, 30)).resolves.toBeUndefined();
    await machine.ensure();
  });

  it("recreate gives a fresh machine with the world built", async () => {
    await machine.recreate();
    expect(await machine.runCheck("town-hall", "groups")).toBe(false);
    expect(() => sh("test -f /var/lib/dq/world-ready")).not.toThrow();
  });

  it("missing image fails with a build hint", async () => {
    const broken = new DockerMachine({ name: "dq-test-noimage", image: "dq-sandbox:does-not-exist" });
    await expect(broken.ensure()).rejects.toThrow(MachineError);
    await expect(broken.ensure()).rejects.toMatchObject({ hint: expect.stringContaining("npm run sandbox:build") });
  });
});
