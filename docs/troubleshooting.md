# Troubleshooting

This guide covers common problems when running Night Shift Ops locally.

## The game does not load

1. Confirm that you used Node 20 or newer to install dependencies.
2. Run `npm run dev` again and read the first error in the terminal.
3. Open `http://localhost:5173` and check that no other app is using that port.
4. Hard refresh the browser tab after restarting the dev server.

## No AI key is set

The mock path should still run without a key. If a run asks for a provider, check your environment file against `.env.example`, restart the server, and confirm that you did not commit real keys.

## A night run looks stuck

1. Note the current night, the active incident and the last action you took.
2. Check the server terminal for errors from the same moment.
3. Try a fresh run before changing saved data, so you can tell a saved state problem from a code problem.
4. Include the seed, if one is shown, when you report the issue.

## Tests fail

Run `npm test` and `npm run typecheck` separately. If only the browser tests fail, run `npm run test:e2e` on its own and check whether the dev server started. Share the failing test name and the first error line in your report.
