import { useEffect, useRef, useState } from "react";
import type { AnalyzeResult } from "../../electron/api-types";
import { FolderSelect } from "./screens/FolderSelect";
import { AnalyzedView } from "./screens/AnalyzedView";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { isBrowserMode, fetchAnalysis, rememberedCode, rememberCode, forgetCode } from "./lan";

/**
 * DynastyAI app shell. In the Electron desktop app it runs the folder-select
 * cover then the analyzed view. In a plain browser (a phone/other PC on the LAN)
 * there's no window.api bridge, so it connects to the PC's companion server with
 * an access code and views the same analysis read-only.
 */
export function App(): React.JSX.Element {
  return isBrowserMode() ? <LanApp /> : <DesktopApp />;
}

// ── Desktop (Electron) ───────────────────────────────────────────────────────

type View = { view: "select" } | { view: "analyzed"; data: AnalyzeResult; folder: string };

function DesktopApp(): React.JSX.Element {
  const [state, setState] = useState<View>({ view: "select" });
  const [refreshing, setRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState<string | null>(null);
  const reqId = useRef(0); // guards against a stale refresh landing after newer navigation

  async function refresh(folder: string): Promise<void> {
    const id = ++reqId.current;
    setRefreshing(true);
    setRefreshError(null);
    try {
      const data = await window.api.analyzeSave(folder, true); // Refresh forces a fresh pass, bypassing the cache
      if (id !== reqId.current) return; // superseded by a newer refresh / reopen
      setState({ view: "analyzed", data, folder });
    } catch (err) {
      if (id !== reqId.current) return;
      setRefreshError(err instanceof Error ? err.message : String(err));
    } finally {
      if (id === reqId.current) setRefreshing(false);
    }
  }

  if (state.view === "analyzed") {
    return (
      <ErrorBoundary
        key={state.folder}
        onReset={() => {
          reqId.current++;
          setRefreshError(null);
          setState({ view: "select" });
        }}
      >
        <AnalyzedView
          data={state.data}
          onReopen={() => {
            reqId.current++; // ignore any in-flight refresh for the save we're leaving
            setRefreshError(null);
            setState({ view: "select" });
          }}
          onRefresh={() => refresh(state.folder)}
          refreshing={refreshing}
          refreshError={refreshError}
        />
      </ErrorBoundary>
    );
  }

  return <FolderSelect onLoaded={(data, folder) => setState({ view: "analyzed", data, folder })} />;
}

// ── LAN browser (phone / other PC) ───────────────────────────────────────────

function LanApp(): React.JSX.Element {
  const [code, setCode] = useState<string>(() => rememberedCode() ?? "");
  const [data, setData] = useState<AnalyzeResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const reqId = useRef(0); // guards against a stale connect landing after the user resets

  async function connect(c: string, fresh = false): Promise<void> {
    const trimmed = c.trim().toUpperCase();
    if (!trimmed) return;
    const id = ++reqId.current;
    setLoading(true);
    setError(null);
    try {
      const d = await fetchAnalysis(trimmed, fresh);
      if (id !== reqId.current) return; // superseded by a newer connect / reset
      setData(d);
      setCode(trimmed);
      rememberCode(trimmed);
    } catch (e) {
      if (id !== reqId.current) return;
      setError(e instanceof Error ? e.message : String(e));
      setData(null);
    } finally {
      if (id === reqId.current) setLoading(false);
    }
  }

  // Auto-connect once if we arrived with a code (from the ?code= link).
  useEffect(() => {
    if (code) void connect(code);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (data) {
    return (
      <ErrorBoundary
        key="lan"
        onReset={() => {
          reqId.current++;
          forgetCode();
          setData(null);
          setCode("");
        }}
      >
        <AnalyzedView
          data={data}
          onReopen={() => {
            reqId.current++; // ignore any in-flight connect for the session we're leaving
            forgetCode();
            setData(null);
            setCode("");
          }}
          onRefresh={() => connect(code, true)}
          refreshing={loading}
          refreshError={error}
        />
      </ErrorBoundary>
    );
  }

  return <LanConnect code={code} setCode={setCode} onConnect={() => connect(code)} loading={loading} error={error} />;
}

function LanConnect({
  code,
  setCode,
  onConnect,
  loading,
  error,
}: {
  code: string;
  setCode: (c: string) => void;
  onConnect: () => void;
  loading: boolean;
  error: string | null;
}): React.JSX.Element {
  return (
    <div className="wrap cover">
      <div className="cover-inner">
        <div className="eyebrow">
          <span>The Dynasty Almanac</span>
          <span className="r">Phone Access</span>
        </div>
        <h1 className="cover-title">DynastyAI</h1>
        <p className="dek">Connect to your dynasty PC. Enter the access code shown on the desktop app (The Hub → Phone), and you'll see the same dashboards for the save it has open.</p>

        <form
          className="lan-connect"
          onSubmit={(e) => {
            e.preventDefault();
            onConnect();
          }}
        >
          <input
            className="lan-code-input"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            placeholder="Access code"
            autoCapitalize="characters"
            autoCorrect="off"
            spellCheck={false}
            aria-label="Access code"
          />
          <button type="submit" className="btn" disabled={loading || !code.trim()}>
            {loading ? "Connecting…" : "Connect"}
          </button>
        </form>

        {error ? (
          <div className="notice error" role="alert">
            <div className="notice-h">Couldn't connect</div>
            <p className="notice-body">{error}</p>
            <p className="notice-hint">Make sure you're on the same Wi-Fi as your PC, the desktop app is open with a save loaded, and the code matches.</p>
          </div>
        ) : null}
      </div>
    </div>
  );
}
