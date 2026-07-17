import { app, safeStorage } from "electron";
import { existsSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { join } from "node:path";

// The Anthropic API key is stored encrypted at rest via the OS keychain
// (DPAPI on Windows, Keychain on macOS) using Electron's safeStorage. The
// plaintext key lives only in the main process — it is never written in the
// clear, never sent to the renderer, and never logged.

export interface KeyStatus {
  hasKey: boolean;
  source: "saved" | "env" | "none";
}

function keyFile(): string {
  return join(app.getPath("userData"), "anthropic-key.enc");
}

export function storeApiKey(key: string): void {
  const trimmed = key.trim();
  if (!trimmed) {
    clearApiKey();
    return;
  }
  if (!safeStorage.isEncryptionAvailable()) {
    throw new Error("OS secure storage is unavailable, so the key can't be saved safely.");
  }
  writeFileSync(keyFile(), safeStorage.encryptString(trimmed));
}

export function clearApiKey(): void {
  try {
    rmSync(keyFile(), { force: true });
  } catch {
    /* nothing to remove */
  }
}

/** The saved key, decrypted. Main process only — never returned to the renderer. */
export function readStoredKey(): string | null {
  try {
    if (!existsSync(keyFile()) || !safeStorage.isEncryptionAvailable()) return null;
    return safeStorage.decryptString(readFileSync(keyFile())).trim() || null;
  } catch {
    return null;
  }
}

/** Effective key for analysis: a saved key wins, else the ANTHROPIC_API_KEY env var. */
export function resolveApiKey(): string | null {
  return readStoredKey() ?? (process.env["ANTHROPIC_API_KEY"]?.trim() || null);
}

/** Whether the LLM can be used and where the key came from — for the settings UI.
 *  Never exposes the key itself. */
export function keyStatus(): KeyStatus {
  if (readStoredKey()) return { hasKey: true, source: "saved" };
  if (process.env["ANTHROPIC_API_KEY"]?.trim()) return { hasKey: true, source: "env" };
  return { hasKey: false, source: "none" };
}
