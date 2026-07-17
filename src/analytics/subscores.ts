import type { Player } from "../domain/types.js";
import { qualityFromOvr } from "./config.js";

const byOvrDesc = (a: Player, b: Player) => b.overall - a.overall;
const avg = (xs: number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : 0);

export function starterQuality(group: Player[], starters: number): number {
  const top = [...group].sort(byOvrDesc).slice(0, starters);
  return avg(top.map((p) => qualityFromOvr(p.overall)));
}

export function depthAdequacy(count: number, t: { starters: number; target: number }): number {
  if (count < t.starters) return (count / t.starters) * 40; // can't even field it
  return Math.min(100, (count / t.target) * 100);
}

export function backupQuality(group: Player[], starters: number, target: number): number {
  const backups = [...group].sort(byOvrDesc).slice(starters, target);
  return avg(backups.map((p) => qualityFromOvr(p.overall)));
}

export function futureOutlook(group: Player[]): number {
  if (group.length === 0) return 0;
  const seniorShare = group.filter((p) => p.schoolYear === "Senior").length / group.length;
  const devBonus = Math.min(20, group.filter(
    (p) => p.schoolYear !== "Senior" && (p.dev === "College_Impact" || p.dev === "College_Star")
  ).length * 5);
  return Math.max(0, Math.min(100, 100 - seniorShare * 60 + devBonus));
}
