# Support

DevOps Quest is a learning game with a real Linux terminal in a sandbox. This page explains where to look first and what to include when you need help.

## Start here

- For how to play, the controls and the development commands, see the [README](README.md).
- For the planned regions and quests, see the [roadmap](ROADMAP.md).
- To contribute a quest, a fix or documentation, read [CONTRIBUTING.md](CONTRIBUTING.md).
- For security problems, especially anything that escapes the sandbox, follow [SECURITY.md](SECURITY.md) and do not post details in a public issue.
- Community interactions follow the [code of conduct](CODE_OF_CONDUCT.md).

## Before opening an issue

1. If you are running the game locally, confirm Docker is running, then start it again with `npm run play` and open the local address printed in the terminal.
2. Note whether the problem happens in the live demo, in a local run, or in both.
3. For a quest that will not complete, copy the exact objective text and the command you ran in the terminal. Remove any API key or other secret first.
4. The AI hints are optional. With no `AI_API_KEY` set, Pip uses scripted hints, and the check scripts decide pass or fail. Never paste your key into an issue.
5. Search the open and closed issues for the same quest name or error message.

## What to include

- The quest and region, for example the Town Hall quest in Linux Town.
- Your operating system, browser and version.
- For a local run, your Node.js and Docker versions and the command you used to start the game.
- What you expected, what happened instead and the steps that reproduce it.
- The relevant terminal output or browser console error, with secrets removed.
- A screenshot if the town, the HUD, an NPC dialogue or an objective marker is part of the problem.

## Resetting a broken local save

The README documents how to reset the local save and the player container. Back up anything you want to keep before you use it, because the reset removes the saved progress.
