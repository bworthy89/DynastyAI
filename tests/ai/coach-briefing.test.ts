import { describe, it, expect } from "vitest";
import type Anthropic from "@anthropic-ai/sdk";
import { composeBriefing, type BriefingContext } from "../../src/ai/coach-briefing.js";
import type { Signal } from "../../src/analytics/briefing-signals.js";

const ctx: BriefingContext = { team: "Florida State", season: 2026, week: 7, dynastyYear: 0, stage: "RegularSeason", hasPrior: true };

const signals: Signal[] = [
  { id: "trailing-battle:hb|oscar petty", category: "urgent", kind: "trailing-battle", urgency: 78,
    headline: "You trail Auburn 59-67 for 4★ HB Oscar Petty.", facts: { name: "Oscar Petty", position: "HB", stars: 4, you: 59, rival: "Auburn", rivalInfluence: 67, priority: 64 } },
  { id: "roster-hole:RB", category: "roster", kind: "roster-hole", urgency: 66,
    headline: "Running Back projects Critical in two years.", facts: { group: "Running Back", graduating: 3, count: 4, bestReturner: 70 } },
  { id: "program:blueprint", category: "program", kind: "program", urgency: 38,
    headline: "Facilities is your best Dynasty Point spend.", facts: { remaining: 500, line: "Facilities", pct: 40 } },
  { id: "opportunity:cb|shaq blade", category: "opportunity", kind: "opportunity", urgency: 55,
    headline: "You lead Kentucky for 4★ CB Shaq Blade.", facts: { name: "Shaq Blade", position: "CB", stars: 4, you: 57, rival: "Kentucky", rivalInfluence: 57, priority: 55 } },
];

const mockClient = (payload: unknown): Anthropic =>
  ({ messages: { create: async () => ({ content: [{ type: "text", text: JSON.stringify(payload) }] }) } }) as unknown as Anthropic;

describe("composeBriefing", () => {
  it("assembles a deterministic briefing with no client", async () => {
    const out = await composeBriefing(signals, ctx);
    expect(out.usingLlm).toBe(false);
    expect(out.items.length).toBeGreaterThan(0);
    expect(out.items[0].body).toContain("Oscar Petty"); // highest urgency leads
  });

  it("overlays Claude's curation + prose when valid", async () => {
    const payload = {
      header: "Florida State — Week 7 Briefing",
      items: [
        { id: "trailing-battle:hb|oscar petty", title: "Auburn surges", body: "Auburn has pushed to 67 against your 59 for Oscar Petty — a full-court press this week." },
        { id: "roster-hole:RB", title: "The RB cliff", body: "Running back loses 3 of 4 within two years. Prioritize the position." },
        { id: "program:blueprint", title: "Bank the points", body: "Put your 500 points into Facilities (40%)." },
      ],
    };
    const out = await composeBriefing(signals, ctx, mockClient(payload));
    expect(out.usingLlm).toBe(true);
    expect(out.header).toBe("Florida State — Week 7 Briefing");
    expect(out.items[0].category).toBe("urgent"); // category comes from the signal, not the LLM
    expect(out.items[0].body).toContain("Oscar Petty");
  });

  it("drops an item that references an unknown signal id", async () => {
    const payload = {
      header: "FSU — Week 7",
      items: [
        { id: "bogus:made-up", title: "Fake", body: "A player who does not exist." },
        { id: "trailing-battle:hb|oscar petty", title: "Auburn surges", body: "You trail Auburn 59-67 for Oscar Petty." },
        { id: "roster-hole:RB", title: "RB cliff", body: "You lose 3 of 4 running backs." },
        { id: "program:blueprint", title: "Points", body: "Facilities is the 40% line." },
      ],
    };
    const out = await composeBriefing(signals, ctx, mockClient(payload));
    expect(out.items.some((it) => it.body.includes("does not exist"))).toBe(false);
    expect(out.usingLlm).toBe(true);
  });

  it("drops an item whose body invents a number not in the facts", async () => {
    const payload = {
      header: "FSU — Week 7",
      items: [
        { id: "trailing-battle:hb|oscar petty", title: "Auburn", body: "Oscar Petty is a 91-rated blue-chipper." }, // 91 invented
        { id: "roster-hole:RB", title: "RB cliff", body: "You lose 3 of 4 running backs within two years." },
        { id: "program:blueprint", title: "Points", body: "Facilities is the 40% line, 500 to spend." },
        { id: "opportunity:cb|shaq blade", title: "Blade", body: "You lead Kentucky for Shaq Blade." },
      ],
    };
    const out = await composeBriefing(signals, ctx, mockClient(payload));
    expect(out.items.some((it) => it.body.includes("91"))).toBe(false);
    expect(out.usingLlm).toBe(true);
  });

  it("returns a friendly first-run note when there are no signals", async () => {
    const out = await composeBriefing([], { ...ctx, hasPrior: false });
    expect(out.usingLlm).toBe(false);
    expect(out.items).toHaveLength(1);
    expect(out.items[0].body.toLowerCase()).toContain("advance a week");
  });
});
