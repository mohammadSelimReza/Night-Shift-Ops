# DevOps Quest — Region 1 "Linux Town" — Design

Date: 2026-12-20 · Owner: Selim Reza · Status: draft for approval
Working title "DevOps Quest" (rename any time).

## 1. Intent — why this exists

Selim is catching up on Poridhi's *Mastering AWS & DevOps Season 4* (~100 h of videos/labs left, 8 h/day budget). Watching recorded classes is boring and he finds self-study without deadlines hard to sustain. Existing gamified sites (researched 2026-12-20: Opsville, KodeKloud Engineer, SadServers, DevOpsLesson, Strigus, AWS Cloud Quest, Bandit, Learn Git Branching) either have a game world but **fake simulated terminals**, or **real terminals but no teaching and no world**. None combine an explorable world, NPCs who teach, and a real Linux machine.

DevOps Quest is a **Torchlight-style RPG** (stylized low-poly 3D, fixed angled camera) where NPCs **teach a concept first**, then give a quest the player solves in a **real Linux terminal**, with objectives ticking off live, and the world visibly changing as a result. It must be built to **maximise engagement** — "addictive" in the way good games are — so the player keeps coming back.

Now: for Selim alone. Later (not now): possibly ~1,000 learners. Region 1 must not block that future.

Success for Region 1: Selim plays Linux Town start to finish, enjoys it enough to want Region 2, and can pass Poridhi's "Linux User & Access Management" interview test without watching the Module 1 videos.

## 2. Goals, non-goals, anti-goals

**Goals (Region 1)**
- Cover every Poridhi Linux Fundamentals (M1) topic: users & groups (`/etc/passwd`, `/etc/shadow`, `/etc/group`, useradd/adduser), `/etc/skel`, usermod (incl. the `-G` vs `-aG` trap, rename, lock/expire/nologin, chage), sudo (visudo, `/etc/sudoers.d`, least privilege, NOPASSWD), file permissions (octal/symbolic, chown/chgrp, umask, SUID/SGID/sticky, SUID hunting), performance analysis (top, ps, free, vmstat, iostat, uptime/load average, df/du, kill signals), logging & monitoring (auth.log, syslog, logger, logrotate, journalctl concepts).
- The **teach → check-understanding → do → world reacts** loop for every main quest.
- Engagement systems (section 6) built in from the start, not bolted on.
- Runs locally with one command; later hostable on Selim's VPS privately.

**Non-goals (now)**
- Other regions (they appear on the world map as locked/fogged teasers only).
- Accounts, multi-user hosting, leaderboards, payments, mobile, multiplayer.
- Voice acting, music composition (free SFX/music packs only).

**Anti-goals (failure even if it "works")**
- Looks like a generic AI/template product (Selim rejected that for his portfolio).
- Walls of text; any NPC beat longer than ~3 short lines before the player acts.
- Giving a task before teaching the idea (the mistake of the earlier "Night Shift" lab).
- Hints that are just the full answer.
- Punishing mechanics (lost streaks, decaying progress) — these make people quit.
- A simulated terminal that only accepts expected commands.
- Long walks / padding between learning moments; free-rotating camera.

## 3. Constraints

- Free or self-hosted tools and CC0/free-licensed assets only (Selim's rule). Record each asset pack's licence in `assets/LICENSES.md`.
- Plays in Chrome on Windows; dev machine is WSL2 with Docker 29.
- Eyes: hyperopia, amblyopia, glare sensitivity → dark, low-glare palette, high contrast, UI text ≥ 18 px, terminal font ≥ 18 px, no flashing effects, camera never shakes hard.
- Fixed camera (no player-controlled rotation); terminal panel must stay readable over the scene.
- Budget: first playable Region 1 in ~1–1.5 weeks of build time.
- Selim wants to understand the code: keep it readable, briefly explain key decisions as they're made.
- Server rules (when hosted): see section 9.

## 4. Approaches considered

| Approach | Trade-off | Decision |
|---|---|---|
| A. Flat 2D pixel world (Phaser) | Cheapest (3–5 days), charming, but feels "childish" vs. the games he named | Rejected |
| A′. 2D isometric | Depth at near-2D cost | Rejected in favour of below |
| **Torchlight-style 3D, fixed angled camera** | Closest to Far Cry/RDR2/Witcher feel at affordable cost; stylized low-poly avoids "cheap realism"; ~1–1.5 weeks | **Chosen by Selim** |
| C. Free-camera 3D (AWS Cloud Quest style) | 2–3 weeks, walking is padding, camera hurts terminal readability | Rejected |

Terminal: real per-player Docker container (like SadServers/KodeKloud) over a simulated JS shell (DevOpsLesson/Opsville) — real Linux is the whole point; the Night Shift container already exists and proved the check-script pattern.

## 5. The experience (what the player sees and does)

### 5.1 World: Linux Town
A small, dense night town (Torchlight vibe: lanterns, warm light pools on dark streets). Everything reachable within a few seconds of walking; fast-travel signposts unlock after the first quest. Buildings = topics, each with a teacher NPC:

| Place | NPC (teacher) | Topic |
|---|---|---|
| Town Hall | the Mayor | users, groups, passwd/shadow/group |
| Welcome Inn | the Innkeeper | `/etc/skel` |
| Records Office | the Clerk | usermod, rename, lock/expire, offboarding |
| Keymaker's Guild | the Keymaker | sudo, sudoers, least privilege |
| The Vault / Archives | the Archivist | permissions, umask, SUID/SGID/sticky |
| Power Station | the Engineer | performance: CPU, memory, disk, load, kill |
| Watchtower | the Watch Captain | logs: auth.log, syslog, logger, logrotate, journalctl |

Main story (carried over from Night Shift): something broke into town last night. Clues surface quest by quest (the unapproved `svc-backup` account → a hidden sudo rule → a planted SUID shell → a CPU miner → the attacker's IP in rotated auth logs). Final: **The Night Raid** — the boss.

Companion: **Pip**, a small lantern spirit that follows the player, comments, and gives hints (section 6.3).

The world map shows Region 1 lit and the other Poridhi regions (Pipeline Docks, Bash Workshop, Network Valley, Container Port, Cloud Heights, Terraform Forge, Kube Citadel) fogged and locked — a visible promise of what's next.

### 5.2 The core loop (every main quest)
1. **Hook** — walk to a glowing quest marker; NPC opens with a problem in 1–2 lines ("Chen can't restart the lights at night.").
2. **Teach** — 2–4 short dialogue beats, each with an **interactive visual** instead of prose (e.g. a `/etc/passwd` line split into fields you hover/click; a sudoers rule assembled from parts; a permission lock with 3×3 switches showing octal live).
3. **Check understanding** — 1–2 quick choices in dialogue. Wrong answer → NPC explains why, player retries. No penalty.
4. **Do** — terminal panel slides up; quest tracker shows objectives. Objectives tick ✔ **live after each command** the player runs, with sound + effect.
5. **World reacts** — on completion: the building lights up, NPC thanks/remembers the player, reward chest, clue revealed (cliffhanger), journal cards unlocked.
6. **Trial** — optional "trial" with the NPC that rehearses Poridhi's interview test, which is **hands-on tasks in a practice terminal** (confirmed by Selim 2026-12-20). A trial = 3–5 short, unguided terminal tasks on a fresh scenario (no teaching, Pip silent unless asked), each checked live, framed as a turn-based fight (each solved task = a hit on the NPC). A few quick recall questions may open the fight, but terminal tasks are the core. Clearing all trials = interview-test readiness.

### 5.3 Quest list (Region 1)
- **7 main quests** (one per place, in the order above; content seeded from Night Shift's 7 shifts, now with teaching).
- **~6 side quests** — short optional drills that reinforce (e.g. a permission-lock chest puzzle; "find the lost file" with `find`; a `chage` age-the-password puzzle; reading a `top` snapshot). Some side quests are terminal, some are in-world puzzles.
- **Boss: The Night Raid** — timed multi-step incident on the real machine combining all topics, with no hints except Pip's last-resort ladder. Clearing it = "ready for the Poridhi test" badge.
- journalctl: taught via the Watch Captain + trial tasks; hands-on is a side quest on a systemd-enabled machine **if** the builder can run one safely in Docker; otherwise a guided "practice on your own WSL" card (see section 10).

### 5.4 Screen layout (sketch)
```
┌───────────────────────────────────────────────────────────────┐
│ [XP ████████░░ Rank: Apprentice]      [Daily 2/3] [Map][Journal]│
│                                                 ┌────────────┐│
│        3D town (fixed angled camera)            │ QUEST      ││
│        player · NPCs · glowing markers          │ Keymaker   ││
│                                                 │ ✔ test rule││
│                                                 │ ○ install  ││
│                                                 │ ○ least pr.││
│                                                 └────────────┘│
│ ┌───────────────────── dialogue / terminal ──────────────────┐│
│ │ (dialogue box with NPC portrait, OR the terminal panel)     ││
│ └─────────────────────────────────────────────────────────────┘│
└───────────────────────────────────────────────────────────────┘
```
Controls: click-to-move (Torchlight) + WASD; E talk; T terminal; J journal; M map; Esc close.

## 6. Engagement design (deliberate, built in)

### 6.1 Hooks used
- **Open loops**: always one quest half-done and one unexplained clue; each session ends on a clue.
- **Instant feedback**: every objective tick = sound + particle + XP pop, within ~1 s of the command.
- **Variable rewards**: chests with random drops — cosmetic gear (lantern colours, hats/cloaks from the asset pack), rare journal cards, XP bonuses.
- **Collection**: journal of command cards (common/rare/legendary), NPCs met, badges.
- **Near-complete bars**: XP to next rank, town-lit meter, region % — always something almost done.
- **Rank-ups**: Apprentice → Operator → Sysadmin → … with a short ceremony.
- **Daily contracts**: up to 3 suggested quests/day sized to time available; completing gives a bonus chest.
- **Return bonus instead of streaks**: coming back after a break gives "rested XP" (WoW-style). Nothing is ever lost.
- **Boss + trials**: challenge peaks and interview rehearsal.

### 6.2 Difficulty fading
Early quests: tracker shows exact objectives and Pip comments a lot. Mid: objectives stated as outcomes only. Boss: outcome + timer, Pip silent unless asked.

### 6.3 Hint ladder (Pip)
1. Nudge (what to look at) → 2. Hint (which tool/flag family) → 3. Worked example on a *different* case (e.g. shows `usermod -aG` on another user) → 4. Reveal (costs XP, logged in journal as "learned the hard way"). Never jump straight to 4.

### 6.4 Journal
Every concept/command learned becomes a card: what it does, syntax, a gotcha, the trial tasks. Exportable to Markdown for revision before Poridhi tests.

## 7. Architecture (decided)

```
Chrome ── HTTP/WS ──► Game server (Node.js + TypeScript)
                        ├─ serves the built game (Vite)
                        ├─ /ws/terminal: bridges xterm.js ⇄ `docker exec -it` into the player's container
                        ├─ check runner: after each Enter (debounced), runs the active quest's
                        │   objective check scripts inside the container → pushes ✔/○ over WS
                        ├─ quest runner: runs a quest's setup script when it starts
                        └─ save store: JSON file per player (SQLite later)
                      Player container (Ubuntu 24.04, from Night Shift image, reworked)
                        └─ /opt/quest/<quest-id>/{setup.sh, checks/*.sh}  (root-only, not visible to player)
```
- **Front end**: Vite + TypeScript + **Three.js** (3D world) + **React** for HUD overlays (dialogue, tracker, journal, map, trial) + **xterm.js** (terminal).
- **Content is data, not code**: each quest is a YAML/JSON file: id, region, giver NPC, teach beats (text + which interactive visual + check-understanding choices), objectives (label + check script), hint ladder, rewards, journal cards, clue, world-change effect. Adding a region = adding content + scenery, not rewriting the engine. This is what keeps the 1,000-user future open.
- **Checks**: plain Bash scripts, exit 0 = done (the SadServers/Night Shift pattern). Each objective is its own script so the tracker can tick objectives individually.
- **Player container hardening** (even locally): `--network none` (quests don't need internet), `--memory 1g --cpus 1 --pids-limit 256`, no privileged mode, no host mounts. One container per player.
- **One command to run** locally (`make play` or `docker compose up`), opens `http://localhost:<port>`.

## 8. Art & audio
- Stylized low-poly CC0 packs in the Torchlight spirit — candidates: **KayKit** (Kay Lousberg: adventurer characters with animations, dungeon/medieval/city pieces) and **Quaternius**; **Kenney** for UI and SFX. Builder picks exact packs, keeps one consistent style, records licences.
- Night palette: deep blue-black ground, warm lantern pools, lit buildings turn warm gold when a quest is done. Bloom kept subtle (glare).
- Short SFX for: objective tick, chest open, rank-up, dialogue blip, trial hit. Gentle ambient loop; mute toggle.

## 8a. Optional AI layer (added 2026-12-20)
Selim's **Puku** key already works in production for EduFlow (`School_Management_System/.../SMS-BACKEND/src/services/aiClient.ts`): Anthropic-style `POST {AI_BASE_URL}/v1/messages`, headers `x-api-key` + `anthropic-version: 2023-06-01`, base URL `https://api-cli.puku.sh`, model `puku-ai-2.7`; the provider ignores system prompts, so they are folded into the first user message. DevOps Quest reuses that client pattern. All Puku keys share one subscription bucket with EduFlow and Oppora, so calls must stay small and rate-limited.
- **Never required**: the game is fully playable with AI off; pass/fail is always decided by check scripts, never by AI.
- **Uses**: (1) Pip context hints — reads the last ~10 commands, recent stderr and the still-open objectives, and gives a hint at the current ladder level (never the full answer before level 4); (2) "Ask me" — free questions to the current NPC about their topic; (3) "Explain this error" on terminal errors.
- **One provider adapter** (`ai/provider.ts`), configured by `AI_BASE_URL`, `AI_API_KEY`, `AI_MODEL` (same names as EduFlow); any Anthropic-style `/v1/messages` provider works. Server-side only; the key never reaches the browser.
- **No LangChain** — one prompt per request does not need a framework; revisit only if retrieval/agents are needed later.
- **Secrets**: key lives in `.env` (git-ignored), filled in by Selim; never written into code, docs or logs. Rate-limit AI calls per minute to protect the subscription bucket.

## 9. Hosting (later, private)
- Develop and play **locally first**.
- Then optionally host on Selim's VPS (reza@187.52.127.74, Ubuntu 24.04, 31 GiB RAM, ~23 GiB available on 2026-12-20) **privately** behind a login (nginx basic auth or similar) on a subdomain like `quest.selimreza.cloud`.
- Server rules: never use the reserved ports (4100, 4650, 4860, 3000, 3100, 5434, 5672, 6379, 8002–8011, 8088, 8090, 8120, 8121, 8140, 9090, 9093, 15672) or Portfolio-Presentation's 7100–7199; propose **127.0.0.1:7200–7209**, verify with `ss -ltn` first; prefix containers/networks/volumes `dq-`; never touch existing stacks or the company runner; Selim runs all sudo/nginx commands; no reboot without him (server shows "restart required").
- Risk to note: the game server needs the Docker socket (root-equivalent on host). Acceptable for a private personal deployment; a public multi-user version would need a sandbox runtime (e.g. gVisor/Firecracker) — out of scope now.

## 10a. Decisions settled after the builder check (Claude's calls — Selim can override)
- **Scope priority / cut order.** Never cut: the teach → check → do → world-reacts loop, real terminal with live objective ticks, all 7 main quests, the mystery clues, the town lighting up, Pip's hint ladder, saving. Build in this order: (1) vertical slice — one building, one NPC, teaching beats, terminal, live ticks, world reaction; (2) all 7 main quests; (3) XP/ranks, chests, journal; (4) boss; (5) trials; (6) side quests, daily contracts, rested XP, cosmetics variety. If time runs out, cut from the end of that list first.
- **Play length target:** Region 1 ≈ 8–10 hours (replaces ~10 h of M1 videos + labs). XP curve and ranks tuned for that: ~5 ranks in Region 1. Daily contracts: fixed at 3 quests/day, no time question.
- **Boss timer is soft:** running out never fails the player; it lowers the reward tier (gold/silver/bronze). No reset needed on timeout.
- **World evidence is planted from the start** (svc-backup, hidden sudo rule, SUID shell, miner binaries; the miner process itself starts at the Power Station quest). Checks must be idempotent and accept that the player may fix something early: an early fix counts as done and earns a "sharp eye" bonus; story clues are still revealed in quest order.

## 10. Left to the builder
- Exact asset packs, models, animations; lighting/post-processing details.
- Exact dialogue writing (must follow the beat limits and teach-first rule) and side-quest puzzles.
- Save format details; WebSocket protocol; how Enter is detected/debounced for checks.
- Whether journalctl hands-on is feasible safely (systemd container) — if not, fall back to the WSL practice card.
- How to "reset" a broken machine mid-quest (e.g. re-run that quest's setup / recreate container and replay completed quests' end-state scripts).
- Test approach (checks for each quest must be tested with a scripted correct solution and a wrong one, as Night Shift was).

## 11. Art direction v2 (2026-12-20, after the first playtest)
Selim's verdict on the slice: "feels like Roblox". New direction, chosen by him: **Torchlight-style stylized fantasy with heavier graphics.**
- **Environment:** Quaternius Medieval Village MegaKit (CC0, PBR textures) assembled by a house builder on a 2 m grid; cobblestone square with a fountain, roads, grass with scatter, trees, fences, props (Quaternius Fantasy Props, CC0). Night: blue moonlight vs. warm lanterns/windows, mist, sky with stars and moon.
- **Rendering:** post-processing (GTAO, bloom, SMAA, colour grade + vignette), soft shadows; quality presets Low/Medium/High (default High, target RX 6500 XT 1080p 60 fps).
- **Characters:** faceted low-poly style from Selim's ChatGPT concept sheet ("8 playable character concepts"); turnarounds → TRELLIS image-to-3D (Hugging Face, Selim's free account, one character at a time) → Mixamo rig (Selim's login) → Universal Animation Library clips (CC0). Outfit/level progression later.
- **Camera:** lower angle, smooth follow, wheel zoom, right-drag rotate; WASD camera-relative. (Supersedes the fixed camera in §3; default view stays readable with the terminal open.)
- **HUD:** RPG look (wood/iron frames, gold trim, dark parchment, Cinzel + Inter), portrait medallions, XP bar + ranks, minimap, quest tracker scroll, Pip hint panel; 2D art (portraits, frames, icons) may come from ChatGPT later.
- **Life:** wandering villagers, chimney smoke, fireflies, fountain spray, cloth sway, lantern flicker, synthesized night ambience and footsteps.
- **Assets** are optimized (resized/JPEG) before shipping.
Work split across 16 parallel agents (brief: `docs/agents/BRIEF.md`); the integrator wires modules into `World.ts`/`Hud.tsx` using `client/src/world/layout.ts`.
