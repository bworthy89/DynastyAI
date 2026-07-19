import { useEffect, useState } from "react";
import type { AnalyzeResult, AnalyzeStepId } from "../../../electron/api-types";
import { LoadingSteps } from "../components/LoadingSteps";
import { Overview } from "./Overview";
import { Briefing } from "./Briefing";
import { RosterLedger } from "./RosterLedger";
import { GmOffice } from "./GmOffice";
import { Blueprint } from "./Blueprint";
import { WarRoom } from "./WarRoom";
import { AroundNation } from "./AroundNation";
import { LanShare } from "./LanShare";
import { isBrowserMode } from "../lan";

type Tab = "overview" | "briefing" | "ledger" | "gm" | "blueprint" | "warroom" | "nation";

// Shell for an analyzed save: a slim top nav (team identity, tabs, reopen) over
// the active page. Keeps the two content screens focused on their own content.
export function AnalyzedView({
  data,
  onReopen,
  onRefresh,
  refreshing,
  refreshError,
}: {
  data: AnalyzeResult;
  onReopen: () => void;
  onRefresh: () => void;
  refreshing: boolean;
  refreshError: string | null;
}): React.JSX.Element {
  const [tab, setTab] = useState<Tab>("overview");
  const [showShare, setShowShare] = useState(false);
  const [step, setStep] = useState<AnalyzeStepId | null>(null);
  const canShare = !isBrowserMode(); // "Phone" is a desktop affordance only

  // Subscribe to the live analysis stage so a refresh shows real steps, not just a
  // spinner. Only in the desktop app — the LAN/phone view has no bridge and fetches
  // over HTTP (no progress events), so it keeps the plain "Refreshing…" label.
  useEffect(() => window.api?.onAnalyzeProgress?.(setStep), []);
  // Restart the checklist each time a refresh begins.
  useEffect(() => {
    if (refreshing) setStep("reading");
  }, [refreshing]);

  return (
    <div className="analyzed">
      <nav className="topnav">
        <span className="topnav-team">{data.team}</span>
        <div className="topnav-tabs" role="tablist" aria-label="Views">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "overview"}
            className={tab === "overview" ? "active" : ""}
            onClick={() => setTab("overview")}
          >
            The Hub
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "briefing"}
            className={tab === "briefing" ? "active" : ""}
            onClick={() => setTab("briefing")}
          >
            The Briefing
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "ledger"}
            className={tab === "ledger" ? "active" : ""}
            onClick={() => setTab("ledger")}
          >
            The Ledger
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "gm"}
            className={tab === "gm" ? "active" : ""}
            onClick={() => setTab("gm")}
          >
            The GM
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "blueprint"}
            className={tab === "blueprint" ? "active" : ""}
            onClick={() => setTab("blueprint")}
          >
            The Blueprint
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "warroom"}
            className={tab === "warroom" ? "active" : ""}
            onClick={() => setTab("warroom")}
          >
            The War Room
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "nation"}
            className={tab === "nation" ? "active" : ""}
            onClick={() => setTab("nation")}
          >
            The Nation
          </button>
        </div>
        <div className="topnav-right">
          {refreshError ? (
            <span className="topnav-refresh-err" role="alert" title={refreshError}>
              couldn't refresh
            </span>
          ) : null}
          {canShare ? (
            <button type="button" className="topnav-share" onClick={() => setShowShare(true)} title="View on your phone (same Wi-Fi)">
              <span aria-hidden="true">📱</span> Phone
            </button>
          ) : null}
          <div className="refresh-wrap">
            <button
              type="button"
              className={`topnav-refresh${refreshing ? " is-refreshing" : ""}`}
              onClick={onRefresh}
              disabled={refreshing}
              title="Re-read the save file (after you sim or play a week)"
            >
              <span className="refresh-icon" aria-hidden="true">↻</span> {refreshing ? "Refreshing…" : "Refresh"}
            </button>
            {refreshing && canShare ? (
              <div className="refresh-status">
                <LoadingSteps current={step} hasKey={data.usingLlm} variant="inline" />
              </div>
            ) : null}
          </div>
          <button type="button" className="topnav-reopen" onClick={onReopen}>
            Open another save…
          </button>
        </div>
      </nav>

      {tab === "overview" ? (
        <Overview data={data} onNavigate={(t) => setTab(t as Tab)} />
      ) : tab === "briefing" ? (
        <Briefing data={data} />
      ) : tab === "ledger" ? (
        <RosterLedger data={data} />
      ) : tab === "gm" ? (
        <GmOffice data={data} />
      ) : tab === "blueprint" ? (
        <Blueprint data={data} />
      ) : tab === "warroom" ? (
        <WarRoom data={data} />
      ) : (
        <AroundNation data={data} />
      )}

      {showShare ? <LanShare onClose={() => setShowShare(false)} /> : null}
    </div>
  );
}
