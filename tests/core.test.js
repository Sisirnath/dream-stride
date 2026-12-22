import test from "node:test";
import assert from "node:assert/strict";
import { atClock, stamp, MIN, freeSlots, addDays, startOfDay } from "../src/time.js";
import { rankCards } from "../src/cards.js";
import { runTool, TOOLS } from "../src/tools.js";
import { runAgent, toMarkdown } from "../src/agent.js";
import { whatNow, trackPresence } from "../src/companion.js";
import { goalProgress, splitTime } from "../src/journal.js";
import { sampleCards, SAMPLE_GOALS } from "../src/sample.js";

const tue = new Date(2026, 11, 22).getTime();
const at = (h, d = 0) => atClock(addDays(tue, d), h);
const settings = {
  weeklyLimit: 20, principle: "Family first",
  job: { days: [1, 2, 3, 4, 5], start: "08:00", end: "16:30" },
  windows: [
    { days: [1, 2, 3, 4, 5], start: "06:00", end: "07:15" },
    { days: [1, 2, 3, 4, 5], start: "20:30", end: "21:30" },
    { days: [0, 6], start: "06:00", end: "10:30" },
  ],
  extras: [],
};
function makeCtx(over = {}) {
  const now = over.now ?? at("20:30");
  const ctx = {
    now, settings, goals: SAMPLE_GOALS, entries: [], busy: [], skip: [], suggestions: [],
    cards: sampleCards(now).map((c, i) => ({ ...c, ref: `c${i + 1}` })),
    suggest: async (s) => { ctx.suggestions.push(s); }, log: async (e) => { ctx.entries.push(e); }, ...over,
  };
  return ctx;
}

test("free time is windows minus calendar", () => {
  const slots = freeSlots(settings, [{ start: at("20:45"), end: at("21:00") }], tue, addDays(tue, 1));
  assert.deepEqual(slots.map((s) => [stamp(s.start).slice(11), stamp(s.end).slice(11)]), [["06:00", "07:15"], ["20:30", "20:45"], ["21:00", "21:30"]]);
});
test("weekends use the weekend window", () => {
  const [s] = freeSlots(settings, [], addDays(tue, 4), addDays(tue, 5));
  assert.equal((s.end - s.start) / MIN, 270);
});
test("done cards are never offered and near deadlines come first", () => {
  const found = rankCards(makeCtx().cards, { goals: SAMPLE_GOALS, now: at("20:30"), limit: 20 });
  assert.ok(!found.some((c) => c.list === "Done"));
  assert.match(found[0].name, /assignment/);
  assert.ok(found.some((c) => c.list === "Someday"));
});
test("suggest_card must fit free time, and says what would fit", async () => {
  const ctx = makeCtx();
  const base = { why: "x", card_id: "c1", goal_id: "g2", reason: "Due soon" };
  assert.match((await runTool("suggest_card", { ...base, start: stamp(at("20:30")), minutes: 90 }, ctx)).error, /Free that day: 2026-12-22T20:30 to 2026-12-22T21:30/);
  assert.equal((await runTool("suggest_card", { ...base, start: stamp(at("20:30")), minutes: 60 }, ctx)).shown_to_user, true);
  assert.equal(ctx.suggestions.length, 1);
  await runTool("suggest_card", { ...base, goal_id: "none", start: stamp(at("20:30")), minutes: 30 }, ctx);
  assert.equal(ctx.suggestions[1].goalId, "g2");
});
test("extra time only for near deadlines, outside the job, and never at night", async () => {
  const ctx = makeCtx();
  const go = (card_id, start, minutes) => runTool("suggest_extra_time", { why: "x", card_id, start: stamp(start), minutes, idea: "Shorter lunch", reason: "r" }, ctx);
  assert.match((await go("c5", at("12:00", 1), 30)).error, /isn't due within 7 days/);
  assert.match((await go("c1", at("10:00", 1), 30)).error, /during the user's job/);
  assert.match((await go("c1", at("22:30", 1), 60)).error, /sleep/);
  assert.equal((await go("c1", at("12:00", 1), 30)).shown_to_user, true);
});
test("log_work refuses overlap and the future", async () => {
  const ctx = makeCtx({ now: at("21:30") });
  const e = { why: "x", activity: "Wrote README", category: "producing", start: stamp(at("20:30")), end: stamp(at("21:15")), goal_id: "g2" };
  assert.equal((await runTool("log_work", e, ctx)).minutes, 45);
  assert.match((await runTool("log_work", e, ctx)).error, /overlaps/);
  assert.match((await runTool("log_work", { ...e, start: stamp(at("21:20")), end: stamp(at("22:20")) }, ctx)).error, /hasn't happened/);
  assert.deepEqual(splitTime(ctx.entries).split, [{ category: "producing", minutes: 45, percent: 100 }]);
  assert.equal(goalProgress(SAMPLE_GOALS, ctx.entries, ctx.now)[1].minutes, 45);
});
test("unknown tools and cards give errors the model can act on", async () => {
  assert.match((await runTool("nope", {}, makeCtx())).error, /Available: get_free_time/);
  assert.match((await runTool("suggest_card", { card_id: "zz" }, makeCtx())).error, /find_cards/);
  assert.ok(TOOLS.length >= 3 && TOOLS.every((t) => t.parameters.required.includes("why")));
});
test("the loop resends the whole conversation each time", async () => {
  const seen = [];
  const replies = [
    { role: "assistant", content: "", tool_calls: [{ function: { name: "list_goals", arguments: { why: "a" } } }] },
    { role: "assistant", content: "", tool_calls: [{ function: { name: "find_cards", arguments: { why: "b", search: "zebra" } } }] },
    { role: "assistant", content: "Nothing fits." },
  ];
  const run = await runAgent({ goal: "Go", ctx: makeCtx(), ask: async (_, { messages }) => { seen.push(messages); return replies.shift(); } });
  assert.deepEqual(seen.map((m) => m.length), [2, 4, 6]);
  assert.equal(run.answer, "Nothing fits.");
  assert.match(toMarkdown({ goal: "Go", model: "m", steps: run.steps }), /Tool error[\s\S]*zebra/);
});
test("a model that only writes its suggestion is reminded once", async () => {
  const replies = [{ role: "assistant", content: "Do the README." }, { role: "assistant", content: "Nothing fits." }];
  const run = await runAgent({ goal: "Go", mustSuggest: true, ctx: makeCtx(), ask: async () => replies.shift() });
  assert.deepEqual(run.steps.map((s) => s.type), ["query", "reminder", "query", "final"]);
});
test("when a deadline can't be made, code says so and the model is held to it", async () => {
  const call = (name, args) => ({ role: "assistant", content: "", tool_calls: [{ function: { name, arguments: { why: "x", card_id: "c1", reason: "r", ...args } } }] });
  const replies = [
    call("suggest_card", { start: stamp(at("20:30")), minutes: 60, goal_id: "g2", work_left_minutes: 600 }), call("suggest_extra_time", { start: stamp(at("12:00", 1)), minutes: 90, idea: "Long lunch" }), { role: "assistant", content: "Done." },
    call("suggest_extra_time", { start: stamp(at("12:00", 1)), minutes: 30, idea: "Shorter lunch" }), { role: "assistant", content: "Two ideas." }];
  const ctx = makeCtx();
  const run = await runAgent({ goal: "Go", mustSuggest: true, ctx, ask: async () => replies.shift() });
  assert.equal(run.steps.filter((s) => s.type === "reminder").length, 1);
  assert.match(run.steps.find((s) => s.result?.error).result.error, /minutes set to 30.*Nothing was shown/);
  assert.deepEqual(ctx.suggestions.map((s) => s.kind), ["card", "extra"]);
  assert.match(ctx.suggestions[1].reason, /^About 10 h of work is left, and you have .* free before the deadline\. This adds 30 min\.$/);
});
test("the companion speaks up at the right moments, once", () => {
  const s = { settings, busy: [], entries: [], asked: {}, active: null };
  const slot = whatNow({ ...s, now: at("20:31") });
  assert.equal(slot.type, "suggest");
  assert.equal(whatNow({ ...s, now: at("20:31"), asked: { [slot.key]: true } }), null);
  assert.equal(whatNow({ ...s, now: at("12:00") }), null);
  assert.equal(whatNow({ ...s, now: at("21:31") }).type, "checkin");
  assert.equal(whatNow({ ...s, now: at("21:31"), active: { start: at("20:30"), end: at("21:30") } }).type, "outcome");
  const done = [{ start: at("20:30"), end: at("21:30"), category: "producing" }];
  assert.equal(whatNow({ ...s, now: at("21:31"), entries: done }).type, "review");
});
test("long computer time outside own time is asked about once, and job time isn't", () => {
  let presence = [];
  for (let t = at("15:00"); t <= at("17:30"); t += MIN) presence = trackPresence(presence, t, 0);
  const s = { settings, busy: [], entries: [], asked: {}, active: null, presence };
  const ask = whatNow({ ...s, now: at("17:30") });
  assert.equal(ask.type, "presence");
  assert.equal(stamp(ask.slot.start).slice(11), "16:30");
  assert.equal(whatNow({ ...s, now: at("17:30"), asked: { [ask.key]: true } }), null);
  assert.equal(whatNow({ ...s, now: at("17:00"), presence: [{ start: at("15:00"), end: at("17:00") }] }), null);
  assert.equal(trackPresence([], at("12:00"), 600).length, 0);
});
test("at the weekly limit Dream Stride stops suggesting, and refuses extra time", async () => {
  const entries = [{ start: at("00:00", -1), end: at("20:00", -1), category: "producing" }];
  const s = { settings, busy: [], entries, asked: {}, active: null, goals: [] };
  const first = whatNow({ ...s, now: at("20:31") });
  assert.equal(first.type, "balance");
  assert.equal(whatNow({ ...s, now: at("20:31"), asked: { [first.key]: true } }), null);
  const r = await runTool("suggest_extra_time", { why: "x", card_id: "c1", start: stamp(at("12:00", 1)), minutes: 30 }, makeCtx({ entries }));
  assert.match(r.error, /20 of 20 .*Family first/);
});
test("own time can't be sold as extra time", async () => {
  const r = await runTool("suggest_extra_time", { why: "x", card_id: "c1", start: stamp(at("06:00", 1)), minutes: 60 }, makeCtx());
  assert.match(r.error, /already in the user's own time/);
});
