import type { Player } from "../domain/types.js";
import { GROUP_TARGETS, WEIGHTS, STATUS_BANDS, type GroupKey, type Status } from "./config.js";
import { starterQuality, depthAdequacy, backupQuality, futureOutlook } from "./subscores.js";

export interface GroupHealth {
  group: GroupKey; count: number; topOverall: number; score: number; status: Status;
  subscores: { starterQuality: number; depth: number; backupQuality: number; future: number };
  belowStarterMinimum: boolean;
}

function bandFor(score: number): Status {
  return STATUS_BANDS.find((b) => score >= b.min)!.status;
}

export function groupHealth(group: GroupKey, players: Player[]): GroupHealth {
  const t = GROUP_TARGETS[group];
  const sub = {
    starterQuality: starterQuality(players, t.starters),
    depth: depthAdequacy(players.length, t),
    backupQuality: backupQuality(players, t.starters, t.target),
    future: futureOutlook(players),
  };
  const score = Math.round(
    sub.starterQuality * WEIGHTS.starterQuality + sub.depth * WEIGHTS.depth +
    sub.backupQuality * WEIGHTS.backupQuality + sub.future * WEIGHTS.future,
  );
  const belowStarterMinimum = players.length < t.starters;
  return {
    group, count: players.length,
    topOverall: players.reduce((m, p) => Math.max(m, p.overall), 0),
    score, status: belowStarterMinimum ? "Critical" : bandFor(score),
    subscores: sub, belowStarterMinimum,
  };
}
