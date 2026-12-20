# Shared brief for parallel agents — DevOps Quest "new look"

Read this fully before starting. Your own task message adds your files, port and spec.

## The project
DevOps Quest is a browser RPG that teaches Linux/DevOps: NPCs teach, the player solves quests in a real Linux terminal (xterm.js ↔ Docker), objectives tick live, the town reacts.
Repo: `/home/wsl/Code/Personal/devops-quest`, branch **`spike/new-look`** (never switch branches).
Stack: Vite + React 19 HUD (`client/src/hud`), Three.js 0.187 world (`client/src/world`), TypeScript strict, Vitest. Node server in `server/` (do not touch).

## Art direction (the owner's choice)
- **Torchlight-style stylized fantasy, heavier graphics.** A medieval night town: blue moonlight vs. warm lantern/window light, mist, bloom, soft shadows. Must NOT look like Roblox or like a web app.
- Characters: faceted low-poly, warm palette — see `/home/wsl/Code/Resources/*.png` (turnarounds) for the style.
- Owner's eyes: hyperopia + glare sensitivity → dark, low-glare, high-contrast UI; **UI text ≥ 18 px** (labels may be 15–16 px); **no flashing, no strobing, no camera shake**.
- Target GPU: AMD RX 6500 XT (4 GB VRAM), 1080p, Chrome. Respect `Quality` presets.

## HUD palette and fonts (use these CSS variables; define them in your own CSS file under `:root` only if not already present)
```
--ink:#0c0a08; --wood:#2a1d14; --wood-light:#4a3322; --iron:#3a3f47; --parchment:#2e2418;
--cream:#efe3c8; --muted:#b8a98a; --gold:#e8b85a; --ember:#ff9a3c; --moon:#9ab8ff;
--good:#7fcf8e; --bad:#e58a8a;
```
Fonts (UPDATED): import `"./fonts.css"` (client/src/hud/fonts.css) once in your component and use the variables — `var(--font-display)` (Cinzel) for headings/names, `var(--font-body)` (**Alegreya Sans**, not Inter) for body text, `var(--font-mono)` for code. Never hard-code a font family, never use Inter.
Style language: dark wood/iron frames, thin gold trim lines, subtle inner shadow, parchment-dark panels with cream text, small ornament corners (pure CSS/inline SVG). No glassmorphism, no emoji icons, no neon, **no side-tab accent bars** (a coloured stripe down one side of a box, e.g. `border-left: 3px solid` or `box-shadow: inset 3px 0 0`) — use a full thin border, a background tint, or a leading icon instead.

## HUD screen layout (so components never overlap)
- top-left: PlayerBadge (portrait medallion, name, rank, XP bar) + settings gear to its right
- top-right: Minimap (200 px square/round); QuestTracker directly below it (`top: 232px; right: 16px; width: 340px`)
- top-center: toasts; machine banner just below the top edge
- bottom-center: Dialogue box (width ≤ 920 px); KeysHint legend (small) when no dialogue
- bottom-left: Terminal panel (`left:16px; right:400px; bottom:16px; height:46vh`); copyright footer under it
- bottom-right: Pip hint panel (width 360 px)
- full screen: LoadingScreen (until world ready), Settings modal

## Code rules (owner asked for this explicitly)
- Clean, small, reusable modules; named exports; TypeScript strict; comments only for a non-obvious "why".
- No new npm packages. Available: three, react, @xterm/*, @fontsource/cinzel, @fontsource/inter, sharp (dev), vitest, @playwright/test.
- **Only create/modify the files listed in your task.** Never edit: `client/src/world/World.ts`, `client/src/main.tsx`, `client/src/hud/Hud.tsx`, `client/src/hud/hud.css`, `client/src/store/gameStore.ts`, `client/src/spike/**`, `server/**`, `package.json`, `package-lock.json`, other agents' files. The integrator wires everything together after you finish — tell them exactly how.
- Keep existing CSS class names / test ids that tests rely on (listed in your task).
- **Git is read-only for you** (status/diff/log ok). Never add, commit, checkout, stash, reset or clean.

## Tests and checks
- TDD for pure logic: write the Vitest test first, watch it fail, implement, pass. Run only your files: `npx vitest run <your test paths>`.
- **Do not run** the full `npm test` (Docker integration tests would collide with other agents) or `npx playwright test`.
- `npx tsc --noEmit -p .` must not report errors in your files (others' in-progress files may error — ignore those, mention them).
- Visual check: make your own demo page `client/demo-<task>.html` + `client/src/demos/<task>.ts(x)` (mock any game data). Start Vite in the background on **your port only**: `npx vite --config client/vite.config.ts --port <PORT> --strictPort`, screenshot with a Playwright script (`chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader"] })`, 1400×820), save to `.superpowers/agents/<task>-*.png`, look at it, iterate until it looks right. Kill your Vite process by PID when done. Never touch other ports or the containers `dq-player`, `dq-e2e`, `dq-server`.

## Shared modules you may import
- `client/src/world/quality.ts`: `type Quality = "low"|"medium"|"high"`, `QUALITY[q]` settings, `loadQuality()`, `saveQuality()`, `nextQuality()`.
- `client/src/world/assets.ts`: `loadModel(url)` (cached clone, shadows on), `loadCharacter(url)` (skinned clone + clips).
- `client/src/world/houseBuilder.ts`: `buildHouse({ width, depth, floors, material: "Plaster"|"UnevenBrick", chimney })` → Group; constants `CELL = 2`, `STOREY = 3.12`.
- Assets in `client/public/assets/`: `village/` (Quaternius Medieval Village MegaKit glTF: walls 2 m wide × 3.12 m, floors 2×2, roofs `Roof_RoundTiles_WxD`, `Roof_Tower_RoundTiles`, balconies, stairs, doors, windows, fences, chimney, vines…), `props/` (Fantasy Props: Bench, Barrel, Banner_1(+_Cloth), Stall_Empty, Lantern_Wall, Torch_Metal, Anvil, Cauldron, Chest_Wood, WeaponStand, Table_Large, Stool…), `kaykit/town/` (trees, rocks), `kaykit/characters/*.glb` (placeholder animated characters with clips Idle, Walking_A, Running_A, Cheer, Interact), `apprentice_test.glb` (generated hero, static).
- World units: metres, y-up, ground at y = 0, the town square is centred at the origin (≈16×16 m), roads along ±x and ±z.

## Final report (your last message, ≤ 200 words)
Files created/modified; exported API with exact signatures; how the integrator wires it in (1–5 lines of code); tests run and results; screenshot paths; anything unfinished.
