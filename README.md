# DevOps Quest

A Torchlight-style RPG for learning DevOps. NPCs teach a concept, you solve the quest in a **real Linux terminal**, objectives tick live, and the town reacts.

Region 1, **Linux Town**, is in progress. This slice has the Town Hall quest (users & groups).

[Play the live demo](https://quest.selimreza.cloud/) · [Contributing guide](CONTRIBUTING.md) · [Project roadmap](ROADMAP.md) · [Good first issues](https://github.com/mohammadSelimReza/Night-Shift-Ops/issues?q=is%3Aissue%20is%3Aopen%20label%3A%22good%20first%20issue%22)

## Play

```bash
npm install
npm run play        # builds the sandbox image + client, opens http://localhost:7200
```

Needs Docker running. Controls: click or WASD to move · **E** talk · **T** terminal · **H** or click Pip for a hint · **Shift+Esc** close terminal.

## AI hints (optional)

Copy `.env.example` to `.env` and set `AI_API_KEY`. With no key, Pip uses scripted hints. AI never decides pass/fail; check scripts do.

## Reset

```bash
rm -f data/save.json && docker rm -f dq-player
```

## Develop

| Command | What |
|---|---|
| `npm test` | unit + integration tests (Docker tests skip if Docker is off) |
| `npm run sandbox:test` | every Town Hall check fails fresh and passes after the reference solution |
| `npm run e2e` | full playthrough in headless Chromium (own port, save and container) |
| `npm run dev` | server with reload + Vite on 127.0.0.1:7201 |

Layout: `shared/` types · `server/` game server · `client/` 3D world + HUD · `content/` quests (YAML) · `sandbox/` the player's Linux machine and quest checks · `docs/` design and plans.

Assets: KayKit by Kay Lousberg (CC0) — see `client/public/assets/LICENSES.md`.

<img width="1909" height="905" alt="DevOps Quest gameplay in Linux Town square at night, with the player and other characters around a glowing blue fountain and a quest panel titled New Faces in Town" src="https://github.com/user-attachments/assets/5e77d21f-9820-429f-afe9-6ce16afa6dce" />
<img width="1920" height="916" alt="DevOps Quest gameplay outside the System Administration building at night, with the player facing its lit entrance and a quest panel titled New Faces in Town" src="https://github.com/user-attachments/assets/fbdb4a02-478d-482d-a426-dd90402b56d8" />
<img width="1909" height="909" alt="DevOps Quest gameplay inside the town hall, with the player facing a character behind a desk and a quest panel titled New Faces in Town" src="https://github.com/user-attachments/assets/20ca87af-bf55-46ec-b7df-d9b9cf8d7eb2" />
<img width="1906" height="905" alt="DevOps Quest loading screen showing the words Entering System Administration over a dark background" src="https://github.com/user-attachments/assets/a7ca820b-b67e-4332-9af5-355f782a9a3d" />


## License

Copyright © 2026 Selim Reza. DevOps Quest is licensed under the GNU Affero General Public License v3.0. See [LICENSE](LICENSE). Third-party assets retain their own licenses, listed in [Asset licenses](client/public/assets/LICENSES.md).
