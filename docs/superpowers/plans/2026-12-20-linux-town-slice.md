# Linux Town — Vertical Slice Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A playable slice of DevOps Quest: walk a Torchlight-style night town, talk to the Mayor, learn users & groups through short interactive teaching, solve the quest in a real Linux terminal with objectives ticking live, and watch the Town Hall light up.

**Architecture:** Node/TypeScript server owns game state, the player's Docker container, and the terminal bridge; it runs per-objective Bash check scripts inside the container after each command and pushes results over WebSocket. The browser runs a Three.js scene (fixed angled camera) with React HUD overlays and xterm.js. Quests are YAML content files validated by a shared schema.

**Tech Stack:** Node 24, TypeScript, Express 5 + `ws`, dockerode, zod, yaml, Vite, React 18, Three.js, @xterm/xterm, Vitest, Playwright (headless Chromium already cached), Ubuntu 24.04 sandbox image.

**Spec:** `docs/superpowers/specs/2026-12-20-linux-town-design.md`

**Scope of this plan:** Milestone (1) of the spec's cut order — the vertical slice, one building (Town Hall) end to end, plus the optional AI hint. Later plans: (2) the other 6 main quests, (3) XP/ranks/chests/journal, (4) boss, (5) trials, (6) side quests/daily contracts/cosmetics, then hosting.

## Global Constraints

- Repo root: `/home/wsl/Code/Personal/devops-quest`. Selim makes the git commits; each "Commit" step = stage the files and propose the message unless Selim says "commit yourself".
- Local only: game server `127.0.0.1:7200`, Vite dev server `127.0.0.1:7201` (proxying `/ws` and `/api` to 7200). Never bind `0.0.0.0`.
- Player container: image `dq-sandbox:dev`, name `dq-player`, hostname `linux-town`, flags `--network none --memory 1g --cpus 1 --pids-limit 256`, not privileged, no host mounts. Player user `player` (password `player`, in group `sudo`).
- Pass/fail is decided only by check scripts (exit 0 = done), never by AI.
- Teach beats: each NPC beat ≤ 3 short lines; teach before any task.
- Hint ladder order: nudge → hint → worked example on a *different* case → reveal (reveal costs XP).
- Eyes: dark low-glare palette, UI text ≥ 18 px, terminal font ≥ 18 px, no flashing, no camera shake, fixed camera (no rotation controls).
- Assets: CC0 only; every pack listed in `client/public/assets/LICENSES.md` with source URL.
- Secrets: only in `.env` (git-ignored) as `AI_BASE_URL`, `AI_API_KEY`, `AI_MODEL`; `.env.example` ships `AI_BASE_URL=https://api-cli.puku.sh`, empty key, `AI_MODEL=puku-ai-2.7`. Never log the key or provider error bodies.
- Game must be fully playable with AI not configured.

## Review Focus

- Player wrecks or exits the machine (`exit`, `kill -9 -1`, deletes files) → terminal shows "machine restarting", container is recreated, world + active quest setup replayed; progress kept. (Task 3, Task 5 tests.)
- Docker daemon down or image missing → HUD shows a readable error with the fix (`npm run sandbox:build` / start Docker), never a blank screen. (Task 3, Task 5 tests.)
- A check script hangs (e.g. waits for input) → killed after 5 s and counted as not done; other objectives still report. (Task 3 test.)
- Rapid Enter presses or a pasted multi-line block → checks coalesce into one run, never overlap. (Task 5 test.)
- Browser refresh mid-quest → quest, ticked objectives and hint level restore from save; terminal reattaches to the same machine. (Task 4, Task 5 tests.)

---

### Task 1: Project skeleton, shared types and quest loader

**Files:**
- Create: `package.json`, `tsconfig.json`, `vitest.config.ts`, `.gitignore` (node_modules, dist, data/, .env), `.env.example`
- Create: `shared/quest.ts`, `shared/protocol.ts`, `server/content/loadQuests.ts`
- Test: `server/content/loadQuests.test.ts`, fixtures `server/content/__fixtures__/*.yaml`

**Interfaces:**
- Produces (`shared/quest.ts`, zod schemas + inferred types):
  - `TeachBeat = { speaker: string; text: string; visual?: 'passwd-line' | 'group-line' | 'none'; choice?: { prompt: string; options: { text: string; correct: boolean; feedback: string }[] } }`
  - `Objective = { id: string; label: string }`
  - `Quest = { id: string; region: string; title: string; giver: { id: string; name: string }; building: string; teach: TeachBeat[]; objectives: Objective[]; hints: [string, string, string, string]; rewards: { xp: number }; revealCostXp: number; clue: string }`
  - `QuestSchema` (zod)
- Produces (`shared/protocol.ts`):
  - `ObjectiveStatus = Record<string, boolean>`
  - `QuestProgress = { status: 'available' | 'teaching' | 'active' | 'done'; objectivesDone: string[]; hintLevel: number }`
  - `SaveState = { xp: number; quests: Record<string, QuestProgress> }`
  - Client→server `ClientMsg = { t: 'hello' } | { t: 'startQuest'; questId: string } | { t: 'teachDone'; questId: string } | { t: 'hint'; questId: string } | { t: 'restoreMachine' }`
  - Server→client `ServerMsg = { t: 'state'; save: SaveState; quests: Quest[] } | { t: 'objectives'; questId: string; status: ObjectiveStatus } | { t: 'questComplete'; questId: string; xpGained: number; clue: string } | { t: 'hint'; questId: string; level: number; text: string; source: 'script' | 'ai' } | { t: 'machine'; state: 'ready' | 'restarting' | 'error'; message?: string }`
  - Terminal socket (`/ws/terminal`): client sends JSON `{ t: 'in'; data: string } | { t: 'resize'; cols: number; rows: number }`; server sends raw output strings.
- Produces: `loadQuests(dir: string, sandboxQuestDir: string): Quest[]` — parses every `*.yaml` under `dir`, validates with `QuestSchema`, and throws if any objective lacks `<sandboxQuestDir>/<quest.id>/checks/<objective.id>.sh`, or if any teach beat text exceeds 3 lines.

- [ ] **Step 1: Write failing tests** — `loads a valid quest`; `rejects missing hints (must be exactly 4)`; `rejects a teach beat with 4 lines` (error mentions beat index); `rejects an objective without a check script` (error names the missing path).
- [ ] **Step 2:** `npx vitest run server/content` → FAIL (module not found).
- [ ] **Step 3:** Implement schemas and `loadQuests` (use `yaml` + zod `.parse`; `fs.existsSync` for scripts). Scripts: `"test": "vitest run"`, `"typecheck": "tsc --noEmit"`.
- [ ] **Step 4:** `npm test` and `npm run typecheck` → PASS.
- [ ] **Step 5: Commit** — `git init` (if needed), `feat: project skeleton, quest schema and loader`.

### Task 2: Sandbox image, world and the Town Hall quest scripts

Port from `/home/wsl/Code/Poridhi AWS Learning/labs/01-night-shift/` (Dockerfile, `init_world`, `write_old_authlog`, shift 01 checks), dropping ttyd and the `mission` engine.

**Files:**
- Create: `sandbox/Dockerfile`, `sandbox/entrypoint.sh`, `sandbox/world/setup-world.sh`
- Create: `sandbox/quests/town-hall/setup.sh`, `sandbox/quests/town-hall/checks/{groups,aria-bram,chen,passwords}.sh`, `sandbox/lib/checks.sh` (helpers: `in_group`, `uid_is`, `gid_is`, `home_shell_ok`, `has_password`, `gecos_starts`)
- Test: `sandbox/tests/run.sh`, `sandbox/tests/town-hall.solve.sh`

**Interfaces:**
- Produces: image `dq-sandbox:dev`; inside it `/opt/quest/<questId>/setup.sh`, `/opt/quest/<questId>/checks/<objectiveId>.sh` (root-only, mode 700 dir); `/opt/world/setup-world.sh` (idempotent; plants `svc-backup` UID 1337 with `/etc/sudoers.d/zz-svc`, SUID `/var/tmp/.cache/.sh`, `/usr/lib/.k/{kworker-upd,cityd-cache}` binaries, `/var/log/auth.log.1`, citylights app + logs); marker `/var/lib/dq/world-ready`.
- Entrypoint: start rsyslogd (imklog disabled), run world setup if marker missing, then `exec sleep infinity`.
- Objective meanings (Town Hall): `groups` = group `devs` exists and `ops` has GID 2000; `aria-bram` = aria and bram each have `/home/<u>` owned by them, shell `/bin/bash`, member of `devs`; `chen` = chen UID 1500, GECOS starts "Chen Wei", in `ops`, home + bash; `passwords` = aria, bram, chen all status `P` in `passwd -S`.

- [ ] **Step 1: Write `sandbox/tests/run.sh <quest>`** — builds image, starts a throwaway container (`--network none`), asserts **every** check exits non-zero on a fresh machine, runs `<quest>.solve.sh` inside as root, asserts **every** check exits 0, also asserts `/var/lib/dq/world-ready` exists; removes the container. Write `town-hall.solve.sh` (groupadd/useradd/chpasswd solution).
- [ ] **Step 2:** `bash sandbox/tests/run.sh town-hall` → FAIL (no image/scripts).
- [ ] **Step 3:** Implement Dockerfile (packages from Night Shift minus ttyd; user `player`/`player` in `sudo`; `COPY world quests lib` to `/opt`), entrypoint, world setup, checks.
- [ ] **Step 4:** `bash sandbox/tests/run.sh town-hall` → `PASS town-hall: 4/4 fail fresh, 4/4 pass solved`. Add npm scripts `sandbox:build` and `sandbox:test`.
- [ ] **Step 5: Commit** — `feat: sandbox image, world setup and Town Hall checks`.

### Task 3: Container manager

**Files:**
- Create: `server/machine/containerManager.ts`
- Test: `server/machine/containerManager.test.ts` (integration; skipped with a clear message when Docker is unreachable)

**Interfaces:**
- Produces:
  - `interface Machine { ensure(): Promise<void>; recreate(): Promise<void>; runCheck(questId: string, objectiveId: string): Promise<boolean>; runSetup(questId: string): Promise<void>; openShell(cols: number, rows: number): Promise<ShellStream> }`
  - `interface ShellStream { write(data: string): void; resize(cols: number, rows: number): Promise<void>; onData(cb: (s: string) => void): void; onExit(cb: () => void): void; close(): void }`
  - `class DockerMachine implements Machine` — constructor `(opts: { image: string; name: string; checkTimeoutMs: number })`, defaults `dq-sandbox:dev`, `dq-player`, `5000`.
  - `class MachineError extends Error { hint: string }` — thrown when Docker is unreachable (`hint: 'Start Docker Desktop / dockerd'`) or the image is missing (`hint: 'Run npm run sandbox:build'`).
- `openShell` = dockerode exec `['su', '-', 'player']` with `Tty: true`, `AttachStdin`.
- `runCheck` = exec `['bash', '/opt/quest/<q>/checks/<o>.sh']`, exit code 0 → true; on timeout kill via a second exec `pkill -f <script path>` and return false.

- [ ] **Step 1: Failing tests** — `ensure creates container with network none, memory 1g, pids 256` (inspect `HostConfig`); `ensure is idempotent`; `runCheck returns false on fresh machine for town-hall/groups`; `runCheck returns true after running groupadd commands`; `runCheck times out a hanging script in ≤ 6 s and returns false` (write a temp check that `sleep 60`s); `missing image throws MachineError with sandbox:build hint`; `recreate yields a fresh machine with world-ready marker`.
- [ ] **Step 2:** run → FAIL.
- [ ] **Step 3:** Implement with dockerode.
- [ ] **Step 4:** `npx vitest run server/machine` → PASS.
- [ ] **Step 5: Commit** — `feat: docker machine manager with check timeouts`.

### Task 4: Game session state and save store

**Files:**
- Create: `server/game/session.ts`, `server/game/saveStore.ts`
- Test: `server/game/session.test.ts`, `server/game/saveStore.test.ts`

**Interfaces:**
- Consumes: `Quest`, `SaveState`, `QuestProgress`, `ObjectiveStatus` (Task 1).
- Produces:
  - `class SaveStore { constructor(path: string); load(): SaveState; save(s: SaveState): void }` — default path `data/save.json`; missing file → `{ xp: 0, quests: {} }`; writes atomically (temp file + rename).
  - `class Session` — `constructor(quests: Quest[], save: SaveState)`; methods `startQuest(id): QuestProgress` (available → teaching), `teachDone(id)` (teaching → active), `applyObjectives(id, status: ObjectiveStatus): { newlyDone: string[]; completed: boolean; xpGained: number }` (objectives only ever move to done; completing all → status `done`, adds `rewards.xp`, exactly once), `nextHint(id): { level: number; text: string; xpCost: number }` (level 1..4, then stays 4; level 4 subtracts `revealCostXp`, XP never below 0), `activeQuestId(): string | null`, `snapshot(): SaveState`.
  - First quest in content order starts `available`; others `locked` are simply absent from `save.quests` until unlocked (slice has one quest).

- [ ] **Step 1: Failing tests** — state transitions; `applyObjectives` is monotonic (a later false does not un-tick); completion awards XP once even if called twice; hint ladder 1→2→3→4→4 with reveal cost applied once; XP floor 0; SaveStore round-trip and atomic write (no partial file after simulated crash = temp file left, original intact); refresh scenario: new `Session` from saved state reports same active quest, ticked objectives and hint level.
- [ ] **Step 2:** run → FAIL.
- [ ] **Step 3:** Implement (pure TS, no I/O in Session).
- [ ] **Step 4:** `npx vitest run server/game` → PASS.
- [ ] **Step 5: Commit** — `feat: game session state machine and save store`.

### Task 5: HTTP and WebSocket server

**Files:**
- Create: `server/index.ts`, `server/net/gameSocket.ts`, `server/net/terminalSocket.ts`, `server/net/checkScheduler.ts`
- Test: `server/net/checkScheduler.test.ts`, `server/net/gameSocket.test.ts` (uses a `FakeMachine implements Machine`)

**Interfaces:**
- Consumes: `Machine`, `MachineError` (Task 3); `Session`, `SaveStore` (Task 4); `loadQuests` (Task 1); protocol types (Task 1).
- Produces:
  - `startServer(opts: { port: number; host: string; machine: Machine; contentDir: string; sandboxQuestDir: string; savePath: string; staticDir?: string }): Promise<{ close(): Promise<void> }>` — Express serves `staticDir` and `GET /api/health`; `ws` handles `/ws/game` and `/ws/terminal`. `server/index.ts` calls it with `127.0.0.1:7200`.
  - `class CheckScheduler { constructor(run: () => Promise<void>, debounceMs = 600); poke(): void }` — after the last `poke` waits `debounceMs` then runs; never runs two at once; a poke during a run schedules exactly one follow-up run.
- Behaviour: terminal input containing `\r` pokes the scheduler when a quest is `active`; a run executes all not-yet-done objective checks for the active quest, applies them to the Session, saves, and broadcasts `objectives` (+ `questComplete` once). `startQuest` runs the quest's `setup.sh` once. Shell exit or container death → send `machine: restarting`, `recreate()`, replay world (automatic) and active quest setup, reopen shell, send `machine: ready`. `MachineError` → `machine: error` with `message = hint`. `hint` messages use Session.nextHint (AI added in Task 9).

- [ ] **Step 1: Failing tests** — scheduler: 5 pokes in 100 ms → 1 run; poke during a slow run → exactly 1 follow-up; game socket: `hello` returns `state` with save + quests; `startQuest` triggers `runSetup` once; with FakeMachine reporting all checks true, a terminal `\r` leads to `objectives` then a single `questComplete` with `xpGained` = quest reward; FakeMachine throwing `MachineError` on ensure → client receives `machine: error` with the hint text; reconnect after close gets the same saved progress.
- [ ] **Step 2:** run → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** `npm test` → PASS; then manual: `npx tsx server/index.ts`, `curl -s 127.0.0.1:7200/api/health` → `{"ok":true}`.
- [ ] **Step 5: Commit** — `feat: game and terminal websockets with debounced checks`.

### Task 6: Town Hall content

**Files:**
- Create: `content/linux-town/town-hall.yaml`
- Test: `server/content/realContent.test.ts`

**Interfaces:**
- Consumes: `QuestSchema`, `loadQuests` (Task 1); check scripts (Task 2).
- Content requirements: id `town-hall`, region `linux-town`, giver `{ id: mayor, name: "Mayor Odessa" }`, building `town-hall`. Teach: 4–6 beats covering (a) what a user account is, (b) the 7 fields of `/etc/passwd` with `visual: passwd-line`, (c) why the hash lives in `/etc/shadow`, (d) primary vs supplementary groups with `visual: group-line`, (e) useradd needs `-m`/`-s`/`-G`/`-u`/`-c`; at least 2 beats carry a `choice` with feedback on wrong options. Objectives exactly `groups`, `aria-bram`, `chen`, `passwords` with player-facing labels matching Task 2 meanings. Hints: nudge/hint/worked example on a *different* user (e.g. `dana` in `support`)/reveal. `rewards.xp: 100`, `revealCostXp: 20`. Clue: points at the unapproved account in `/etc/passwd` without naming it.

- [ ] **Step 1: Failing test** — `real content loads`; `town-hall has 4 objectives in order`; `worked-example hint does not contain "aria", "bram" or "chen"`; `reveal hint mentions useradd`.
- [ ] **Step 2:** run → FAIL.
- [ ] **Step 3:** Write the YAML.
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5: Commit** — `content: Town Hall quest`.

### Task 7: Client HUD (React) and terminal panel

**Files:**
- Create: `client/index.html`, `client/vite.config.ts` (port 7201, proxy `/ws` + `/api` to 7200), `client/src/main.tsx`, `client/src/net/gameClient.ts`, `client/src/hud/{Hud.tsx,DialogueBox.tsx,QuestTracker.tsx,TerminalPanel.tsx,Toasts.tsx,MachineBanner.tsx,hud.css}`, `client/src/hud/dialogueReducer.ts`, `client/src/hud/visuals/{PasswdLine.tsx,GroupLine.tsx}`
- Test: `client/src/hud/dialogueReducer.test.ts`

**Interfaces:**
- Consumes: protocol + `Quest`/`TeachBeat` types (Task 1); server sockets (Task 5).
- Produces:
  - `createGameClient(url: string): { send(m: ClientMsg): void; subscribe(cb: (m: ServerMsg) => void): () => void }` (auto-reconnect with backoff ≤ 5 s).
  - `dialogueReducer(state: DialogueState, action: DialogueAction): DialogueState` where `DialogueState = { questId: string; beat: number; picked?: number; done: boolean }`, actions `{ type: 'next' } | { type: 'pick'; index: number } | { type: 'retry' }`. `next` is blocked on a beat with a `choice` until a correct option is picked; a wrong pick shows its feedback and requires `retry`; after the last beat `done = true` (Hud then sends `teachDone`).
  - `GameStoreApi = { getState(): GameView; subscribe(cb: (s: GameView) => void): () => void; talkTo(npcId: string): void; requestHint(): void }` with `GameView = { save: SaveState; quests: Quest[]; objectives: Record<string, ObjectiveStatus>; machine: 'ready' | 'restarting' | 'error'; lastHint?: { level: number; text: string; source: 'script' | 'ai' }; lastEvent?: ServerMsg }`, created by `createGameStore(client)`; React reads it through `useGameStore()` — the 3D world (Task 8) uses the plain `GameStoreApi`.
- Layout per spec §5.4: tracker top-right, dialogue/terminal bottom; `T` toggles terminal, `Esc` closes. xterm.js font size 18, theme background `#0b0f17`, foreground `#d7dce5`, cursor `#f2c14e`. Objective tick → toast "+✔ <label>" and a short soft sound (Kenney UI audio, CC0). `PasswdLine` renders `aria:x:1001:1001:Aria,,,:/home/aria:/bin/bash` split into 7 hoverable fields with labels.

- [ ] **Step 1: Failing reducer tests** — linear advance; blocked on choice; wrong pick → feedback, `next` still blocked, `retry` clears; correct pick unblocks; `done` after last beat.
- [ ] **Step 2:** run → FAIL.
- [ ] **Step 3:** Implement HUD components and client.
- [ ] **Step 4:** `npm test` → PASS; `npm run dev` (server + vite) and open `http://127.0.0.1:7201` → tracker, a debug "talk to mayor" button, dialogue, terminal prompt `player@linux-town:~$` all visible.
- [ ] **Step 5: Commit** — `feat: HUD, dialogue, quest tracker and terminal panel`.

### Task 8: 3D town (Three.js)

**Files:**
- Create: `client/src/world/{World.ts,camera.ts,player.ts,npc.ts,buildings.ts,input.ts,pip.ts,assets.ts}`, `client/public/assets/LICENSES.md`
- Modify: `client/src/main.tsx` (mount World behind Hud; remove the Task 7 debug button)
- Test: `client/src/world/input.test.ts`, `e2e/slice.spec.ts` (Playwright)

**Interfaces:**
- Consumes: `useGameStore` / `talkTo(npcId)` (Task 7).
- Produces: `createWorld(canvas: HTMLCanvasElement, store: GameStoreApi): { dispose(): void }`; `pickGroundPoint(ndc: {x:number;y:number}, camera, ground): THREE.Vector3 | null` (pure enough to unit-test with a fixed camera); building API `setLit(buildingId: string, lit: boolean)`.
- Camera: `PerspectiveCamera` fov 35, offset `(0, 14, 14)` from the player, looking at the player, smooth follow (lerp 0.1), no rotation/zoom controls.
- Movement: click-to-move on the ground plane + WASD; speed 5 units/s; simple AABB blocking around buildings.
- Town: night ground, a few streets and lanterns (warm `PointLight`s, max 8), Town Hall plus 6 other building shells (dark, locked look) so the town feels whole; Mayor NPC beside Town Hall with a floating quest marker while her quest is `available`/`active`.
- Interaction: within 2.5 units of an NPC show "E — Talk"; `E` calls `talkTo('mayor')`.
- World reaction: on `questComplete` for `town-hall` → `setLit('town-hall', true)` (warm emissive windows + a gold light fading in over 1.5 s, no flashing), Mayor marker removed, clue shown in a toast.
- Pip: small glowing sphere with a soft light following the player; clicking Pip or pressing `H` requests a hint.
- Assets: KayKit by Kay Lousberg (CC0) — "Adventurers" characters (animations Idle/Walking) and a medieval/town building pack, from kaylousberg.itch.io or KayKit's official GitHub; Quaternius as fallback. If a download needs a browser login, ask Selim to download into `client/public/assets/`; until then use simple primitive placeholders so no task is blocked. Record every pack in `LICENSES.md`.

- [ ] **Step 1: Failing tests** — `pickGroundPoint` returns the expected point for screen centre with the fixed camera; Playwright `slice.spec.ts`: load `http://127.0.0.1:7200`, canvas renders (non-blank pixel sample), HUD tracker present, `/ws/game` connected (state received), terminal shows `player@linux-town` after pressing `T`.
- [ ] **Step 2:** run → FAIL.
- [ ] **Step 3:** Implement the world.
- [ ] **Step 4:** `npm test` and `npx playwright test` → PASS; save a screenshot to `e2e/screenshots/town.png` and look at it (dark, readable, lanterns, Town Hall).
- [ ] **Step 5: Commit** — `feat: Torchlight-style town with Mayor and Town Hall light-up`.

### Task 9: Optional AI hints via Puku (Pip)

**Files:**
- Create: `server/ai/provider.ts`, `server/ai/hintPrompt.ts`, `server/ai/rateLimit.ts`
- Modify: `server/net/gameSocket.ts` (hint handler), `server/net/terminalSocket.ts` (keep last 10 commands + last 2 KB of output per session)
- Test: `server/ai/provider.test.ts`, `server/ai/hintPrompt.test.ts`, `server/ai/rateLimit.test.ts`

**Interfaces:**
- Consumes: `Session.nextHint` (Task 4); game socket (Task 5).
- Produces:
  - `isAiConfigured(): boolean`; `chat(messages: { role: 'system' | 'user' | 'assistant'; content: string }[], maxTokens?: number): Promise<string>` — port of EduFlow's `SMS-BACKEND/src/services/aiClient.ts`: `POST {AI_BASE_URL}/v1/messages`, headers `x-api-key`, `anthropic-version: 2023-06-01`; system prompt folded into the first user message inside `<system_instructions>`; 30 s timeout; friendly errors for 401/403/404/429; never pass provider error bodies on.
  - `buildHintMessages(input: { quest: Quest; level: 1 | 2 | 3; openObjectives: Objective[]; recentCommands: string[]; recentOutput: string }): ChatMessage[]` — instructs: stay at the given ladder level, ≤ 3 sentences, never output a complete command that solves an open objective at levels 1–2, level 3 uses a different user/group than the quest's.
  - `RateLimiter(maxPerMinute = 6).allow(): boolean`.
- Behaviour: on `hint`, level from `Session.nextHint`; level 4 always the scripted reveal; levels 1–3 use AI when configured and allowed, else the scripted hint; reply `source` says which. AI failure → scripted hint silently.

- [ ] **Step 1: Failing tests** — provider (mocked `fetch`): correct URL/headers/body, system folded, text blocks joined, 429 → friendly error, error body not included; not configured → `isAiConfigured() === false` and hint falls back with `source: 'script'`; prompt includes open objective labels and recent commands, excludes the API key; limiter allows 6 then blocks within the minute.
- [ ] **Step 2:** run → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** `npm test` → PASS. Manual (only if Selim has filled `.env`): ask Pip for a hint mid-quest → `source: 'ai'`, hint is specific to the last command, no full solution.
- [ ] **Step 5: Commit** — `feat: optional Puku-powered Pip hints with scripted fallback`.

### Task 10: One-command play and slice playtest

**Files:**
- Create: `README.md`, `scripts/play.sh`
- Modify: `package.json` (`play`, `dev`, `build` scripts)
- Test: `e2e/fullQuest.spec.ts`

**Interfaces:**
- Consumes: everything above.
- Produces: `npm run play` → builds the sandbox image if missing, builds the client, starts the server on `127.0.0.1:7200` serving `client/dist`, opens `http://localhost:7200` via `explorer.exe` (WSL) and prints the URL.

- [ ] **Step 1: Failing e2e** — `fullQuest.spec.ts`: talk to Mayor (press `E` near her via a test-only `?spawn=mayor` query param), click through teaching answering correctly, open terminal, type the Town Hall solution commands, expect 4 ticks, `questComplete` toast, and Town Hall lit (`window.__dq.isLit('town-hall') === true`, test hook only when `?test=1`).
- [ ] **Step 2:** run → FAIL.
- [ ] **Step 3:** Implement scripts, test hooks, README (what it is, `npm run play`, `.env` for AI, how to reset: delete `data/save.json` and `docker rm -f dq-player`).
- [ ] **Step 4:** `npm test`, `bash sandbox/tests/run.sh town-hall`, `npx playwright test` → all PASS.
- [ ] **Step 5:** Selim plays the slice and gives feedback; record it in `/home/wsl/Code/Poridhi AWS Learning/memory.md`.
- [ ] **Step 6: Commit** — `chore: one-command play and slice e2e`.
