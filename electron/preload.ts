import { contextBridge, ipcRenderer } from "electron";

// The typed API surface exposed to the renderer as `window.api`.
// Keep this small and explicit: every method maps to one vetted IPC channel.
// The renderer never touches ipcRenderer directly.
const api = {
  /** Round-trip probe. Resolves to "pong" from the main process. */
  ping: (): Promise<string> => ipcRenderer.invoke("ping"),
};

contextBridge.exposeInMainWorld("api", api);

// Single source of truth for the bridge's shape; window.d.ts re-uses this type.
export type DynastyApi = typeof api;
