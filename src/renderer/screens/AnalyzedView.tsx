import { useState } from "react";
import type { AnalyzeResult } from "../../../electron/api-types";
import { Briefing } from "./Briefing";
import { RosterLedger } from "./RosterLedger";
import { GmOffice } from "./GmOffice";
import { Blueprint } from "./Blueprint";
import { WarRoom } from "./WarRoom";

type Tab = "briefing" | "ledger" | "gm" | "blueprint" | "warroom";

// Shell for an analyzed save: a slim top nav (team identity, tabs, reopen) over
// the active page. Keeps the two content screens focused on their own content.
export function AnalyzedView({
  data,
  onReopen,
}: {
  data: AnalyzeResult;
  onReopen: () => void;
}): React.JSX.Element {
  const [tab, setTab] = useState<Tab>("briefing");

  return (
    <div className="analyzed">
      <nav className="topnav">
        <span className="topnav-team">{data.team}</span>
        <div className="topnav-tabs" role="tablist" aria-label="Views">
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
        </div>
        <button type="button" className="topnav-reopen" onClick={onReopen}>
          Open another save…
        </button>
      </nav>

      {tab === "briefing" ? (
        <Briefing data={data} />
      ) : tab === "ledger" ? (
        <RosterLedger data={data} />
      ) : tab === "gm" ? (
        <GmOffice data={data} />
      ) : tab === "blueprint" ? (
        <Blueprint data={data} />
      ) : (
        <WarRoom data={data} />
      )}
    </div>
  );
}
