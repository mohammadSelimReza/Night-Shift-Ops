# Troubleshooting

This guide covers common problems when running Night Shift Ops locally.

## The game does not load

1. Confirm that dependencies installed cleanly with `npm install`.
2. Start the game with `npm run play` and read the first error in the terminal.
3. Open `http://localhost:7200` and check that no other app is using ports 7200 or 7201.
4. Hard refresh the browser tab after restarting, in case it cached an old client.

## No AI key is set

The game is playable without a key. Deterministic fallbacks answer for every provider. To use a real provider, copy `.env.example` to `.env`, set `AI_API_KEY`, and restart the server. Never commit a real key.

## A night run looks stuck

1. Note the current night, the active incident and the last action you took.
2. Check the server terminal for errors from the same moment.
3. Start a fresh run to separate a saved state problem from a code problem.
4. Note whether you were using a real provider or the no key fallback path.

## Docker problems

If `docker compose up --build` fails, check that Docker is running, that ports 7200 and 7201 are free, and rebuild after pulling new changes. Read the first failing service log rather than the final summary.

## Reporting a problem

Open an issue with your operating system, Node version, how you started the game, whether a key was set, and the full error message with secrets removed.
