import { resolve } from "node:path";
import { defineConfig, externalizeDepsPlugin } from "electron-vite";
import react from "@vitejs/plugin-react";

// electron-vite bundles three separate builds from one config. Entry points are
// declared explicitly because this repo keeps main/preload under electron/ and
// the renderer under src/renderer/ (not electron-vite's default src/{main,preload,renderer}).
export default defineConfig({
  main: {
    // Keep node_modules (electron, openai, future engine deps)
    // external instead of bundling them into the main process output.
    plugins: [externalizeDepsPlugin()],
    build: {
      outDir: "out/main",
      rollupOptions: {
        input: { index: resolve(__dirname, "electron/main.ts") },
      },
    },
  },
  preload: {
    plugins: [externalizeDepsPlugin()],
    build: {
      outDir: "out/preload",
      rollupOptions: {
        input: { index: resolve(__dirname, "electron/preload.ts") },
        // Emit CommonJS (.cjs). The renderer runs with sandbox:true (main.ts), and
        // Electron only loads ESM preloads when sandbox is OFF — a sandboxed preload
        // must be CJS. This repo is "type":"module", so the default output would be
        // .mjs (ESM), which the sandboxed loader silently fails to run, leaving
        // window.api undefined. Force CJS + a .cjs extension so it loads.
        output: { format: "cjs", entryFileNames: "index.cjs" },
      },
    },
  },
  renderer: {
    root: resolve(__dirname, "src/renderer"),
    // Bind the dev server to 0.0.0.0 so a phone/other PC on the LAN can load the
    // UI (paired with the LAN companion API server in electron/lan-server.ts).
    server: { host: true },
    build: {
      outDir: "out/renderer",
      rollupOptions: {
        input: { index: resolve(__dirname, "src/renderer/index.html") },
      },
    },
    plugins: [react()],
  },
});
