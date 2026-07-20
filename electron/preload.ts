import { contextBridge, ipcRenderer, type IpcRendererEvent } from "electron";
import type { AnalyzeResult, AnalyzeStepId, KeyStatus, LanInfo } from "./api-types.js";

// The typed API surface exposed to the renderer as `window.api`.
// Keep this small and explicit: every method maps to one vetted IPC channel.
// The renderer never touches ipcRenderer directly. Data shapes come from the
// shared electron/api-types.ts contract so preload and renderer can't drift.
const api = {
  /** Opens a file-picker at the game's saves folder. Resolves to the chosen save
   *  file path, or null if cancelled. */
  pickSave: (): Promise<string | null> => ipcRenderer.invoke("pickSave"),

  /** Parses a raw dynasty save file (read-only) and resolves to the roster result.
   *  Returns a cached result if this exact save is unchanged since last analyzed;
   *  pass `force` to bypass the cache and re-run the full analysis. */
  analyzeSave: (filePath: string, force?: boolean): Promise<AnalyzeResult> => ipcRenderer.invoke("analyzeSave", filePath, force),

  /** Opens a directory-picker dialog. Resolves to the chosen path, or null if cancelled. */
  pickFolder: (): Promise<string | null> => ipcRenderer.invoke("pickFolder"),

  /** Analyzes a save-export JSON folder and resolves to the flattened roster result. */
  analyze: (folder: string): Promise<AnalyzeResult> => ipcRenderer.invoke("analyze", folder),

  /** Whether an OpenAI API key is set (and its source). Never returns the key. */
  getKeyStatus: (): Promise<KeyStatus> => ipcRenderer.invoke("getKeyStatus"),

  /** Saves an OpenAI API key (stored encrypted). Resolves to the new status. */
  setKey: (key: string): Promise<KeyStatus> => ipcRenderer.invoke("setKey", key),

  /** Removes the saved API key. Resolves to the new status. */
  clearKey: (): Promise<KeyStatus> => ipcRenderer.invoke("clearKey"),

  /** LAN companion-server info (URL + access code) for connecting a phone. */
  getLanInfo: (): Promise<LanInfo> => ipcRenderer.invoke("getLanInfo"),

  /** Subscribe to analysis progress — the main process pushes the stage it's on
   *  ("reading" → "scoring" → …) so the loading UI can show real steps. Returns an
   *  unsubscribe fn; call it on unmount. The one main→renderer push in the bridge. */
  onAnalyzeProgress: (cb: (step: AnalyzeStepId) => void): (() => void) => {
    const listener = (_e: IpcRendererEvent, step: AnalyzeStepId): void => cb(step);
    ipcRenderer.on("analyze:progress", listener);
    return () => ipcRenderer.removeListener("analyze:progress", listener);
  },
};

contextBridge.exposeInMainWorld("api", api);

// Single source of truth for the bridge's shape; window.d.ts re-uses this type.
export type DynastyApi = typeof api;
