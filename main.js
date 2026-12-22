// Dream Stride's main process: window, menu bar icon, timer, and every action the window can ask for.
// The window itself has no access to files, keys or the network.

import { app, BrowserWindow, Menu, Tray, Notification, ipcMain, nativeImage, safeStorage, session, shell, clipboard, powerMonitor } from "electron";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";
import { openStore } from "./src/store.js";
import { Trello, TrelloLogin, keyLogin, TRELLO_CALLBACK } from "./src/trello.js";
import { GoogleCalendar, signIn } from "./src/google.js";
import { ensureModel, stopModel, transcribe, voiceReady } from "./src/local.js";
import { runAgent, toMarkdown, GOALS } from "./src/agent.js";
import { MIN, DAY, startOfDay, addDays, freeSlots } from "./src/time.js";
import { currentSlot, unlogged, whatNow, trackPresence } from "./src/companion.js";
import { AREAS, CATEGORIES, goalProgress, splitTime, weekBalance } from "./src/journal.js";
import { isDoneList } from "./src/cards.js";
import { SAMPLE_GOALS, sampleCards, sampleEvents } from "./src/sample.js";

const here = dirname(fileURLToPath(import.meta.url));
if (process.env.DREAM_STRIDE_DATA) app.setPath("userData", process.env.DREAM_STRIDE_DATA);
// For demos: DREAM_STRIDE_NOW=2026-12-22T20:31 starts the clock there. It only works with the sample data.
const demoShift = process.env.DREAM_STRIDE_NOW ? new Date(process.env.DREAM_STRIDE_NOW).getTime() - Date.now() : 0;

let store, win, tray, quitting = false;
let cards = [], calendarBusy = [], fetchedAt = 0, google = null;
let suggestions = [], skip = [], run = null, problem = "", prompt = null, model = { ok: false, message: "Starting the local AI…" };

const live = () => Boolean(store.secret("trelloRefresh") || (store.secret("trelloKey") && store.secret("trelloToken")));
const signedIn = () => Boolean(store.secret("googleRefresh"));
const now = () => Date.now() + (live() || signedIn() ? 0 : demoShift);
let trelloLogin = null;
const saveTrello = (trelloRefresh) => store.setSecrets({ trelloRefresh });
const trello = () => new Trello(trelloLogin ??= store.secret("trelloRefresh")
  ? new TrelloLogin({ clientId: store.secret("trelloId"), clientSecret: store.secret("trelloSecret"), refreshToken: store.secret("trelloRefresh"), save: saveTrello })
  : keyLogin(store.secret("trelloKey"), store.secret("trelloToken")));
const goals = () => (store.data.goals.length || live() ? store.data.goals : SAMPLE_GOALS);
const planned = () => store.data.plan.filter((p) => p.status === "planned");
const busy = () => [...calendarBusy, ...planned().map(({ start, end }) => ({ start, end }))];
const active = () => planned().filter((p) => p.start <= now()).sort((a, b) => a.start - b.start)[0] || null;

async function refresh(force = false) {
  if (!force && Date.now() - fetchedAt < 5 * MIN) return;
  const t = now();
  if (signedIn()) {
    google ??= new GoogleCalendar({ clientId: store.secret("googleId"), clientSecret: store.secret("googleSecret"), refreshToken: store.secret("googleRefresh") });
    calendarBusy = await google.busy(startOfDay(t) - 30 * DAY, startOfDay(t) + 60 * DAY);
  } else calendarBusy = live() ? [] : sampleEvents(t);
  if (live()) cards = await trello().openCards();
  else if (!cards.length) cards = sampleCards(t);
  cards = cards.map((c, i) => ({ ...c, ref: `c${i + 1}` })); // short ids are easier for a small model to copy
  fetchedAt = Date.now();
}

function view() {
  const t = now();
  const { settings, entries, plan } = store.data;
  const base = { settings, busy: busy(), entries, now: t };
  const today = entries.filter((e) => e.start >= startOfDay(t));
  return {
    now: t, settings, sample: !live(), google: signedIn(), trello: live(), trelloCallback: TRELLO_CALLBACK, model, voice: voiceReady(), problem, prompt,
    areas: AREAS, categories: Object.keys(CATEGORIES),
    goals: goalProgress(goals(), entries, t), ownGoals: store.data.goals,
    slot: currentSlot(base),
    next: freeSlots(settings, base.busy, t, addDays(startOfDay(t), 8), 10)[0] || null,
    active: active(), planned: plan.filter((p) => p.status === "planned" && p.start > t).sort((a, b) => a.start - b.start),
    balance: weekBalance(entries, goals(), settings, t),
    unlogged: unlogged(base), entries: [...today].sort((a, b) => a.start - b.start), split: splitTime(today),
    suggestions, run, cardCount: cards.filter((c) => !isDoneList(c.list)).length,
  };
}
const push = () => {
  if (win && !win.isDestroyed()) win.webContents.send("state", view());
  tray?.setToolTip(active() ? `Dream Stride: ${active().title}` : "Dream Stride");
};

let stopRun = null;
async function agent(kind, goal) {
  stopRun?.abort();
  const controller = (stopRun = new AbortController());
  const mine = (run = { kind, goal, steps: [], busy: true, model: store.data.settings.model });
  problem = "";
  if (kind === "suggest") suggestions = [];
  push();
  const before = store.data.entries.length;
  try {
    await refresh();
    if (!model.ok) model = await ensureModel(store.data.settings.model);
    if (!model.ok) throw new Error(model.message);
    const ctx = {
      now: now(), settings: store.data.settings, goals: goals(), entries: store.data.entries, busy: busy(), cards, skip,
      suggest: async (s) => {
        if (controller.signal.aborted) return;
        suggestions = [...suggestions.filter((x) => x.kind !== s.kind), { ...s, id: randomUUID() }];
      },
      log: async (e) => {
        if (controller.signal.aborted) return;
        store.data.entries.push({ ...e, id: randomUUID() });
        store.save();
      },
    };
    await runAgent({ goal, ctx, mustSuggest: kind === "suggest", model: mine.model, signal: controller.signal, onStep: (s) => { mine.steps.push(s); push(); } });
  } catch (e) {
    if (mine !== run) return 0; // a newer run took over
    mine.steps.push({ type: "stopped", text: controller.signal.aborted ? "You stopped this run." : e.message });
    if (!controller.signal.aborted) problem = e.message;
  } finally {
    mine.busy = false;
    push();
  }
  return store.data.entries.length - before;
}

/** Saves time directly when the agent couldn't, so your words are never lost. */
async function logPeriod(from, to, note, fallbackGoal = null) {
  if (to - from < MIN) { problem = "That was less than a minute, so it isn't in your time log."; return; }
  const added = await agent("log", GOALS.log({ from, to, note, goalTitle: goals().find((g) => g.id === fallbackGoal)?.title }));
  if (added && fallbackGoal) { // work on a card counts towards that card's goal
    for (const e of store.data.entries.slice(-added)) e.goalId ??= fallbackGoal;
    store.save();
  }
  if (!added) {
    store.data.entries.push({ id: randomUUID(), activity: note.slice(0, 200), category: "other", start: from, end: to, goalId: fallbackGoal });
    store.save();
    problem = "I saved your note as “other”, because the agent didn't log it. You can change the type below.";
  }
}

const suggestNow = () => {
  const slot = currentSlot({ settings: store.data.settings, busy: busy(), now: now() });
  return agent("suggest", slot ? GOALS.next({ from: now(), to: slot.end }) : GOALS.week());
};
const text = (v, max = 2000) => String(v ?? "").trim().slice(0, max);
const clock = (v) => /^([01]\d|2[0-3]):[0-5]\d$/.test(v);

const actions = {
  suggest: () => { skip = []; return suggestNow(); },
  week: () => agent("suggest", GOALS.week()),
  review: () => agent("review", GOALS.review()),
  ask: ({ text: q }) => agent("suggest", `${text(q, 500)}\n(If I name something I want to work on, find that card with find_cards and suggest it for my current or next free slot.)`),
  stop: () => stopRun?.abort(),
  dismissPrompt: () => { prompt = null; },

  async accept({ id, start, minutes }) {
    const s = suggestions.find((x) => x.id === id);
    if (!s) throw new Error("That suggestion is gone. Ask for a new one.");
    const from = Number(start), length = Number(minutes);
    if (!Number.isFinite(from) || !(length >= 5 && length <= 480)) throw new Error("Choose a start time and between 5 and 480 minutes.");
    const item = { ...s, start: from, end: from + length * MIN, status: "planned" };
    if (planned().some((p) => p.start < item.end && p.end > item.start)) throw new Error("You already planned something at that time.");
    store.data.plan.push(item);
    if (s.kind === "extra") store.data.settings.extras.push({ start: item.start, end: item.end, idea: s.idea });
    store.save();
    suggestions = suggestions.filter((x) => x.id !== id);
    prompt = null;
    if (signedIn() && store.data.settings.addToCalendar) {
      store.data.ownCalendarId = await google.book(store.data.ownCalendarId, { title: s.title, start: item.start, end: item.end, description: [s.reason, s.url].filter(Boolean).join("\n") });
      store.save();
    }
  },
  decline({ id }) {
    const s = suggestions.find((x) => x.id === id);
    suggestions = suggestions.filter((x) => x.id !== id);
    if (s?.kind !== "card") return;
    skip.push(s.cardId);
    return suggestNow();
  },
  startOwn({ text: title, minutes }) {
    const name = text(title, 200);
    if (!name) throw new Error("Say what you want to work on.");
    if (active()) throw new Error("Finish what you're working on first.");
    const start = now();
    store.data.plan.push({ id: randomUUID(), kind: "own", cardId: null, title: name, board: "", list: "", url: "", start, end: start + Math.min(Math.max(Number(minutes) || 30, 5), 480) * MIN, goalId: null, status: "planned" });
    store.save();
    suggestions = []; prompt = null;
  },
  cancelPlan({ id }) {
    const p = store.data.plan.find((x) => x.id === id);
    if (p) p.status = "cancelled";
    store.save();
  },

  /** result: "finished" | "worked" | "no" */
  async outcome({ id, result, note }) {
    const p = store.data.plan.find((x) => x.id === id && x.status === "planned");
    if (!p) return;
    const words = text(note);
    if (result !== "no" && !words) throw new Error("Say or type what you did first. It becomes the comment on the card.");
    const card = cards.find((c) => c.id === p.cardId);
    if (result !== "no" && p.cardId && live()) {
      if (!p.commented) { // so a retry after a failure doesn't comment twice
        await trello().comment(p.cardId, words);
        p.commented = true;
        store.save();
      }
      if (result === "finished") {
        if (!card) throw new Error("The comment is on the card, but I can't find the card to finish it. Finish it in Trello.");
        await trello().finish(card);
      }
    }
    if (result === "finished" && card) card.list = "Done";
    p.status = result;
    store.save();
    prompt = null;
    push();
    if (result !== "no") await logPeriod(p.start, Math.min(p.end, now()), `${p.title}. ${words}`, p.goalId);
  },
  async checkin({ start, end, note }) {
    const words = text(note);
    if (!words) throw new Error("Say or type what you did first.");
    prompt = null;
    await logPeriod(Number(start), Math.min(Number(end), now()), words);
  },
  editEntry({ id, category, goalId, remove }) {
    const list = store.data.entries, i = list.findIndex((e) => e.id === id);
    if (i < 0) return;
    if (remove) list.splice(i, 1);
    else {
      if (Object.hasOwn(CATEGORIES, category)) list[i].category = category;
      if (goalId !== undefined) list[i].goalId = goalId || null;
    }
    store.save();
  },

  saveGoals({ goals: rows }) {
    store.data.goals = rows.filter((g) => text(g.title)).slice(0, 12).map((g) => ({
      id: /^g[\w-]{1,40}$/.test(g.id) ? g.id : `g${randomUUID().slice(0, 6)}`, title: text(g.title, 160), keywords: text(g.keywords, 160),
      area: Object.hasOwn(AREAS, g.area) ? g.area : "side", period: g.period === "month" ? "month" : "quarter",
    }));
    store.save();
  },
  saveSettings({ windows, job, prompts, onTop, addToCalendar, presence, weeklyLimit, principle }) {
    const s = store.data.settings;
    for (const w of [...windows, job]) {
      if (!clock(w.start) || !clock(w.end) || w.end <= w.start) throw new Error("Each time needs a start and a later end, like 20:30 to 21:30.");
      w.days = [...new Set(w.days.map(Number).filter((d) => d >= 0 && d <= 6))];
    }
    Object.assign(s, { windows: windows.filter((w) => w.days.length), job, prompts: Boolean(prompts), onTop: Boolean(onTop), addToCalendar: Boolean(addToCalendar), presence: Boolean(presence), weeklyLimit: Math.min(Math.max(Number(weeklyLimit) || 0, 0), 100), principle: text(principle, 120) });
    if (!s.presence) store.data.presence = [];
    win.setAlwaysOnTop(s.onTop);
    store.save();
  },
  async loginTrello({ id, secret }) {
    const clientId = text(id, 200), clientSecret = text(secret, 400);
    if (!clientId) throw new Error("Paste the client ID from the OAuth 2.0 tab of your Trello app.");
    let refreshToken = "";
    const login = new TrelloLogin({ clientId, clientSecret, save: (t) => { refreshToken = t; } });
    await login.signIn((url) => shell.openExternal(url));
    const found = await new Trello(login).openCards(); // proves it works before it is saved
    store.setSecrets({ trelloId: clientId, trelloSecret: clientSecret, trelloRefresh: refreshToken, trelloKey: "", trelloToken: "" });
    login.save = saveTrello;
    trelloLogin = login;
    cards = found; suggestions = []; skip = [];
    await refresh(true);
    win.show();
  },
  async connectTrello({ key, token }) {
    const login = keyLogin(text(key, 200), text(token, 400));
    const found = await new Trello(login).openCards(); // proves they work before they are saved
    store.setSecrets({ trelloKey: text(key, 200), trelloToken: text(token, 400) });
    trelloLogin = login;
    cards = found; suggestions = []; skip = [];
    await refresh(true);
  },
  async connectGoogle({ id, secret }) {
    const clientId = text(id, 200), clientSecret = text(secret, 200);
    if (!clientId.endsWith(".apps.googleusercontent.com")) throw new Error("That isn't a Google client ID. It ends in .apps.googleusercontent.com.");
    const refreshToken = await signIn({ clientId, clientSecret, openBrowser: (url) => shell.openExternal(url) });
    store.setSecrets({ googleId: clientId, googleSecret: clientSecret, googleRefresh: refreshToken });
    google = null;
    await refresh(true);
    win.show();
  },
  async disconnect({ which }) {
    store.setSecrets(which === "trello" ? { trelloKey: "", trelloToken: "", trelloId: "", trelloSecret: "", trelloRefresh: "" } : { googleId: "", googleSecret: "", googleRefresh: "" });
    if (which === "google") google = null; else { cards = []; trelloLogin = null; }
    await refresh(true);
  },
  refresh: () => refresh(true),
  voice: ({ wav }) => transcribe(Buffer.from(wav)),
  copyLog: () => run && clipboard.writeText(toMarkdown({ goal: run.goal, model: run.model, steps: run.steps })),
  openCard: ({ url }) => { if (/^https:\/\/trello\.com\//.test(url)) shell.openExternal(url); },
};

async function tick() {
  const { settings, entries, asked } = store.data;
  try { await refresh(); } catch (e) { problem = e.message; }
  const idle = powerMonitor.getSystemIdleTime();
  if (settings.presence) {
    store.data.presence = trackPresence(store.data.presence, now(), idle);
    store.save();
  }
  const { presence, plan } = store.data;
  const next = settings.prompts && !run?.busy ? whatNow({ now: now(), settings, busy: busy(), entries, asked, active: active(), presence, plan, goals: goals() }) : null;
  if (next && idle < 5 * 60) { // nobody is there: ask when you're back
    asked[next.key] = now();
    for (const k of Object.keys(asked)) if (asked[k] < now() - 3 * DAY) delete asked[k];
    store.save();
    prompt = next;
    if (next.type === "suggest") { skip = []; suggestNow().then(() => suggestions[0] && notify("You have free time", suggestions[0].title)); }
    if (next.type === "outcome") notify("Time's up", `Did you work on “${active().title}”?`);
    if (next.type === "checkin") notify("What did you do?", "Tell me, and I'll log it.");
    if (next.type === "presence") notify("Should this count?", "You've been at your computer for a while.", true);
    if (next.type === "balance") notify(settings.principle || "Time to stop?", `You've reached your ${settings.weeklyLimit} project hours for this week.`, true);
    if (next.type === "review") { agent("review", GOALS.review()); notify("Your day is done", "Here's where your time went."); }
  }
  push();
}
function notify(title, body, silent = false) {
  const n = new Notification({ title, body, silent });
  n.on("click", () => win.show());
  n.show();
}

function createWindow() {
  win = new BrowserWindow({
    width: 440, height: 780, minWidth: 380, minHeight: 480, title: "Dream Stride", titleBarStyle: "hiddenInset", backgroundColor: "#f6f4ef",
    alwaysOnTop: store.data.settings.onTop, webPreferences: { preload: join(here, "preload.cjs"), contextIsolation: true, sandbox: true, nodeIntegration: false },
  });
  win.loadFile(join(here, "ui/index.html"));
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  win.webContents.on("will-navigate", (e) => e.preventDefault());
  win.on("close", (e) => { if (!quitting) { e.preventDefault(); win.hide(); } }); // keeps running in the menu bar
}

if (!process.env.DREAM_STRIDE_DATA && !app.requestSingleInstanceLock()) app.quit();
else app.whenReady().then(async () => {
  store = openStore(app.getPath("userData"), safeStorage);
  const allowed = (perm) => perm === "media";
  session.defaultSession.setPermissionRequestHandler((_, perm, done) => done(allowed(perm)));
  session.defaultSession.setPermissionCheckHandler((_, perm) => allowed(perm));

  ipcMain.handle("state", view);
  ipcMain.handle("act", async (_, name, payload) => {
    if (!Object.hasOwn(actions, name)) return { error: "Unknown action." };
    try {
      return { value: await actions[name](payload || {}) };
    } catch (e) {
      return { error: e.message };
    } finally { push(); }
  });

  createWindow();
  tray = new Tray(nativeImage.createEmpty());
  tray.setTitle("Dream Stride");
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: "Open Dream Stride", click: () => win.show() },
    { label: "Suggest something", click: () => { win.show(); actions.suggest(); } },
    { type: "separator" },
    { label: "Quit", click: () => app.quit() },
  ]));
  app.on("activate", () => win.show());
  app.on("second-instance", () => win.show());
  app.on("before-quit", () => { quitting = true; stopModel(); });

  await refresh().catch((e) => { problem = e.message; });
  push();
  model = await ensureModel(store.data.settings.model);
  push();
  tick();
  setInterval(tick, 30_000);
});
