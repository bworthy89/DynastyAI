import type { AnalyzeResult } from "../../electron/api-types";

// LAN "browser mode": when the app is loaded in a plain browser (phone / other
// PC on the same Wi-Fi) rather than the Electron desktop app, it has no
// window.api bridge — it fetches the analysis from the PC's LAN companion server
// (electron/lan-server.ts) instead, gated by the access code.

const LAN_API_PORT = 5175; // must match LAN_API_PORT in electron/main.ts
const CODE_KEY = "dynastyai.lanCode";

/** True in a plain browser (no Electron preload bridge). */
export function isBrowserMode(): boolean {
  const w = window as unknown as { api?: unknown };
  return !w.api;
}

function apiBase(): string {
  return `${window.location.protocol}//${window.location.hostname}:${LAN_API_PORT}/api`;
}

/** Fetch the current save's analysis from the PC over the LAN. By default this
 *  returns the desktop's cached result (instant); pass `fresh` to make the PC
 *  re-read the save file and re-run the analysis (after you sim or play a week). */
export async function fetchAnalysis(code: string, fresh = false): Promise<AnalyzeResult> {
  const res = await fetch(`${apiBase()}/analyze${fresh ? "?fresh=1" : ""}`, { headers: { "x-access-code": code } });
  if (res.status === 401) throw new Error("Wrong access code — check the code on your PC.");
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(body.error ?? `Couldn't reach the PC (error ${res.status}).`);
  }
  return (await res.json()) as AnalyzeResult;
}

export const rememberedCode = (): string | null => {
  try {
    return new URLSearchParams(window.location.search).get("code") ?? localStorage.getItem(CODE_KEY);
  } catch {
    return null;
  }
};

export const rememberCode = (code: string): void => {
  try {
    localStorage.setItem(CODE_KEY, code);
  } catch {
    /* storage disabled — non-fatal */
  }
};

export const forgetCode = (): void => {
  try {
    localStorage.removeItem(CODE_KEY);
  } catch {
    /* non-fatal */
  }
};
