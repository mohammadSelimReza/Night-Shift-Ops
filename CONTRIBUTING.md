# Contributing to DevOps Quest

DevOps Quest is an early-stage open-source RPG where players learn infrastructure skills through real Linux tasks. Contributions to quests, code, documentation, art, audio, accessibility and playtesting are welcome.

Please follow the [Code of Conduct](CODE_OF_CONDUCT.md). For security concerns, use the private reporting instructions in the [Security Policy](SECURITY.md).

## Find something to work on

- Browse [good first issues](https://github.com/mohammadSelimReza/Night-Shift-Ops/issues?q=is%3Aissue%20is%3Aopen%20label%3A%22good%20first%20issue%22) for small, scoped tasks.
- Read the [roadmap](ROADMAP.md) for current priorities and planned guilds.
- Comment on an issue to let others know you're interested. For a substantial feature or new guild, open an issue to agree on the scope before investing time.

## Run the game locally

You'll need Node.js 24 (the production image uses Node 24), npm and a running Docker engine. On Windows, use WSL 2 with Docker integration for the Bash scripts. A browser with WebGL support is required.

1. Fork the [repository](https://github.com/mohammadSelimReza/Night-Shift-Ops) and clone your fork.
2. Create a branch off the latest `main`, for example `git switch -c improve/quest-dialogue`.
3. Install the locked dependencies and launch the game.

   ```bash
   npm ci
   npm run play
   ```

   Open <http://localhost:7200> if your browser doesn't open automatically.

For client development with hot reload, run `npm run dev` and open <http://127.0.0.1:7201>. AI hints are optional. The built-in hints work without an API key. If you configure an AI provider, keep its credentials in your local `.env` file.

## Troubleshooting setup

- **Node version errors:** Use Node.js 24. Check with `node --version`, then run `npm ci` again after switching versions.
- **Docker is not running:** Start your Docker engine before `npm run play`. On Windows, also check that WSL 2 integration is enabled for your distribution.
- **Port 7200 is already in use:** Stop the process using that port, or find it with `lsof -i :7200` on macOS and Linux, then run `npm run play` again.
- **The browser does not open:** Open <http://localhost:7200> yourself. If the page stays blank, use a browser with WebGL support and check the browser console for errors.

## Project structure

| Directory | What it contains |
| --- | --- |
| `client/src/` | React HUD, Three.js world, controls, audio and client state |
| `server/` | WebSocket connections, game state, Docker machine management and AI hints |
| `shared/` | Quest schema and client/server message types |
| `content/linux-town/` | Quest dialogue, objectives, hints and rewards in YAML |
| `sandbox/` | Linux environment, quest setup and objective check scripts |
| `e2e/` | Playwright browser tests |

## Contribute a quest

The existing [Town Hall quest](content/linux-town/01-town-hall.yaml) and [sandbox scripts](sandbox/quests/town-hall/) are working examples. The [quest schema](shared/quest.ts) defines required fields.

- Teach a specific skill with a short NPC conversation and clear, verifiable objectives.
- Give each quest and objective a unique lowercase, hyphenated ID. Keep dialogue beats to three lines or fewer.
- Write four hints that gradually reveal more information, from a nudge to the complete solution.
- Put setup in `sandbox/quests/<quest-id>/setup.sh` and one Bash script per objective in `sandbox/quests/<quest-id>/checks/<objective-id>.sh`. An objective should pass only when its required machine state is satisfied.
- Write a reference solution in `sandbox/tests/<quest-id>.solve.sh` and run `bash sandbox/tests/run.sh <quest-id>`. Each check should fail in the initial environment and pass after the reference solution.

Quest progression currently supports the first quest. Additional playable quests also need server-side unlocking and a world NPC or station connection. Coordinate with the maintainer before adding a quest that depends on those features.

## Verify your changes

Run the checks appropriate to the area you changed. Build the sandbox image before running Docker-dependent tests.

```bash
npm run typecheck
npm run sandbox:build
npm test
npm run build
```

For quest or sandbox changes, also run `npm run sandbox:test`. For gameplay or UI changes, install the Playwright Chromium browser with `npx playwright install chromium` and run `npm run e2e`. Describe any checks you could not run in your pull request. Test changes against a local instance, since the public demo currently uses one shared machine and save.

## Submit a pull request

1. Commit focused changes on your branch and push the branch to your fork.
2. Open a pull request targeting `main` in this repository. Explain the change, link the issue if applicable and include test results. For visual changes, include a screenshot or short recording.
3. Respond to review feedback and push follow-up commits to the same branch.

Keep changes focused, reuse existing code where possible and avoid committing generated build output, saves, secrets or assets without compatible licenses. Contributions are submitted under [AGPL-3.0](LICENSE). Third-party assets retain their original licenses, so include source and licensing details when adding art or audio.
