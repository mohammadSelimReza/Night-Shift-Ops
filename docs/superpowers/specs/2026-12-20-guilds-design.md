# DevOps Quest — Guild worlds — Design

Date: 2026-12-20 · Owner: Selim Reza · Status: draft for approval

## Why
The course has several big areas (Linux, Networking, Docker, AWS, IaC, Kubernetes). Selim wants each to feel like its own world with its own theme, and — most important — **only the world in use should use resources** (browser GPU/RAM and server CPU/RAM). The current town becomes the home screen.

## Goals
- Home town = hub with one guild tower per course area. Only **System Administration** is open now; the others are built, visibly locked, with a teaser.
- Entering a tower loads that guild's **interior world** (own theme, lighting, NPCs, quests); leaving returns to town.
- **One world in memory at a time** in the browser; guild Linux machines run **only while needed**.
- A **progress journal** (key J) showing every guild, its quests, % done and XP; progress is obvious after a reload.
- Town reflects progress when you return (lit tower, raised banner, new villager).

## Non-goals (now)
- Content for locked guilds (only exteriors + teaser). Multiplayer. Separate deploys per guild.

## Approach (chosen)
One game, **lazily loaded worlds** (not separate services): same resource isolation, one save, one deploy. Rejected: a service per guild — duplicated servers/nginx/saves for no gain at this scale.

## Guilds (Poridhi order)
| # | Guild | Course parts | Theme | State |
|---|---|---|---|---|
| 1 | System Administration | Linux fundamentals, text processing, Bash | stone hall, warm torches, scrolls | **open** |
| 2 | Networking | Linux networking, namespaces, Mininet | lantern-lit signal tower, cables, blue light | locked |
| 3 | Docker | containers, images, compose | shipyard/forge with crates and cranes | locked |
| 4 | AWS | EC2, VPC, Lambda | sky citadel, clouds, cool gold | locked |
| 5 | Infrastructure as Code | Terraform, Pulumi | architect's workshop, blueprints | locked |
| 6 | Kubernetes | core concepts | helm-wheel harbour, ships | locked |
A guild unlocks when the previous one is complete (rule is data, easy to change).

## Experience
- **Home town:** the square as now; the 6 guild towers ring it (reusing the landmark kit with per-guild colours/banners). Locked towers: dark windows, sealed door, sign "Opens after <previous guild>". Each tower shows a progress ring/banner level. Mayor Odessa stays in town as the guide.
- **Door:** press E at a tower door → fade to black → guild interior loads (progress bar if slow) → fade in. An exit door/portal returns to town.
- **System Administration interior:** a large hall with 7 stations (Users & Groups, /etc/skel, usermod, sudo, Permissions, Performance, Logs), each with its NPC; the existing Town Hall quest moves here as station 1. Night-window light, torches, bookshelves (props kit).
- **Journal (J):** guilds → quests with status (locked/available/active/done), objectives ticked, XP and rank; opens anywhere.

## Architecture
- **World manager** (`client/src/world/worlds.ts`): `enter(worldId)` disposes the current world (geometries, materials, textures, lights, listeners) and dynamically imports the next (`import("./guilds/sysadmin/world")`), so each guild is its own JS chunk and asset set. Interface every world implements: `create(ctx): Promise<{ update(dt,t), dispose(), minimap, spawn, npcs }>`. Shared: renderer, post-FX, camera, player, HUD, audio (re-pointed per world).
- **Guild folder** `client/src/world/guilds/<id>/`: `world.ts` (interior), `theme.ts` (lights, colours, ambience), assets under `/assets/opt/guilds/<id>/`. Content: `content/<guild>/*.yaml` (quests get a `guild` field; server unchanged otherwise).
- **Save:** add `world: "town" | <guildId>` (resume where you were) and derive guild progress from quest statuses; no new server tables.
- **Machines on demand:** container name per guild (`dq-player-<guild>`); created when a quest in that guild starts or its terminal opens; stopped after 15 min idle (`docker stop`, not removed — files persist); recreated from scratch only via Restore. Town needs no machine.
- **Town state** is rebuilt from the save on return (lit towers, banners, extra villagers) — nothing runs while you're inside a guild.

## Testing
Unit: world manager disposes everything (no leaked GPU resources — count geometries/textures before/after), unlock rules, journal progress math, idle-stop timer. e2e: town → enter SysAdmin guild → complete Users & Groups quest → exit → tower shows progress; reload resumes inside the guild with progress intact; locked tower refuses entry.

## Left to the builder
Exact interior layout and props, tower colour schemes, fade timings, journal visual details (must follow the RPG HUD style: Cinzel + Alegreya Sans, no side-tab bars, ≥18 px).
