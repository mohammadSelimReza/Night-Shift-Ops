/** A WebSocket that reconnects with backoff (max 5 s) and queues sends while offline. */
export function reconnectingSocket(path: string, handlers: { onMessage(data: string): void; onOpen?(): void }) {
  const url = `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}${path}`;
  let ws: WebSocket;
  let delay = 500;
  const queue: string[] = [];

  const connect = () => {
    ws = new WebSocket(url);
    ws.onopen = () => {
      delay = 500;
      handlers.onOpen?.();
      queue.splice(0).forEach((m) => ws.send(m));
    };
    ws.onmessage = (e) => handlers.onMessage(String(e.data));
    ws.onclose = () => setTimeout(connect, (delay = Math.min(delay * 2, 5000)));
  };
  connect();

  return {
    send(data: string) {
      if (ws.readyState === WebSocket.OPEN) ws.send(data);
      else queue.push(data);
    },
  };
}
