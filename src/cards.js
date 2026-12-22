// Picks which Trello cards are worth looking at. Code does the filtering and sorting, so the model
// only has to choose between a few good candidates. Pure logic.

import { DAY, startOfDay } from "./time.js";

/** Lists that mean "finished". Cards there are never suggested, and finished cards are moved there. */
export const isDoneList = (name) => /^(done|closed|finished|complete[d]?)$/i.test(name.trim());

const LIST_SCORE = [
  [/this week|today|doing|in progress/i, 40],
  [/litmus|next/i, 20],
  [/inbox|to ?do/i, 15],
  [/later|backlog/i, 10],
  [/someday|parked/i, 0],
  [/waiting/i, -20], // someone else has to act first
];

const words = (s) => new Set((s || "").toLowerCase().match(/[\p{L}\d]{4,}/gu) || []);

export function daysLeft(card, now) {
  return card.due ? Math.round((startOfDay(card.due) - startOfDay(now)) / DAY) : null;
}

/** The goal that shares the most words with a card, or null. */
export function matchGoal(card, goals) {
  const text = words(`${card.name} ${card.board} ${(card.labels || []).join(" ")}`);
  const [best] = goals.map((goal) => ({ goal, n: [...words(`${goal.title} ${goal.keywords || ""}`)].filter((w) => text.has(w)).length })).sort((a, b) => b.n - a.n);
  return best?.n ? best.goal : null;
}

export function scoreCard(card, goals, now) {
  let score = LIST_SCORE.find(([re]) => re.test(card.list))?.[1] ?? 10;
  const left = daysLeft(card, now);
  if (left !== null) score += left < 0 ? 35 : left <= 2 ? 50 : left <= 7 ? 30 : left <= 30 ? 10 : 0;
  if (matchGoal(card, goals)) score += 25;
  return score;
}

/** The best open cards. With a search, only cards that contain every word of it. */
export function rankCards(cards, { goals = [], now, search = "", limit = 8, skip = [] }) {
  const terms = search.toLowerCase().split(/\s+/).filter(Boolean);
  return cards
    .filter((c) => !isDoneList(c.list) && !skip.includes(c.id))
    .filter((c) => terms.every((t) => `${c.name} ${c.board} ${c.list} ${(c.labels || []).join(" ")}`.toLowerCase().includes(t)))
    .map((c) => ({ ...c, score: scoreCard(c, goals, now) }))
    .sort((a, b) => b.score - a.score || (a.due || Infinity) - (b.due || Infinity))
    .slice(0, limit);
}
