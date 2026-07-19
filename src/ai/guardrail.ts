import { factNumbers, type GroupFacts } from "./facts.js";

/** Small numbers that appear in ordinary prose ("a two-deep", "one of", "third
 *  option") and carry no risk of being a fabricated rating or count. */
const STRUCTURAL_ALLOWED = new Set([0, 1, 2, 3]);

/** Spelled-out numbers worth policing (four and up; one–three are structural).
 *  A model can fabricate a figure in words — "a ninety-overall gem", "a dozen
 *  offers" — with no digit, slipping past a digits-only guardrail. */
const WORD_VALUES: Record<string, number> = {
  four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, dozen: 12,
  twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
  hundred: 100, thousand: 1000,
};

/** Every quantity a piece of prose asserts — digit figures AND spelled-out number
 *  words (matched as whole words, so "forty" ≠ "fortitude"). */
export function proseNumbers(prose: string): number[] {
  const digits = (prose.match(/\d+/g) ?? []).map(Number);
  const words: number[] = [];
  for (const m of prose.toLowerCase().matchAll(/[a-z]+/g)) {
    const v = WORD_VALUES[m[0]];
    if (v !== undefined) words.push(v);
  }
  return [...digits, ...words];
}

/** Numbers in `prose` that were NOT among the facts we supplied (nor a harmless
 *  structural small number). A non-empty result means the model invented a
 *  figure — a fake rating, count, or calendar year — and the prose must be rejected. */
export function inventedNumbers(prose: string, facts: GroupFacts): number[] {
  const allowed = new Set(factNumbers(facts));
  const found = proseNumbers(prose);
  return found.filter((n) => !allowed.has(n) && !STRUCTURAL_ALLOWED.has(n));
}

export function passesGuardrail(prose: string, facts: GroupFacts): boolean {
  return inventedNumbers(prose, facts).length === 0;
}
