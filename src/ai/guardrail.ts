import { factNumbers, type GroupFacts } from "./facts.js";

/** Small numbers that appear in ordinary prose ("a two-deep", "one of", "third
 *  option") and carry no risk of being a fabricated rating or count. */
const STRUCTURAL_ALLOWED = new Set([0, 1, 2, 3]);

/** Numbers in `prose` that were NOT among the facts we supplied (nor a harmless
 *  structural small number). A non-empty result means the model invented a
 *  figure — a fake rating, count, or calendar year — and the prose must be rejected. */
export function inventedNumbers(prose: string, facts: GroupFacts): number[] {
  const allowed = new Set(factNumbers(facts));
  const found = (prose.match(/\d+/g) ?? []).map(Number);
  return found.filter((n) => !allowed.has(n) && !STRUCTURAL_ALLOWED.has(n));
}

export function passesGuardrail(prose: string, facts: GroupFacts): boolean {
  return inventedNumbers(prose, facts).length === 0;
}
