import Anthropic from "@anthropic-ai/sdk";
import { AI_MODEL } from "./config.js";
import { topSignals, type Signal, type SignalCategory } from "../analytics/briefing-signals.js";

// Claude curates the candidate signals into a weekly coach briefing: it PICKS the
// five that matter and WRITES them in a coach's-morning-report voice. It never
// invents a subject or a number — the engine produced every signal and every fact.
// Guardrails drop any item that references an unknown signal or a number not in
// that signal's facts; too few survivors are backfilled from the deterministic
// top-by-urgency set. No key / API error → a fully deterministic briefing.

const MAX_TOKENS = 2048;
const TARGET_ITEMS = 5;

export interface BriefingItem {
  category: SignalCategory;
  title: string;
  body: string;
}

export interface BriefingResult {
  header: string;
  items: BriefingItem[];
  usingLlm: boolean;
}

export interface BriefingContext {
  team: string;
  season: number;
  week: number;
  dynastyYear: number;
  stage: string;
  hasPrior: boolean; // false on the first-ever open (no week-over-week changes possible)
}

const CATEGORY_LABEL: Record<SignalCategory, string> = {
  urgent: "Urgent",
  opportunity: "Opportunity",
  roster: "Roster warning",
  recruiting: "Recruiting",
  program: "Program",
};

function weekLabel(ctx: BriefingContext): string {
  const wk = /pre|off/i.test(ctx.stage) ? ctx.stage : `Week ${ctx.week}`;
  return `${ctx.team} — ${wk} Briefing`;
}

const numbersIn = (s: string): number[] => (s.match(/\d+/g) ?? []).map(Number);

function allowedNumbers(sig: Signal): Set<number> {
  const nums = [0, 1, 2, 3];
  for (const v of Object.values(sig.facts)) {
    if (typeof v === "number") nums.push(v);
    else for (const n of numbersIn(String(v))) nums.push(n);
  }
  return new Set(nums);
}

const inventsNumber = (prose: string, allowed: Set<number>): boolean =>
  numbersIn(prose).some((n) => !allowed.has(n));

/** Deterministic briefing — top signals by urgency, category-varied, coach-voice
 *  text straight from each signal's headline. Used with no key and as backfill. */
function deterministicItems(signals: Signal[]): BriefingItem[] {
  return topSignals(signals, TARGET_ITEMS).map((s) => ({
    category: s.category,
    title: CATEGORY_LABEL[s.category],
    body: s.headline,
  }));
}

interface LlmItem {
  id: string;
  title: string;
  body: string;
}

class ClaudeBriefingWriter {
  constructor(private readonly client: Anthropic) {}

  async compose(signals: Signal[], ctx: BriefingContext): Promise<{ header: string; items: LlmItem[] }> {
    const ids = signals.map((s) => s.id);
    const schema = {
      type: "object",
      properties: {
        header: { type: "string" },
        items: {
          type: "array",
          maxItems: 6,
          items: {
            type: "object",
            properties: {
              id: { type: "string", enum: ids },
              title: { type: "string" },
              body: { type: "string" },
            },
            required: ["id", "title", "body"],
            additionalProperties: false,
          },
        },
      },
      required: ["header", "items"],
      additionalProperties: false,
    };

    const system = [
      "You are the chief of staff for a college-football head coach, writing the Monday-morning briefing for the week ahead.",
      "You are given a pool of CANDIDATE signals the analytics staff computed. Each has an id, a category, an urgency (0-100), grounded facts, and a plain-language headline.",
      `Choose the ${TARGET_ITEMS} MOST IMPORTANT signals. Always include the single most urgent. Prefer a VARIETY of categories (urgent, opportunity, roster, recruiting, program) over five of the same kind.`,
      "For each chosen signal, write a short title (2-5 words) and a one-to-two sentence body in a direct, confident coaching voice — what's happening and what to do about it.",
      "STRICT RULES:",
      "- Reference each item by the signal's exact id. Never write about a recruit, player, or event that is not in the signals.",
      "- Use ONLY the numbers present in that signal's facts/headline. Never invent a rating, influence value, rank, or count.",
      "- Write a one-line header naming the team and week. No preamble, no sign-off.",
    ].join("\n");

    const res = await this.client.messages.create({
      model: AI_MODEL,
      max_tokens: MAX_TOKENS,
      system,
      output_config: { format: { type: "json_schema", schema } },
      messages: [{ role: "user", content: JSON.stringify({ context: ctx, signals }) }],
    } as Anthropic.MessageCreateParamsNonStreaming);

    const block = res.content.find((b) => b.type === "text");
    if (!block || block.type !== "text") return { header: "", items: [] };
    const parsed = JSON.parse(block.text) as { header?: string; items?: LlmItem[] };
    return { header: parsed.header ?? "", items: parsed.items ?? [] };
  }
}

/** Compose the weekly briefing. With a client, Claude curates + writes (guardrailed,
 *  backfilled); otherwise a deterministic briefing. Empty pool → a friendly note. */
export async function composeBriefing(
  signals: Signal[],
  ctx: BriefingContext,
  client?: Anthropic,
): Promise<BriefingResult> {
  if (signals.length === 0) {
    const body = ctx.hasPrior
      ? "Nothing urgent on the board this week — your roster and recruiting board are steady. Advance when you're ready."
      : "First briefing for this dynasty. Advance a week and reopen the save to see what's changed — new commits, lead flips, injuries.";
    return { header: weekLabel(ctx), items: [{ category: "program", title: "All quiet", body }], usingLlm: false };
  }

  const byId = new Map(signals.map((s) => [s.id, s]));

  if (client) {
    try {
      const { header, items } = await new ClaudeBriefingWriter(client).compose(signals, ctx);
      const seen = new Set<string>();
      const valid: BriefingItem[] = [];
      for (const it of items) {
        const sig = byId.get(it.id);
        if (!sig || seen.has(it.id)) continue;
        const title = (it.title ?? "").trim();
        const body = (it.body ?? "").trim();
        if (!title || !body) continue;
        if (inventsNumber(body, allowedNumbers(sig)) || inventsNumber(title, allowedNumbers(sig))) continue;
        seen.add(it.id);
        valid.push({ category: sig.category, title, body }); // category from the signal, never the LLM
        if (valid.length >= TARGET_ITEMS) break;
      }

      const need = Math.min(3, signals.length); // don't force the LLM path on a tiny pool
      if (valid.length >= need) {
        // Backfill toward the target from the highest-urgency signals not yet used.
        for (const s of topSignals(signals, TARGET_ITEMS)) {
          if (valid.length >= TARGET_ITEMS) break;
          if (seen.has(s.id)) continue;
          seen.add(s.id);
          valid.push({ category: s.category, title: CATEGORY_LABEL[s.category], body: s.headline });
        }
        const okHeader = header.trim() && !inventsNumber(header, new Set([0, 1, 2, 3, ctx.week, ctx.season, ctx.dynastyYear + 1]));
        return { header: okHeader ? header.trim() : weekLabel(ctx), items: valid, usingLlm: true };
      }
      // Too few survived the guardrails — fall through to deterministic.
    } catch {
      // fall through to deterministic
    }
  }

  return { header: weekLabel(ctx), items: deterministicItems(signals), usingLlm: false };
}
