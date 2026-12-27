# Troubleshooting

## Docker is not running

Start Docker Desktop or your Docker engine, wait until it reports that it is ready, then run `npm run play` again. The play command builds the images and starts the services, so a stopped Docker daemon will fail before the game opens.

## The game does not open after `npm run play`

1. Confirm that Docker is running and that you have free disk space for the images.
2. Open http://localhost:7200 in your browser.
3. If another app already uses port 7200, stop that app and run the command again.
4. If the first build was interrupted, run the command again so Docker can finish pulling and building layers.

## A level command fails inside the sandbox

Check the objective and the files in the current workspace first. Save or note the exact command and error, then try the hint for that level. If the sandbox state looks corrupted, restart the level instead of deleting files outside the game workspace.

## Progress or saved state looks wrong

Stop the services cleanly, back up your save data before changing anything, and note which level you were on. Do not edit the database by hand unless a maintainer asks you to, because the game may reject state that no longer matches its checks.

## Reporting a bug

Open an issue with your operating system, Docker version, browser, the command you ran, and the level name if the problem happened in a level. Include the relevant error lines, but remove tokens, passwords, and private file paths first.
