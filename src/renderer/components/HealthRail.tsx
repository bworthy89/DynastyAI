// A slim 0–100 health meter: a track with an inner bar filled to `score`% and
// colored by the band. The numeric score and status word live beside it in the
// verdict block, so this rail reinforces rather than solely encodes.

import type { GroupStatus } from "../../../electron/api-types";
import { statusColor } from "./status";

export function HealthRail({ score, status }: { score: number; status: GroupStatus }): React.JSX.Element {
  const width = Math.max(0, Math.min(100, score));
  return (
    <div className="rail" role="img" aria-label={`Health ${score} of 100 — ${status}`}>
      <i style={{ width: `${width}%`, background: statusColor(status) }} />
    </div>
  );
}
