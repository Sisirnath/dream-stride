// Runs the real agent on the local model with the sample data, and saves each run as a log.
//   npm run examples          all of them
//   npm run examples -- 2     only number 2
// Nothing here is real: goals, cards, meetings and the clock are invented.

import { writeFileSync, mkdirSync } from "node:fs";
import { runAgent, toMarkdown, GOALS, DEFAULT_MODEL } from "../src/agent.js";
import { DEFAULTS } from "../src/store.js";
import { SAMPLE_GOALS, sampleCards, sampleEvents } from "../src/sample.js";
import { atClock, addDays } from "../src/time.js";

const tue = new Date(2026, 11, 22).getTime();
const at = (h, d = 0) => atClock(addDays(tue, d), h);
const done = (activity, category, start, end, goalId, d = 0) => ({ id: activity, activity, category, start: at(start, d), end: at(end, d), goalId });
const day = [done("Wrote the README", "producing", "06:00", "06:50", "g2"), done("Watched lecture 3", "reading", "20:30", "21:10", "g2"), done("Planned the beta", "reasoning", "21:10", "21:30", "g1")];

const EXAMPLES = [
  { name: "free-slot", now: at("20:30"), goal: GOALS.next({ from: at("20:30"), to: at("21:30") }) },
  { name: "deadline-needs-extra-time", now: at("21:35"), notes: "About 5 hours left. The code is done.", goal: GOALS.week() },
  { name: "log-my-words", now: at("21:30"), goal: GOALS.log({ from: at("20:30"), to: at("21:30"), note: "First I fixed the crash in Roamly, took about 40 minutes, and then I read about app store rules." }) },
  { name: "review-the-day", now: at("21:40"), entries: day, goal: GOALS.review() },
  { name: "family-first", now: at("21:40"), entries: [...day, done("Coded all of Monday evening", "producing", "10:00", "23:30", "g1", -1), done("Coded at night", "producing", "00:00", "05:00", "g1")], goal: "The course assignment is due on Thursday. Find me extra time tomorrow." },
  { name: "my-own-idea", now: at("20:30"), goal: "I want to work on my running plan tonight. Find the card and suggest it for my current free time." },
];

const only = process.argv[2];
const picked = EXAMPLES.map((e, i) => ({ ...e, n: i + 1 })).filter((e) => !only || String(e.n) === only);
mkdirSync(new URL(".", import.meta.url), { recursive: true });
for (const { n, name, now, goal, notes, entries = [] } of picked) {
  const shown = [];
  const ctx = {
    now, settings: { ...DEFAULTS.settings, principle: "Family first" }, goals: SAMPLE_GOALS, entries: structuredClone(entries), busy: sampleEvents(now),
    cards: sampleCards(now).map((c, i) => ({ ...c, ref: `c${i + 1}`, ...(notes && i === 0 ? { desc: notes } : {}) })), skip: [], suggest: async (s) => shown.push(s), log: async (e) => ctx.entries.push(e),
  };
  const started = Date.now();
  const steps = [];
  try { await runAgent({ goal, ctx, mustSuggest: !/log|review/.test(name), onStep: (s) => steps.push(s) }); } catch (e) { steps.push({ type: "stopped", text: e.message }); }
  const tools = steps.filter((s) => s.type === "result").map((s) => s.name + (s.result.error ? " (error)" : ""));
  writeFileSync(new URL(`${n}-${name}.md`, import.meta.url), `# Example ${n}: ${name.replaceAll("-", " ")}\n\nSample data, clock set to the example's time. Queries to the model: ${steps.filter((s) => s.type === "query").length}. Tools: ${tools.join(", ")}.\n\n${toMarkdown({ goal, model: DEFAULT_MODEL, steps })}`);
  console.log(`\n${n} ${name}: ${((Date.now() - started) / 1000).toFixed(0)} s\n  ${tools.join(" > ")}\n  shown: ${shown.map((s) => `${s.kind} ${s.title} ${new Date(s.start).toLocaleString("sv")} +${(s.end - s.start) / 60000}`).join(" | ") || "-"}\n  ${steps.at(-1).type}: ${steps.at(-1).text}`);
}
