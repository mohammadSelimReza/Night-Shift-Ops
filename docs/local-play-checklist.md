# Local play checklist

Use this checklist when the game does not load or a room cannot be joined locally.

## Check the basics

- Confirm Docker is running if you are using the Compose setup.
- Confirm the client, server, and database containers are healthy.
- Check that no other process is using the configured ports.
- Refresh the browser after the server reports that it is ready.

## If joining still fails

- Try a new room code and check for typing errors.
- Open the browser console and note the first error shown.
- Check the server logs for the same time period.
- Record your browser, operating system, and whether you used Docker or a local Node.js setup before opening an issue.

Do not post session tokens, passwords, or private room details in public logs.
