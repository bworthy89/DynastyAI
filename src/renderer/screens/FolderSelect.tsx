import { useEffect, useRef, useState } from "react";
import type { AnalyzeResult, AnalyzeStepId, KeyStatus } from "../../../electron/api-types";
import { Settings } from "./Settings";
import { LoadingSteps } from "../components/LoadingSteps";

// The editorial cover. One primary action — open a save — plus a "reopen last"
// affordance backed by localStorage. Analysis runs against a large save export
// and can take a couple of seconds, so a loading state is shown throughout, and
// on success the detected identity is confirmed briefly before the ledger opens.

const LAST_FOLDER_KEY = "dynastyai.lastSave";
const CONFIRM_MS = 950;

type Phase = "idle" | "loading" | "confirming" | "error";

export function FolderSelect({
  onLoaded,
}: {
  onLoaded: (result: AnalyzeResult, folder: string) => void;
}): React.JSX.Element {
  const [phase, setPhase] = useState<Phase>("idle");
  const [error, setError] = useState<string | null>(null);
  const [detected, setDetected] = useState<string | null>(null);
  const [pending, setPending] = useState<string | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [keyStatus, setKeyStatus] = useState<KeyStatus | null>(null);
  const [step, setStep] = useState<AnalyzeStepId | null>(null);

  useEffect(() => {
    void window.api.getKeyStatus().then(setKeyStatus).catch(() => {});
  }, []);

  // Subscribe to the main process's live analysis stage for the checklist below.
  useEffect(() => window.api.onAnalyzeProgress(setStep), []);
  const [lastFolder, setLastFolder] = useState<string | null>(() => {
    try {
      return localStorage.getItem(LAST_FOLDER_KEY);
    } catch {
      return null;
    }
  });

  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  async function runAnalyze(folder: string): Promise<void> {
    setError(null);
    setPending(folder);
    setStep("reading"); // show step 1 immediately; events advance it from here
    setPhase("loading");
    try {
      const result = await window.api.analyzeSave(folder);
      try {
        localStorage.setItem(LAST_FOLDER_KEY, folder);
      } catch {
        /* private mode / storage disabled — non-fatal */
      }
      setLastFolder(folder);
      setDetected(`${result.team} · ${result.season} · ${result.stage} · ${result.rosterSize} players`);
      setPhase("confirming");
      // Let the reader register the detected identity, then hand off to the ledger.
      timer.current = setTimeout(() => onLoaded(result, folder), CONFIRM_MS);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setPhase("error");
    }
  }

  async function handleOpen(): Promise<void> {
    const savePath = await window.api.pickSave();
    if (!savePath) return;
    await runAnalyze(savePath);
  }

  const busy = phase === "loading" || phase === "confirming";

  return (
    <div className="wrap cover">
      <div className="cover-inner">
        <div className="eyebrow">
          <span>The Dynasty Almanac</span>
          <span className="r">Roster Intelligence</span>
        </div>
        <h1 className="cover-title">DynastyAI</h1>
        <p className="dek">
          Open your College Football 27 dynasty save and read the program the way a scout would —
          position by position, this year and the next two. Your save is read, never changed.
        </p>

        <div className="cover-actions">
          <button type="button" className="btn" onClick={handleOpen} disabled={busy}>
            Open a dynasty save…
          </button>

          {lastFolder && phase !== "confirming" ? (
            <button
              type="button"
              className="reopen"
              onClick={() => runAnalyze(lastFolder)}
              disabled={busy}
              title={lastFolder}
            >
              Reopen last: <span className="path">{lastFolder}</span>
            </button>
          ) : null}
        </div>

        <button type="button" className="ai-settings" onClick={() => setShowSettings(true)}>
          Scouting notes: <strong>{keyStatus?.hasKey ? "written by GPT-5.6" : "generated locally"}</strong>
          <span className="ai-settings-cog" aria-hidden="true"> · settings</span>
        </button>

        {phase === "loading" ? (
          <div className="cover-status loading">
            <div className="loading-head">
              <span className="pulse" aria-hidden="true" />
              Analyzing{pending ? ` — ${pending.split(/[\\/]/).pop()}` : ""}
            </div>
            <LoadingSteps current={step} hasKey={!!keyStatus?.hasKey} variant="cover" />
          </div>
        ) : null}

        {phase === "confirming" && detected ? (
          <div className="cover-status detected" role="status" aria-live="polite">
            Detected <strong>{detected}</strong>. Opening the ledger…
          </div>
        ) : null}

        {phase === "error" && error ? (
          <div className="notice error" role="alert">
            <div className="notice-h">Could not read that save</div>
            <p className="notice-body">{error}</p>
            <p className="notice-hint">
              Pick your dynasty save file — usually in Documents\EA SPORTS College Football 27\saves
              (a file like DYNASTY-…-AUTOSAVE), then try again.
            </p>
          </div>
        ) : null}
      </div>

      {showSettings ? (
        <Settings
          onClose={(status) => {
            setShowSettings(false);
            if (status) setKeyStatus(status);
          }}
        />
      ) : null}
    </div>
  );
}
