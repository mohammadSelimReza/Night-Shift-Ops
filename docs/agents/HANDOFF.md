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
| Camera | world/rpgCamera.ts | pure parts done; attach() (wheel/right-drag) failing tests |
| Post-FX | world/postfx.ts | tests green (16), demo pending |
| Particles | world/particles.ts | smoke + fireflies done; embers in progress |
| Fountain + water | world/fountain.ts, water.ts | arc math green; water shader in progress |
| Ambient (cloth sway, flicker) | world/ambient.ts | tests written; impl in progress |
| Quest markers + click ring | world/markers.ts | done (screenshots in .superpowers/agents) |
| Sky + terrain | world/scatter.ts (done), sky.ts, terrain.ts | sky/terrain not finished |
| Landmarks (7 buildings) | world/buildingKit.ts, landmarks.test.ts | kit done; landmarks.ts NOT written |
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
