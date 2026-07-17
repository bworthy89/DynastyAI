// The status band: a small colored dot beside the status WORD. The word is
// always present, never color alone (tokens.css DATAVIZ RULE).

import type { GroupStatus } from "../../../electron/api-types";
import { statusColor } from "./status";

export function StatusBand({ status }: { status: GroupStatus }): React.JSX.Element {
  return (
    <div className="band" style={{ color: statusColor(status) }}>
      <span className="dot" style={{ background: statusColor(status) }} aria-hidden="true" />
      {status}
    </div>
  );
}
