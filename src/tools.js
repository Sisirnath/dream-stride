// The agent's tools. Each does something a language model can't do alone: read the calendar and Trello,
// work out free time, add up logged time, or put a suggestion on the screen.
//
//   tool = { name, description, parameters (JSON Schema), run(args, ctx) }
//   ctx  = { now, settings, goals, entries, busy, cards, skip, suggest(s), log(e) }
//
// No tool writes to Trello or Google Calendar. Tools only suggest. You decide with a button.
// Problems come back as { error }, worded so the model knows what to do next.

import { MIN, DAY, stamp, dateKey, weekday, startOfDay, addDays, freeSlots, subtract } from "./time.js";
import { CATEGORIES, splitTime, goalProgress, weekBalance } from "./journal.js";
import { rankCards, daysLeft, matchGoal } from "./cards.js";

class ToolError extends Error {}

const str = (description) => ({ type: "string", description });
const WHY = str("One short sentence for the user: why you call this tool now.");
const FROM = str("First day, YYYY-MM-DD.");
const TO = str("Last day, YYYY-MM-DD, included.");
const object = (properties, required) => ({ type: "object", properties: { why: WHY, ...properties }, required: ["why", ...required] });

function day(value, name) {
  const t = /^\d{4}-\d{2}-\d{2}$/.test(value ?? "") ? new Date(`${value}T00:00`).getTime() : NaN;
  if (!Number.isFinite(t) || dateKey(t) !== value) throw new ToolError(`${name} must be a real date written YYYY-MM-DD, but got "${value}".`);
  return t;
}
function range(a) {
  const from = day(a.from_date, "from_date");
  const to = addDays(day(a.to_date, "to_date"), 1);
  if (to <= from) throw new ToolError("to_date is before from_date. Swap them and call the tool again.");
  if (to - from > 93 * DAY) throw new ToolError("That range is longer than three months. Ask for a shorter one.");
  return { from, to };
}
function moment(value, name) {
  const t = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(value ?? "") ? new Date(String(value).slice(0, 16)).getTime() : NaN;
  if (!Number.isFinite(t)) throw new ToolError(`${name} must be a local date and time like 2026-12-22T20:30, but got "${value}".`);
  return t;
}
function minutes(value) {
  const n = Number(value);
  if (!Number.isInteger(n) || n < 10 || n > 300) throw new ToolError(`minutes must be a whole number from 10 to 300, but got "${value}".`);
  return n;
}
function findCard(ctx, id) {
  const card = ctx.cards.find((c) => c.ref === String(id ?? "").trim());
  if (!card) throw new ToolError(`There is no open card "${id}". Call find_cards and copy a card_id from its result.`);
  return card;
}
function findGoal(ctx, id) {
  if (!id || id === "none") return null;
  const goal = ctx.goals.find((g) => g.id === id);
  if (!goal) throw new ToolError(`There is no goal "${id}". Use a goal_id from list_goals, or "none".`);
  return goal;
}
const slot = (s) => ({ day: weekday(s.start), start: stamp(s.start), end: stamp(s.end), minutes: Math.round((s.end - s.start) / MIN) });

const hm = (m) => [m >= 60 && `${Math.floor(m / 60)} h`, (m % 60 || !m) && `${m % 60} min`].filter(Boolean).join(" ");

export const TOOLS = [
  {
    name: "get_free_time",
    description: "Returns the user's free slots between two dates: their own-time windows minus calendar events. Never guess free time.",
    parameters: object({ from_date: FROM, to_date: TO }, ["from_date", "to_date"]),
    run(a, ctx) {
      const { from, to } = range(a);
      if (to <= ctx.now) throw new ToolError(`Those dates are in the past. Today is ${dateKey(ctx.now)}.`);
      if (to > ctx.now + 60 * DAY) throw new ToolError("The calendar is only loaded for the next 60 days. Ask for earlier dates.");
      const slots = freeSlots(ctx.settings, ctx.busy, Math.max(from, ctx.now), to);
      if (!slots.length) return { slots: [], total_minutes: 0, note: "No free time in these dates. Try later dates." };
      return { total_minutes: slots.reduce((n, s) => n + Math.round((s.end - s.start) / MIN), 0), slots: slots.slice(0, 14).map(slot) };
    },
  },
  {
    name: "list_goals",
    description: "Returns the user's goals for work, side gig and health, with the hours already spent on each. Read them before you suggest anything.",
    parameters: object({}, []),
    run(_, ctx) {
      if (!ctx.goals.length) return { goals: [], note: "The user hasn't added goals yet. Choose by deadline and list instead." };
      return { goals: goalProgress(ctx.goals, ctx.entries, ctx.now).map((g) => ({ goal_id: g.id, area: g.area, goal: g.title, period: g.period, hours_spent: Math.round(g.minutes / 6) / 10 })) };
    },
  },
  {
    name: "check_balance",
    description: "Returns this week's project hours against the user's own weekly limit, and the principle they set, such as family first. Call it before you suggest extra time, and when you review a day or week.",
    parameters: object({}, []),
    run(_, ctx) {
      const b = weekBalance(ctx.entries, ctx.goals, ctx.settings, ctx.now);
      return { project_hours_this_week: b.hours, weekly_limit_hours: b.limit || "none", limit_reached: b.over, ...(b.principle ? { their_principle: b.principle } : {}) };
    },
  },
  {
    name: "find_cards",
    description: "Returns the best open Trello cards, already sorted by deadline, list and goals, with the free minutes left before each deadline. Finished cards are left out. Use search only if the user named a topic.",
    parameters: object({ search: str("Optional words the card must contain.") }, []),
    run(a, ctx) {
      const found = rankCards(ctx.cards, { goals: ctx.goals, now: ctx.now, search: a.search || "", skip: ctx.skip });
      if (!found.length) {
        throw new ToolError(a.search ? `No open card contains "${a.search}". Try one shorter word, or leave search empty.` : "There are no open cards left to suggest. Ask the user what they want to work on.");
      }
      return { cards: found.map((c) => ({ card_id: c.ref, name: c.name, board: c.board, list: c.list, ...(c.due ? { due: dateKey(c.due), days_left: daysLeft(c, ctx.now), free_minutes_before_due: freeBefore(ctx, c.due) } : {}), ...(c.desc ? { notes: c.desc.slice(0, 160) } : {}) })) };
    },
  },
  {
    name: "suggest_card",
    description: "Shows the user one card to work on in a free slot. They accept or decline it. The time must be inside a slot from get_free_time.",
    parameters: object({
      card_id: str("From find_cards."),
      start: str("Local start time, for example 2026-12-22T20:30."),
      minutes: { type: "integer", description: "How long to work on it, 10 to 300. Use the whole slot unless the card clearly needs less." },
      work_left_minutes: { type: "integer", description: "Minutes of work the card's notes say are left, for example 180 for 3 hours. 0 if the notes don't say." },
      goal_id: str('The goal this helps, from list_goals, or "none".'),
      reason: str("One sentence to the user: why this card, now. Mention the deadline or goal."),
    }, ["card_id", "start", "minutes", "work_left_minutes", "goal_id", "reason"]),
    async run(a, ctx) {
      const card = findCard(ctx, a.card_id);
      const goal = findGoal(ctx, a.goal_id) || matchGoal(card, ctx.goals);
      const length = minutes(a.minutes);
      const start = moment(a.start, "start");
      const end = start + length * MIN;
      if (start < ctx.now - 5 * MIN) throw new ToolError(`${a.start} is in the past. It is now ${stamp(ctx.now)}.`);
      const slots = freeSlots(ctx.settings, ctx.busy, startOfDay(start), addDays(startOfDay(start), 1), 1);
      if (!slots.some((s) => s.start <= start && s.end >= end)) {
        const near = slots.filter((s) => s.end > ctx.now).map((s) => `${stamp(s.start)} to ${stamp(s.end)}`).join(", ");
        throw new ToolError(`${a.start} for ${length} minutes doesn't fit the user's free time. ${near ? `Free that day: ${near}.` : "Nothing is free that day. Call get_free_time for other days."}`);
      }
      const b = weekBalance(ctx.entries, ctx.goals, ctx.settings, ctx.now);
      const left = daysLeft(card, ctx.now);
      const free = freeBefore(ctx, card.due);
      const work = Number(a.work_left_minutes) || 0;
      const short = left !== null && left <= 7 && !b.over && work > free;
      // Small models get sums wrong, so when time is short the user reads these numbers, not the model's sentence.
      const facts = `About ${hm(work)} of work is left, and you have ${hm(free)} free before the deadline.`;
      if (short) ctx.short = { cardId: card.id, facts };
      await ctx.suggest({ kind: "card", cardId: card.id, title: card.name, board: card.board, list: card.list, url: card.url, due: card.due, start, end, goalId: goal?.id || null, reason: short ? facts : String(a.reason || "").slice(0, 300) });
      return { shown_to_user: true, card: card.name, start: stamp(start), end: stamp(end), ...(b.over ? { tell_the_user: `They are at ${b.hours} of ${b.limit} project hours this week${b.principle ? ` and said "${b.principle}"` : ""}. Mention it, and don't propose any extra time.` } : {}), ...(short ? { time_is_short: `${facts} Call suggest_extra_time now.` } : {}) };
    },
  },
  {
    name: "suggest_extra_time",
    description: "Proposes extra time outside the normal windows, such as a shorter lunch, an earlier start or a later evening. Only for a card due within 7 days, when free time is too short. The user must approve it.",
    parameters: object({
      card_id: str("The card with the near deadline, from find_cards."),
      start: str("Local start time, for example 2026-12-23T12:00."),
      minutes: { type: "integer", description: "10 to 90." },
      idea: str('What changes, in a few words, for example "Shorter lunch on Wednesday".'),
      reason: str("One sentence to the user: why it's needed."),
    }, ["card_id", "start", "minutes", "idea", "reason"]),
    async run(a, ctx) {
      const b = weekBalance(ctx.entries, ctx.goals, ctx.settings, ctx.now);
      if (b.over) throw new ToolError(`The user has reached their limit: ${b.hours} of ${b.limit} project hours this week${b.principle ? `, and they said "${b.principle}"` : ""}. Don't add time. Tell them what could move or be dropped instead.`);
      const card = findCard(ctx, a.card_id);
      const left = daysLeft(card, ctx.now);
      if (left === null || left > 7) throw new ToolError(`"${card.name}" isn't due within 7 days, so extra time isn't needed. Use suggest_card with normal free time.`);
      const length = minutes(a.minutes);
      if (length > 90) throw new ToolError("Extra time is limited to 90 minutes at once. Ask for less.");
      const start = moment(a.start, "start");
      const end = start + length * MIN;
      if (start < ctx.now) throw new ToolError(`${a.start} is in the past. It is now ${stamp(ctx.now)}.`);
      const hour = new Date(start).getHours() + new Date(start).getMinutes() / 60;
      if (hour < 5 || hour + length / 60 > 23) throw new ToolError("Protect the user's sleep: extra time must be between 05:00 and 23:00.");
      const block = [{ start, end }];
      if (subtract(block, ctx.busy).reduce((n, s) => n + s.end - s.start, 0) < end - start) throw new ToolError("That overlaps something on the calendar. Pick another time.");
      if (freeSlots(ctx.settings, [], start, end, 1).length) throw new ToolError(`${a.start} is already in the user's own time, so it isn't extra. Pick a time outside it, such as 12:00 on a workday for a shorter lunch, or right after an evening slot.`);
      const { job } = ctx.settings;
      const inJob = job.days.includes(new Date(start).getDay()) && hour + length / 60 > toHour(job.start) && hour < toHour(job.end);
      if (inJob && (hour < 11.5 || hour + length / 60 > 13.5 || length > 30)) {
        throw new ToolError(`That is during the user's job (${job.start} to ${job.end}). Only lunch can be used there: at most 30 minutes, between 11:30 and 13:30. Try again with minutes set to 30.`);
      }
      const reason = ctx.short?.cardId === card.id ? `${ctx.short.facts} This adds ${hm(length)}.` : String(a.reason || "").slice(0, 300);
      await ctx.suggest({ kind: "extra", cardId: card.id, title: card.name, board: card.board, list: card.list, url: card.url, due: card.due, start, end, goalId: matchGoal(card, ctx.goals)?.id || null, idea: String(a.idea || "").slice(0, 80), reason });
      return { shown_to_user: true, idea: a.idea, start: stamp(start), end: stamp(end), reason_shown: reason };
    },
  },
  {
    name: "log_work",
    description: "Saves one thing the user says they did in their time log. Call it once per activity. Never log something the user didn't mention.",
    parameters: object({
      activity: str("What they did, in their own words."),
      category: { type: "string", enum: Object.keys(CATEGORIES), description: Object.entries(CATEGORIES).map(([k, v]) => `${k} = ${v}`).join("; ") },
      start: str("Local start time, for example 2026-12-22T20:30."),
      end: str("Local end time."),
      goal_id: str('The goal it helped, from list_goals, or "none".'),
    }, ["activity", "category", "start", "end", "goal_id"]),
    async run(a, ctx) {
      const activity = String(a.activity ?? "").trim().slice(0, 200);
      if (!activity) throw new ToolError("activity is empty. Say what the user did in a few words.");
      if (!Object.hasOwn(CATEGORIES, a.category)) throw new ToolError(`category must be one of ${Object.keys(CATEGORIES).join(", ")}.`);
      const goal = findGoal(ctx, a.goal_id);
      const start = moment(a.start, "start");
      const end = moment(a.end, "end");
      if (end <= start) throw new ToolError("end must be later than start.");
      if (end > ctx.now + MIN) throw new ToolError(`${a.end} hasn't happened yet. It is now ${stamp(ctx.now)}.`);
      if (end - start > 12 * 60 * MIN) throw new ToolError("One activity can't be longer than 12 hours. Check the start and end.");
      const clash = ctx.entries.find((e) => e.start < end && e.end > start);
      if (clash) throw new ToolError(`That overlaps "${clash.activity}", already logged ${stamp(clash.start)} to ${stamp(clash.end)}. Log around it.`);
      await ctx.log({ activity, category: a.category, start, end, goalId: goal?.id || null });
      return { logged: true, activity, category: a.category, minutes: Math.round((end - start) / MIN) };
    },
  },
  {
    name: "summarize_time",
    description: "Adds up logged time between two dates by type of work and by goal. Use it for every question about where time went. Never add it up yourself.",
    parameters: object({ from_date: FROM, to_date: TO }, ["from_date", "to_date"]),
    run(a, ctx) {
      const { from, to } = range(a);
      const entries = ctx.entries.filter((e) => e.start >= from && e.start < to);
      if (!entries.length) return { total_minutes: 0, note: "Nothing is logged in these dates. Say so, and don't estimate." };
      const free = windowTotal(ctx, from, Math.min(to, ctx.now));
      return {
        ...splitTime(entries),
        own_time_in_these_dates_so_far_minutes: free,
        by_goal: ctx.goals.map((g) => ({ goal: g.title, minutes: Math.round(entries.filter((e) => e.goalId === g.id).reduce((n, e) => n + (e.end - e.start) / MIN, 0)) })),
        activities: entries.slice(-20).map((e) => ({ activity: e.activity, category: e.category, ...slot(e) })),
      };
    },
  },
];

const freeBefore = (ctx, due) => (due > ctx.now ? windowTotal(ctx, ctx.now, Math.min(due, ctx.now + 60 * DAY)) : 0);
const toHour = (hhmm) => { const [h, m] = hhmm.split(":").map(Number); return h + m / 60; };
const windowTotal = (ctx, from, to) => (to > from ? Math.round(freeSlots(ctx.settings, ctx.busy, from, to, 1).reduce((n, s) => n + (s.end - s.start) / MIN, 0)) : 0);

/** Runs one tool call. Always returns a plain object: the result, or { error }. */
export async function runTool(name, args, ctx) {
  const tool = TOOLS.find((t) => t.name === name);
  if (!tool) return { error: `There is no tool called "${name}". Available: ${TOOLS.map((t) => t.name).join(", ")}.` };
  try {
    return await tool.run(args || {}, ctx);
  } catch (e) {
    if (e instanceof ToolError) return { error: name.startsWith("suggest_") ? `${e.message} Nothing was shown to the user.` : e.message };
    return { error: `${name} failed: ${e.message}. Tell the user. Don't invent a result.` };
  }
}
