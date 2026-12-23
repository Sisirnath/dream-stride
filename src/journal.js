// The time log, and what it adds up to. Pure logic.

import { MIN } from "./time.js";

export const CATEGORIES = {
  producing: "making something: writing, coding, designing, building",
  reasoning: "thinking: planning, deciding, solving a problem, reviewing",
  researching: "looking for information: searching, comparing, exploring",
  reading: "reading or watching to learn: documents, books, lectures",
  health: "training, walking, stretching, recovery",
  other: "anything else: errands, admin, family, breaks",
};

export const AREAS = { work: "Profession", side: "Side gig", family: "Family", health: "Health" };

const mins = (e) => (e.end - e.start) / MIN;

/** Minutes and share per type of work. */
export function splitTime(entries) {
  const totals = {};
  for (const e of entries) totals[e.category] = (totals[e.category] || 0) + mins(e);
  const total = Object.values(totals).reduce((a, b) => a + b, 0);
  return {
    total_minutes: Math.round(total),
    split: Object.entries(totals)
      .map(([category, m]) => ({ category, minutes: Math.round(m), percent: Math.round((m / total) * 100) }))
      .sort((a, b) => b.minutes - a.minutes),
  };
}

/** Each goal with the time logged towards it since the start of its month or quarter. */
export function goalProgress(goals, entries, now) {
  const d = new Date(now);
  const month = new Date(d.getFullYear(), d.getMonth(), 1).getTime();
  const quarter = new Date(d.getFullYear(), Math.floor(d.getMonth() / 3) * 3, 1).getTime();
  return goals.map((g) => {
    const since = g.period === "month" ? month : quarter;
    const minutes = entries.filter((e) => e.goalId === g.id && e.start >= since).reduce((a, e) => a + mins(e), 0);
    return { ...g, minutes: Math.round(minutes) };
  });
}

/** Hours on projects since Monday, against the limit you set. Family, health and "other" don't count as work. */
export function weekBalance(entries, goals, { weeklyLimit, principle }, now) {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  const ownGoals = new Set(goals.filter((g) => ["family", "health"].includes(g.area)).map((g) => g.id));
  const minutes = entries
    .filter((e) => e.start >= d.getTime() && !["health", "other"].includes(e.category) && !ownGoals.has(e.goalId))
    .reduce((n, e) => n + mins(e), 0);
  return { weekStart: d.getTime(), hours: Math.round(minutes / 6) / 10, limit: weeklyLimit, over: weeklyLimit > 0 && minutes >= weeklyLimit * 60, principle: principle || "" };
}
