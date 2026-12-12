import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      "/api": {
        target: process.env.API_PROXY_TARGET || "http://127.0.0.1:8080",
        changeOrigin: true,
      },
    },
  },
  test: {
    environment: "jsdom",
    // Let jsdom provide per-window storage even on Node versions with built-in Web Storage.
    poolOptions: {
      forks: {
        execArgv: process.allowedNodeEnvironmentFlags.has("--no-experimental-webstorage")
          ? ["--no-experimental-webstorage"]
          : [],
      },
    },
    setupFiles: ["./src/test/setup.ts"],
    clearMocks: true,
    env: { VITE_API_MODE: "demo", VITE_RAG_ENABLED: "false" },
  },
});
