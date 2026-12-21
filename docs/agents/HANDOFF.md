# Handoff — new look (stopped 2026-12-20 to save usage)

Branch `spike/new-look`, checkpoint commit 0210968. `main` (= live quest.selimreza.cloud) is untouched.
Unit tests: 227/248 pass (`npx vitest run client`). Typecheck errors only in the 3 unfinished modules.

## Module status (all modules are standalone; nothing is wired into World.ts/Hud.tsx yet)
| Module | Files | State |
|---|---|---|
| Dialogue box + Portrait | hud/DialogueBox.tsx, Portrait.tsx, portrait.ts, dialogue.css, visuals/* | done; TODO: font → var(--font-body), drop side-tab bars (dialogue.css ~L195 inset 3px, ~L233 border-left) |
| Player badge + ranks + tracker | hud/PlayerBadge.tsx, rank.ts, QuestTracker.tsx, badge.css, tracker.css | done; TODO font vars |
| Minimap | hud/Minimap.tsx, minimapSource.ts, minimap.css | done; TODO font vars |
| Hint/toasts/banner/terminal frame | hud/HintPanel, Toasts, MachineBanner, TerminalPanel, hint/toasts/banner.css | mostly done; KeysHint.tsx, Copyright.tsx, terminal.css not written |
| Loading + settings | world/loadingProgress.ts, hud/LoadingScreen.tsx, loading.css | loading done; Settings.tsx/settings.css not written |
| Camera | world/rpgCamera.ts | DONE (40 tests) |
| Post-FX | world/postfx.ts | tests green (16), demo pending |
| Particles | world/particles.ts | smoke + fireflies done; embers in progress |
| Fountain + water | world/fountain.ts, water.ts | arc math green; water shader in progress |
| Ambient (cloth sway, flicker) | world/ambient.ts | tests written; impl in progress |
| Quest markers + click ring | world/markers.ts | done (screenshots in .superpowers/agents) |
| Sky + terrain | world/scatter.ts (done), sky.ts, terrain.ts | sky/terrain not finished |
| Landmarks (7 buildings) | world/buildingKit.ts, landmarks.ts | DONE (33 tests, demo-landmarks.html) |
| Villagers | world/villagers.ts | logic done; demo pending |
| Audio ambience | audio/ambience.ts | distanceGain done; createAmbience not implemented (tests red) |
| Asset optimizer | scripts/optimize-assets.mjs → client/public/assets/opt (37 MB from 91 MB) | done; switch base path to /assets/opt/... |
| Layout | world/layout.ts (+test) | done (sites, paved rects, lamps, villager routes) |
| Fonts | hud/fonts.css (Cinzel + Alegreya Sans, CSS vars) | done |

Raw Quaternius packs are git-ignored (client/public/assets/village, props). Sources: OpenGameArt zips (see LICENSES.md); itch.io packs for characters need a browser download.

## Next steps (in order)
1. Finish: landmarks.ts, rpgCamera attach(), ambience controller, Settings/KeysHint/Copyright/terminal.css, sky/terrain, water shader, ambient.
2. Font + side-tab cleanup in HUD CSS.
3. Integrate into World.ts (layout.ts + landmarks + postfx + rpgCamera + effects + villagers + minimap source) and Hud.tsx; switch assets to /assets/opt.
4. Keep e2e green (selectors listed in BRIEF tasks), run full tests, review, screenshot tour, deploy.
5. Characters: HF token → TRELLIS from Resources/Four-view…png → Mixamo (Selim) → UAL clips.

## Progress after takeover (2026-12-20, later)
- DONE: landmarks.ts (33 tests), rpgCamera attach (40 tests), ASSET_ROOT → /assets/opt, npc.ts uses new quest markers,
  townDressing.ts (grass, paving over layout PAVED, fountain, lamp posts, props, trees), World.ts rewritten:
  landmarks at LANDMARK_SITES, postfx, sky.ts, villagers, click ring, celebration, rpgCamera (WASD camera-relative, R reset),
  window glow dim→lit per quest, minimap source returned from createWorld (not yet passed to Hud).
- e2e: fullQuest/slice — 1 passed, 1 failed: `.xterm-rows` never showed "player@linux-town" (blank terminal).
  FIRST THING NEXT: run `npx playwright test --reporter=line`, find which spec, check terminal socket/first container
  start time under heavier rendering (maybe raise timeout or open terminal after world ready).
- Next: Hud.tsx integration (PlayerBadge, Minimap via world.minimap, new panels, fonts.css, remove old hud.css rules,
  side-tab + Inter cleanup), then audio/settings/sky check, screenshot tour, unit+e2e green, merge to main, deploy.

## Status 2026-12-20 (end): MERGED to main d191edf and DEPLOYED to quest.selimreza.cloud
All tests green (328 unit/integration, sandbox, 2 e2e). New town + RPG HUD + audio + RPG camera live.
Remaining polish (not started or partial): water shader (fountain uses simple animated material), ambient.ts (banner sway,
lantern flicker), terrain.ts (grass/flower/rock scatter; scatter.ts ready), Three wrappers for particles.ts (smoke at
landmark.smoke points, fireflies), minimap place icons (verify visible), NPC portraits art (ChatGPT, /assets/portraits/<id>.png),
remove demo pages + spike before release, code-split the 1.4 MB bundle, real characters (HF token → TRELLIS → Mixamo).
User's own Chrome showed a black canvas once (headless renders fine); post-FX now falls back to plain rendering on error —
if it recurs, get the F12 console output.

## Guild worlds (2026-12-21) — merged to main 7dd3f56, deployed
Spec: docs/superpowers/specs/2026-12-20-guilds-design.md. Town = hub (worlds/town.ts) with 6 guild towers (guilds.ts: order, unlock rules);
System Administration hall (guilds/sysadmin/world.ts) is a lazily imported chunk; World.ts is the runtime that fades, disposes the old
world (disposeScene + clearModelCache) and loads the next. Save remembers `world`; server stops the idle Linux machine after 15 min.
Journal (J), Esc/✕ closes dialogue. 336 tests + 4 e2e green.
Not yet: per-guild machine names (only one guild open), other guild interiors, more SysAdmin station quests (skel, usermod, sudo,
permissions, performance, logs) — content work.

## Fixes after guild worlds (2026-12-21) — main 5b3eb64, deployed
Boot screen + labelled world fade (no black), solid hall doorway, minimap canvases absolute, footsteps disabled
(synthesized ones sounded bad; use recorded CC0 samples later), lantern favicon + manifest, keyboard in conversations
(hidden xterm kept focus → blur on close; Enter/Space continue, ↑/↓ or W/S pick answers; e2e/dialogueKeys.spec.ts).
Open question for Selim: device id / IP / platform / OS / precise location + account UID — just him, or other players?
Nothing built for it yet (no accounts exist; one save, one machine).
