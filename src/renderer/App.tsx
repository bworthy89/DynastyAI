import { useState } from "react";
import type { AnalyzeResult } from "../../electron/api-types";
import { FolderSelect } from "./screens/FolderSelect";
import { RosterLedger } from "./screens/RosterLedger";

/**
 * DynastyAI app shell — a tiny two-state machine (no router, no store needed for
 * two screens): the folder-select cover, then the Program Ledger once a save has
 * been analyzed. State carries the AnalyzeResult and the folder it came from.
 */
type View = { view: "select" } | { view: "ledger"; data: AnalyzeResult; folder: string };

export function App(): React.JSX.Element {
  const [state, setState] = useState<View>({ view: "select" });

  if (state.view === "ledger") {
    return (
      <RosterLedger
        // Remount per folder so the entry fade-in replays on a fresh save.
        key={state.folder}
        data={state.data}
        onReopen={() => setState({ view: "select" })}
      />
    );
  }

  return (
    <FolderSelect
      onLoaded={(data, folder) => setState({ view: "ledger", data, folder })}
    />
  );
}
