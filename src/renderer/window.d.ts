// Ambient declaration for the preload contextBridge surface.
// The shape is derived directly from electron/preload.ts so the renderer's
// window.api type can never drift from what the bridge actually exposes.
import type { DynastyApi } from "../../electron/preload";

declare global {
  interface Window {
    /** Secure IPC bridge injected by electron/preload.ts via contextBridge. */
    api: DynastyApi;
  }
}
