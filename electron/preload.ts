import { contextBridge, ipcRenderer } from "electron";
import type { AnalyzeResult } from "./api-types.js";

// The typed API surface exposed to the renderer as `window.api`.
// Keep this small and explicit: every method maps to one vetted IPC channel.
// The renderer never touches ipcRenderer directly. Data shapes come from the
// shared electron/api-types.ts contract so preload and renderer can't drift.
const api = {
  /** Opens a directory-picker dialog. Resolves to the chosen path, or null if cancelled. */
  pickFolder: (): Promise<string | null> => ipcRenderer.invoke("pickFolder"),

  /** Analyzes a save-export folder and resolves to the flattened roster result. */
  analyze: (folder: string): Promise<AnalyzeResult> => ipcRenderer.invoke("analyze", folder),
};

contextBridge.exposeInMainWorld("api", api);

// Single source of truth for the bridge's shape; window.d.ts re-uses this type.
export type DynastyApi = typeof api;
