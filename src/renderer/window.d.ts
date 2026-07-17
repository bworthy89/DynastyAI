// Ambient declaration for the preload contextBridge surface.
// The shape is derived directly from electron/preload.ts so the renderer's
// window.api type can never drift from what the bridge actually exposes.
import type { DynastyApi } from "../../electron/preload";
// The wire-contract data types, re-exported here so renderer modules can import
// them from a single place. Sharing the same electron/api-types source with the
// preload bridge keeps the two sides in lockstep.
import type { AnalyzeResult, GroupView, PlayerView, GroupStatus } from "../../electron/api-types";

declare global {
  interface Window {
    /** Secure IPC bridge injected by electron/preload.ts via contextBridge. */
    api: DynastyApi;
  }
}

export type { AnalyzeResult, GroupView, PlayerView, GroupStatus };
