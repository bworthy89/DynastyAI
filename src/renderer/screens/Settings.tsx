import { useEffect, useRef, useState } from "react";
import type { KeyStatus } from "../../../electron/api-types";

// Settings modal for connecting OpenAI. The user's API key is write-only from
// the renderer's perspective: it's typed here and sent to the main process to be
// stored encrypted; the key value is never read back into the renderer.
export function Settings({
  onClose,
}: {
  onClose: (status: KeyStatus | null) => void;
}): React.JSX.Element {
  const [status, setStatus] = useState<KeyStatus | null>(null);
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // The Escape listener is bound once, so it must read the LATEST status (not the
  // null captured at mount) — otherwise closing via Escape right after saving a key
  // reports stale status to the parent. A ref stays current without re-binding.
  const statusRef = useRef<KeyStatus | null>(status);
  useEffect(() => {
    statusRef.current = status;
  }, [status]);

  useEffect(() => {
    void window.api.getKeyStatus().then(setStatus).catch(() => {});
    inputRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose(statusRef.current);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function save(): Promise<void> {
    const trimmed = key.trim();
    if (!trimmed) return;
    setBusy(true);
    setMsg(null);
    try {
      const next = await window.api.setKey(trimmed);
      setStatus(next);
      setKey("");
      setMsg("Key saved. New scouting notes will be written by GPT-5.6.");
    } catch (err) {
      setMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function remove(): Promise<void> {
    setBusy(true);
    setMsg(null);
    try {
      setStatus(await window.api.clearKey());
      setMsg("Key removed. Scouting notes are generated locally.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="modal-scrim" role="presentation" onClick={() => onClose(status)}>
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-h"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="settings-h">Scouting notes</h2>
        <p className="modal-lead">
          By default, scouting notes are written locally at no cost. Connect OpenAI for a richer,
          more natural voice — the numbers still come from the engine either way.
        </p>

        {status && status.hasKey ? (
          <div className="key-status connected">
            {status.source === "env"
              ? "Using a key from your OPENAI_API_KEY environment variable."
              : "OpenAI is connected — a key is saved on this computer."}
          </div>
        ) : (
          <div className="key-status">Not connected — notes are generated locally.</div>
        )}

        <label className="field">
          <span>OpenAI API key</span>
          <input
            ref={inputRef}
            type="password"
            autoComplete="off"
            spellCheck={false}
            placeholder="sk-…"
            value={key}
            onChange={(e) => setKey(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") void save();
            }}
          />
        </label>
        <p className="fineprint">
          Billed as OpenAI API credits (from platform.openai.com), separate from any ChatGPT
          subscription. Stored encrypted on this computer; the key is only ever sent to OpenAI.
        </p>

        {msg ? (
          <p className="modal-msg" role="status">
            {msg}
          </p>
        ) : null}

        <div className="modal-actions">
          {status?.source === "saved" ? (
            <button type="button" className="btn-ghost danger" onClick={remove} disabled={busy}>
              Remove key
            </button>
          ) : (
            <span />
          )}
          <div className="modal-actions-r">
            <button type="button" className="btn-ghost" onClick={() => onClose(status)} disabled={busy}>
              Close
            </button>
            <button type="button" className="btn" onClick={save} disabled={busy || !key.trim()}>
              Save key
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
