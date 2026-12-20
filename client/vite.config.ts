import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  root: import.meta.dirname,
  plugins: [react()],
  server: {
    host: "127.0.0.1",
    port: 7201,
    proxy: { "/ws": { target: "ws://127.0.0.1:7200", ws: true }, "/api": "http://127.0.0.1:7200" },
  },
  build: { outDir: "dist", emptyOutDir: true },
});
