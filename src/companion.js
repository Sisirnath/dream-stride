// Decides when Dream Stride should speak up. Pure logic, checked twice a minute by main.js.

import { MIN, freeSlots, startOfDay, addDays, subtract, windowsBetween, jobBlocks } from "./time.js";
import { weekBalance } from "./journal.js";

/** The free slot happening right now, if there are at least 10 minutes left of it. */
export function currentSlot({ settings, busy, now }) {
  return freeSlots(settings, busy, startOfDay(now), addDays(startOfDay(now), 1), 10)
    .find((s) => s.start <= now && s.end - now >= 10 * MIN) || null;
}

/** Own time today that is over but not in the log. */
export function unlogged({ settings, busy, entries, now }) {
  const past = freeSlots(settings, busy, startOfDay(now), now, 1);
  return subtract(past, entries).filter((s) => s.end - s.start >= 15 * MIN);
}

/**
 * Returns null, or what to do now:
 *   { type: "suggest", slot }  a free slot is running and nothing is planned for it
 *   { type: "outcome" }        the accepted time is up: did you work on it?
 *   { type: "checkin", slot }  a window ended without anything logged: what did you do?
 *   { type: "review" }         the last window of the day is over
 *   { type: "balance" }        this week's project hours reached the limit you set
 *   { type: "presence", slot } you've been at the computer for a while outside your own time: count it?
 * `asked` maps keys to true, so each question comes once.
 */
export function whatNow(state) {
  const { now, active, asked, settings, busy, entries } = state;
  if (active) return now >= active.end && !asked[`outcome:${active.start}`] ? { type: "outcome", key: `outcome:${active.start}` } : null;

  const balance = weekBalance(entries, state.goals || [], settings, now);
  if (balance.over && !asked[`balance:${balance.weekStart}`]) return { type: "balance", key: `balance:${balance.weekStart}` };

  const day = freeSlots(settings, busy, startOfDay(now), addDays(startOfDay(now), 1), 10);
  const slot = currentSlot(state);
  if (slot) {
    const key = `suggest:${slot.start}`;
    return asked[key] || balance.over ? null : { type: "suggest", slot: { start: now, end: slot.end }, key };
  }
  const over = unlogged(state).filter((s) => now - s.end < 3 * 60 * MIN).at(-1);
  if (over && !asked[`checkin:${over.start}`]) return { type: "checkin", slot: over, key: `checkin:${over.start}` };

  const last = day.at(-1);
  const today = entries.some((e) => e.start >= startOfDay(now));
  if (last && now >= last.end && today && !asked[`review:${startOfDay(now)}`]) return { type: "review", key: `review:${startOfDay(now)}` };

  const extra = uncounted(state);
  if (extra && !asked[`presence:${extra.start}`]) return { type: "presence", slot: extra, key: `presence:${extra.start}` };
  return null;
}

/** Notes that someone is at the computer. Only start and end times are kept, never apps, windows or keys. */
export function trackPresence(sessions, now, idleSeconds) {
  if (idleSeconds > 120) return sessions;
  const last = sessions.at(-1);
  if (last && now - last.end < 10 * MIN && now >= last.end) last.end = now;
  else sessions.push({ start: now, end: now });
  return sessions.filter((s) => s.end > now - 2 * 24 * 60 * MIN);
}

/** Long computer time outside your own windows and your job that isn't in the log: 45 minutes or more. */
export function uncounted({ settings, entries, plan = [], presence = [], now }) {
  const from = now - 12 * 60 * MIN;
  const known = [...windowsBetween(settings, from, now), ...jobBlocks(settings, from, now), ...entries, ...plan.filter((p) => p.status !== "cancelled")];
  return subtract(presence, known).filter((s) => s.end - s.start >= 45 * MIN && now - s.end < 60 * MIN).at(-1) || null;
}
