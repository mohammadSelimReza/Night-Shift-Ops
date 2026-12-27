# Frequently asked questions

## What is Night-Shift-Ops?

Night-Shift-Ops is a browser based DevOps learning game. You work a night shift at a fictional company, investigate incidents and learn tools such as Linux, Docker, Kubernetes, Git, networking and databases through quests.

## How do I run it locally?

Install Docker, copy `.env.example` to `.env`, then run `npm run play` from the repository root and open the local address shown in the terminal. The README lists the current address and setup details.

## Do I need Docker?

Yes for the full local experience, because quests use real containers and services. Make sure Docker is running before you start the game.

## Do I need an AI provider key?

No. AI hints are optional. The game is designed to be playable without a provider key, and any key you add should stay in your local `.env` file.

## How do I move and interact?

Use WASD or the arrow keys to move and E to interact, as listed in the README controls. Click inside the game window first if keys do not respond.

## Is progress saved?

Progress is stored locally by the game. Clearing browser site data or changing browser can remove local progress, so note your quest and level before clearing data.

## How do I report a problem?

Search existing issues first. If you open a new issue, include the version or commit, browser, operating system, quest name, steps to reproduce, expected behaviour, actual behaviour and relevant logs with secrets removed.
