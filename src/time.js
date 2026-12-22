// Free time: the windows you chose, plus extra time you accepted, minus calendar events. Pure logic.

export const MIN = 60_000;
export const DAY = 24 * 60 * MIN;
const pad = (n) => String(n).padStart(2, "0");

/** Local time as "2026-12-22T20:30". Short, and the same format goes to and from the model. */
export function stamp(t) {
  const d = new Date(t);
  return `${dateKey(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
export function dateKey(t) {
  const d = new Date(t);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
export const weekday = (t) => new Date(t).toLocaleDateString("en-US", { weekday: "short" });
export const startOfDay = (t) => new Date(t).setHours(0, 0, 0, 0);
export const addDays = (t, n) => { const d = new Date(t); d.setDate(d.getDate() + n); return d.getTime(); };

export function atClock(day, hhmm) {
  const [h, m] = hhmm.split(":").map(Number);
  return new Date(day).setHours(h, m, 0, 0);
}

/** Joins overlapping blocks. */
export function merge(blocks) {
  const out = [];
  for (const b of [...blocks].sort((a, c) => a.start - c.start)) {
    const last = out.at(-1);
    if (last && b.start <= last.end) last.end = Math.max(last.end, b.end);
    else out.push({ start: b.start, end: b.end });
  }
  return out;
}

/** Parts of `blocks` that no `busy` block covers. */
export function subtract(blocks, busy) {
  const holes = merge(busy);
  return blocks.flatMap((b) => {
    const parts = [];
    let cursor = b.start;
    for (const h of holes) {
      if (h.end <= cursor || h.start >= b.end) continue;
      if (h.start > cursor) parts.push({ start: cursor, end: h.start });
      cursor = h.end;
    }
    if (cursor < b.end) parts.push({ start: cursor, end: b.end });
    return parts;
  });
}

/** Your own-time windows between two moments, before the calendar is taken into account. */
export function windowsBetween({ windows, extras = [] }, from, to) {
  const blocks = extras.map(({ start, end }) => ({ start, end }));
  for (let day = startOfDay(from); day < to; day = addDays(day, 1)) {
    for (const w of windows) {
      if (w.days.includes(new Date(day).getDay())) blocks.push({ start: atClock(day, w.start), end: atClock(day, w.end) });
    }
  }
  return merge(blocks)
    .map((b) => ({ start: Math.max(b.start, from), end: Math.min(b.end, to) }))
    .filter((b) => b.end > b.start);
}

/** Free slots of at least `minMinutes`. */
export function freeSlots(settings, busy, from, to, minMinutes = 15) {
  return subtract(windowsBetween(settings, from, to), busy).filter((s) => s.end - s.start >= minMinutes * MIN);
}

/** The day-job hours, which Dream Stride never plans into without asking. */
export function jobBlocks({ job }, from, to) {
  if (!job?.days?.length) return [];
  return windowsBetween({ windows: [job] }, from, to);
}
