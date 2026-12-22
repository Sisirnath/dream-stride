// The window. It draws the state that main.js sends and asks main.js to act. All text is set as text, never as HTML.

import { record } from "./voice.js";

const $ = (id) => document.getElementById(id);
const drafts = {};
let S = null;

function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k in el && k !== "list") el[k] = v;
    else el.setAttribute(k, v === true ? "" : v);
  }
  el.append(...kids.flat(Infinity).filter((x) => x !== null && x !== undefined && x !== false));
  return el;
}
const bar = (segments) => {
  const el = h("div", { className: "bar", ariaHidden: "true" });
  for (const s of segments) { const part = h("span", { className: s.category }); part.style.flexGrow = s.minutes; el.append(part); }
  return el;
};

const time = (t) => new Date(t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const dayName = (t) => {
  const days = Math.round((new Date(t).setHours(0, 0, 0, 0) - new Date(S.now).setHours(0, 0, 0, 0)) / 864e5);
  return days === 0 ? "Today" : days === 1 ? "Tomorrow" : new Date(t).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "short" });
};
const span = (a, b) => `${dayName(a)} ${time(a)} to ${time(b)}`;
const length = (m) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""}`);
const local = (t) => { const d = new Date(t); return new Date(t - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };

function fail(message) { $("error").textContent = message || ""; $("error").hidden = !message; if (message) $("error").scrollIntoView({ block: "nearest" }); }
async function act(name, payload, button) {
  fail("");
  if (button) button.disabled = true;
  const { error, value } = await window.dreamStride.act(name, payload);
  if (button) button.disabled = false;
  if (error) { fail(error); return undefined; }
  return value ?? true;
}

/** Redraws a block only when its data changed, and keeps focus and typed text. */
const shown = {};
function draw(id, data, build) {
  const key = JSON.stringify(data);
  if (shown[id] === key) return;
  shown[id] = key;
  const focus = document.activeElement?.dataset?.draft;
  $(id).replaceChildren(...[build()].flat().filter(Boolean));
  if (focus) $(id).querySelector(`[data-draft="${CSS.escape(focus)}"]`)?.focus();
}
const field = (tag, key, props) => h(tag, { ...props, "data-draft": key, value: drafts[key] ?? props.value ?? "", oninput: (e) => { drafts[key] = e.target.value; } });

/** A text box you can type in or talk into. */
function note(key, label) {
  const box = field("textarea", key, { ariaLabel: label, placeholder: label });
  if (!S.voice) return box;
  const status = h("small", { role: "status" });
  let stop = null;
  const mic = h("button", { onclick: async () => {
    try {
      if (!stop) {
        stop = await record();
        mic.textContent = "Stop"; mic.className = "rec"; status.textContent = "Listening…";
        return;
      }
      const finish = stop; stop = null;
      mic.disabled = true; mic.className = ""; mic.textContent = "Speak"; status.textContent = "Writing it down on this computer…";
      const text = await act("voice", { wav: await finish() });
      if (typeof text === "string") { drafts[key] = [drafts[key], text].filter(Boolean).join(" "); const now = document.querySelector(`[data-draft="${CSS.escape(key)}"]`); if (now) now.value = drafts[key]; }
      status.textContent = typeof text === "string" && text ? "Check the text before you save." : "I didn't hear anything.";
    } catch (e) { stop = null; fail(e.name === "NotAllowedError" ? "Dream Stride can't use the microphone. Allow it in System Settings, Privacy & Security, Microphone." : e.message); status.textContent = ""; }
    mic.disabled = false;
  } }, "Speak");
  return h("div", {}, box, h("div", { className: "row" }, mic, status));
}

function suggestion(s) {
  const minutes = Math.round((s.end - s.start) / 60000);
  const start = field("input", `start:${s.id}`, { type: "datetime-local", value: local(s.start), ariaLabel: "Start" });
  const mins = field("input", `mins:${s.id}`, { type: "number", min: 5, max: 480, value: String(minutes), ariaLabel: "Minutes" });
  const soon = s.start - S.now < 5 * 60000;
  return h("div", { className: "card main" },
    h("h2", {}, s.kind === "extra" ? "Idea: make extra time" : "Suggested for you"),
    h("h3", {}, s.kind === "extra" ? s.idea : s.title),
    h("p", {}, s.reason),
    h("p", { className: "soft" }, s.kind === "extra" ? `For “${s.title}”` : `${s.board}, ${s.list}`, s.due ? `, due ${dayName(s.due).replace(/^To/, "to")}` : ""),
    h("div", { className: "row" }, start, mins, h("span", { className: "soft" }, "minutes")),
    h("div", { className: "row end" },
      h("button", { className: "primary", onclick: (e) => act("accept", { id: s.id, start: new Date(start.value).getTime(), minutes: mins.value }, e.target) }, soon ? "Start now" : s.kind === "extra" ? "Make this time" : "Plan it"),
      h("button", { onclick: () => act("decline", { id: s.id }) }, s.kind === "extra" ? "No thanks" : "Something else"),
      h("button", { className: "link", onclick: () => show("agent") }, "Why this?"),
      s.url && h("button", { className: "link", onclick: () => act("openCard", { url: s.url }) }, "Open in Trello")));
}

function outcome(p) {
  const key = `outcome:${p.id}`;
  const send = (result) => async (e) => { if (await act("outcome", { id: p.id, result, note: drafts[key] || "" }, e.target)) delete drafts[key]; };
  const over = S.now >= p.end;
  const where = S.sample ? "This is sample data, so nothing goes to Trello." : p.cardId ? "Your words become a comment on the card. Finished also moves it to Done." : "This isn't a Trello card, so it only goes in your log.";
  return h("div", { className: "card main" },
    h("h2", {}, over ? "Did you work on this?" : `Working on it until ${time(p.end)}`),
    h("h3", {}, p.title),
    note(key, "What did you get done?"),
    h("p", { className: "soft" }, where),
    h("div", { className: "row end" },
      h("button", { className: "primary", onclick: send("finished") }, "Finished"),
      h("button", { onclick: send("worked") }, "Worked on it"),
      h("button", { onclick: send("no") }, "Didn't do it")));
}

function checkin(slot) {
  const key = `checkin:${slot.start}`;
  return h("div", { className: "card" },
    h("h2", {}, `What did you do ${span(slot.start, slot.end).replace(/^T/, "t")}?`),
    note(key, "For example: read a chapter for 30 minutes, then fixed a bug"),
    h("div", { className: "row end" }, h("button", { onclick: async (e) => { if (await act("checkin", { ...slot, note: drafts[key] || "" }, e.target)) delete drafts[key]; } }, "Log it")));
}

function render(state) {
  S = state;
  draw("goals", [S.goals, S.sample], () => h("div", { className: "card" }, h("h2", {}, S.sample && !S.ownGoals.length ? "Goals (sample)" : "Goals"),
    S.goals.length ? Object.entries(S.areas).flatMap(([area, label]) => S.goals.filter((g) => g.area === area).map((g, i) => h("div", { className: "goal" },
      h("span", { className: "area" }, i ? "" : label), h("span", { className: "grow" }, g.title), h("span", { className: "hours" }, `${Math.round(g.minutes / 6) / 10} h this ${g.period}`)))) : h("p", { className: "soft" }, "Add your goals in Settings. Suggestions follow them.")));

  draw("nudge", [S.prompt, S.balance, S.voice], () => {
    const b = S.balance, week = `${b.hours} of ${b.limit} project hours this week`;
    if (S.prompt?.type === "presence") {
      const { start, end } = S.prompt.slot, key = `presence:${start}`;
      return h("div", { className: "card" }, h("h2", {}, `At your computer ${time(start)} to ${time(end)}`), h("p", {}, "Should I count this as productive time?"),
        b.over && h("p", { className: "warn" }, `${b.principle ? `You said “${b.principle}”. ` : ""}That's already ${week}.`),
        note(key, "What were you doing?"),
        h("div", { className: "row end" },
          h("button", { onclick: async (e) => { if (await act("checkin", { start, end, note: drafts[key] || "" }, e.target)) delete drafts[key]; } }, "Count it"),
          h("button", { onclick: () => act("dismissPrompt") }, "No, my own time")));
    }
    return b.over && h("div", { className: "warn" }, `${b.principle ? `You said “${b.principle}”. ` : ""}You've reached ${week}. Maybe stop here.`);
  });

  draw("notice", [S.sample, S.model, S.problem], () => [
    S.problem && h("div", { className: "warn" }, S.problem),
    !S.model.ok && S.model.message !== S.problem && h("div", { className: "warn" }, S.model.message),
    S.sample && h("p", { className: "soft" }, "You're looking at sample cards. Connect Trello in Settings to use your own.")]);

  const suggested = S.run?.steps.some((s) => s.result?.shown_to_user); // the suggestion card already says it
  const answer = S.run && !S.run.busy && !suggested && S.run.steps.findLast((s) => s.type === "final")?.text;
  const lastCall = S.run?.busy && S.run.steps.findLast((s) => s.type === "call");
  draw("focus", [S.active, S.active && S.now >= S.active.end, S.suggestions, S.run?.busy, lastCall?.args?.why, answer, S.slot?.end, S.next?.start, S.voice, new Date(S.now).toDateString()], () => {
    const out = [];
    if (S.active) out.push(outcome(S.active));
    if (S.run?.busy) out.push(h("div", { className: "card" }, h("p", { className: "busy" }, lastCall?.args?.why || "Thinking on this computer"), h("button", { onclick: () => act("stop") }, "Stop")));
    out.push(...S.suggestions.map(suggestion));
    if (answer) out.push(h("div", { className: "card" }, h("h2", {}, "Dream Stride says"), h("p", {}, answer), h("button", { className: "link", onclick: () => show("agent") }, "See how it got there")));
    if (!S.active && !S.run?.busy && !S.suggestions.length) {
      out.push(h("div", { className: "card" },
        h("h3", {}, S.slot ? `You're free until ${time(S.slot.end)}` : S.next ? `Next free time: ${span(S.next.start, S.next.end)}` : "No free time in the next week"),
        h("div", { className: "row end" }, h("button", { className: "primary", onclick: () => act("suggest") }, "Suggest something"), h("button", { onclick: () => act("week") }, "Check my deadlines"))));
    }
    return out;
  });

  draw("other", [Boolean(S.active), S.cardCount], () => !S.active && h("div", { className: "card" }, h("h2", {}, "Something else in mind?"),
    field("input", "own", { type: "text", ariaLabel: "What do you want to work on?", placeholder: "I want to work on…" }),
    h("div", { className: "row end" },
      h("button", { onclick: async () => { if (!drafts.own?.trim()) return fail("Say what you want to work on."); if (await act("ask", { text: drafts.own })) clear("own"); } }, `Find it in ${S.cardCount} cards`),
      h("button", { onclick: async () => { if (await act("startOwn", { text: drafts.own, minutes: S.slot ? Math.round((S.slot.end - S.now) / 60000) : 30 })) clear("own"); } }, "Just start"))));

  draw("planned", S.planned, () => S.planned.length > 0 && h("div", { className: "card" }, h("h2", {}, "Planned"),
    S.planned.map((p) => h("div", { className: "entry" }, h("span", { className: "grow" }, p.title, h("br"), h("small", {}, span(p.start, p.end))), h("button", { onclick: () => act("cancelPlan", { id: p.id }) }, "Cancel")))));

  draw("day", [S.unlogged, S.entries, S.split, S.goals.map((g) => g.id), S.voice], () => [
    ...S.unlogged.map(checkin),
    h("div", { className: "card" }, h("h2", {}, S.entries.length ? `Today: ${length(S.split.total_minutes)} of your own time logged` : "Today"),
      S.entries.length ? [bar(S.split.split),
        h("div", { className: "legend" }, S.split.split.map((x) => h("span", {}, h("span", { className: `dot ${x.category}` }), `${x.category} ${length(x.minutes)}`))),
        S.entries.map((e) => h("div", { className: "entry" },
          h("span", { className: "grow" }, e.activity, h("br"), h("small", {}, `${time(e.start)} to ${time(e.end)}`)),
          h("select", { ariaLabel: "Type of work", onchange: (ev) => act("editEntry", { id: e.id, category: ev.target.value }) }, S.categories.map((c) => h("option", { value: c, selected: c === e.category }, c))),
          h("button", { ariaLabel: `Delete ${e.activity}`, onclick: () => act("editEntry", { id: e.id, remove: true }) }, "✕"))),
        h("div", { className: "row end" }, h("button", { onclick: () => act("review") }, "Review my day"))]
        : h("p", { className: "soft" }, "Nothing logged yet."))]);

  draw("steps", [S.run], () => {
    if (!S.run) return h("p", { className: "soft" }, "Every step the agent takes appears here: what it asks its tools and what they answer.");
    return [h("div", { className: "row" }, h("p", { className: "grow" }, h("strong", {}, "Asked: "), S.run.goal), h("button", { onclick: async (e) => { if (await act("copyLog")) e.target.textContent = "Copied"; } }, "Copy log")),
      h("p", { className: "soft" }, `${S.run.model}, on this computer`),
      ...S.run.steps.map(step), S.run.busy && h("p", { className: "busy" }, "Working")];
  });

  draw("setgoals", S.ownGoals, () => goalEditor());
  draw("settime", S.settings, () => timeEditor());
  draw("setconnect", [S.trello, S.google, S.cardCount], () => connections());
}

function step(s) {
  const json = (v) => h("pre", { tabIndex: 0 }, JSON.stringify(v, null, 2));
  if (s.type === "query") return h("p", { className: "soft" }, `Query ${s.n}: sent ${s.messages} messages to the model`);
  if (s.type === "thought") return h("div", { className: "step" }, h("p", {}, s.text));
  if (s.type === "call") { const { why, ...args } = s.args; return h("div", { className: "step call" }, h("strong", {}, "Calls "), h("code", {}, s.name), why && h("p", {}, why), json(args)); }
  if (s.type === "result") return h("div", { className: `step result ${s.result.error ? "err" : ""}` }, h("strong", {}, s.result.error ? "Tool error from " : "Result of "), h("code", {}, s.name), json(s.result));
  return h("div", { className: `step ${s.type}` }, h("strong", {}, { final: "Answer", reminder: "Dream Stride reminds the model" }[s.type] || "Stopped"), h("p", {}, s.text));
}

function goalEditor() {
  const rows = structuredClone(S.ownGoals);
  const list = h("div");
  const paint = () => list.replaceChildren(...rows.map((g, i) => h("div", { className: "setrow" },
    h("div", { className: "row" },
      h("select", { ariaLabel: "Area", onchange: (e) => { g.area = e.target.value; } }, Object.entries(S.areas).map(([k, v]) => h("option", { value: k, selected: k === g.area }, v))),
      h("select", { ariaLabel: "Period", onchange: (e) => { g.period = e.target.value; } }, ["quarter", "month"].map((k) => h("option", { value: k, selected: k === g.period }, `This ${k}`))),
      h("button", { onclick: () => { rows.splice(i, 1); paint(); } }, "Remove")),
    h("label", { className: "field" }, "Goal", h("input", { value: g.title, maxLength: 160, oninput: (e) => { g.title = e.target.value; } })),
    h("label", { className: "field" }, "Words that connect cards to it, such as a project name", h("input", { value: g.keywords || "", maxLength: 160, oninput: (e) => { g.keywords = e.target.value; } })))));
  paint();
  return h("div", { className: "card" }, h("h2", {}, "Goals"), list, h("div", { className: "row end" },
    h("button", { onclick: () => { rows.push({ area: "side", period: "quarter", title: "", keywords: "" }); paint(); } }, "Add a goal"),
    h("button", { className: "primary", onclick: (e) => act("saveGoals", { goals: rows }, e.target) }, "Save goals")));
}

function timeEditor() {
  const s = structuredClone(S.settings);
  const list = h("div");
  const range = (w, remove) => h("div", { className: "setrow" },
    h("div", { className: "days" }, [1, 2, 3, 4, 5, 6, 0].map((d) => h("button", { ariaPressed: String(w.days.includes(d)), ariaLabel: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][d], onclick: (e) => { w.days = w.days.includes(d) ? w.days.filter((x) => x !== d) : [...w.days, d]; e.currentTarget.ariaPressed = String(w.days.includes(d)); } }, ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"][d]))),
    h("div", { className: "row" }, h("input", { type: "time", ariaLabel: "From", value: w.start, oninput: (e) => { w.start = e.target.value; } }), "to", h("input", { type: "time", ariaLabel: "To", value: w.end, oninput: (e) => { w.end = e.target.value; } }), remove && h("button", { onclick: remove }, "Remove")));
  const paint = () => list.replaceChildren(...s.windows.map((w, i) => range(w, () => { s.windows.splice(i, 1); paint(); })));
  paint();
  const check = (key, label) => h("p", {}, h("label", {}, h("input", { type: "checkbox", checked: s[key], onchange: (e) => { s[key] = e.target.checked; } }), ` ${label}`));
  return h("div", { className: "card" }, h("h2", {}, "My own time"), list,
    h("div", { className: "row end" }, h("button", { onclick: () => { s.windows.push({ days: [], start: "20:00", end: "21:00" }); paint(); } }, "Add a time")),
    h("h2", { className: "row end" }, "My job, which Dream Stride leaves alone"), range(s.job),
    check("prompts", "Speak up when I'm free and when time is up"), check("addToCalendar", "Add planned work to my “Dream Stride” calendar"), check("presence", "Notice when I'm at the computer. Only times are kept, never apps or windows"), check("onTop", "Keep the window on top"),
    h("label", { className: "field" }, "Most project hours in a week (0 for no limit)", h("input", { type: "number", min: 0, max: 100, value: String(s.weeklyLimit), oninput: (e) => { s.weeklyLimit = e.target.value; } })),
    h("label", { className: "field" }, "What comes first, in your words. Dream Stride reminds you when you reach the limit", h("input", { value: s.principle, maxLength: 120, placeholder: "Family first", oninput: (e) => { s.principle = e.target.value; } })),
    h("button", { className: "primary", onclick: (e) => act("saveSettings", s, e.target) }, "Save times"));
}

function connections() {
  const secret = (key, label, type = "password") => h("label", { className: "field" }, label, field("input", key, { type, autocomplete: "off", spellcheck: false }));
  const connect = (name, a, b, payload) => async (e) => { if (await act(name, payload(), e.target)) { clear(a); clear(b); } };
  return [
    h("div", { className: "card" }, h("h2", {}, "Trello"),
      S.trello ? [h("p", {}, `Connected. ${S.cardCount} open cards.`), h("div", { className: "row" }, h("button", { onclick: (e) => act("refresh", {}, e.target) }, "Refresh"), h("button", { onclick: () => act("disconnect", { which: "trello" }) }, "Disconnect"))]
        : [h("p", { className: "soft" }, "Your browser opens for the sign-in. Dream Stride gets your boards, cards and basic profile, not the rest of your account. Set this callback URL in your Trello app first:"),
          h("p", {}, h("code", {}, S.trelloCallback)), secret("tid", "Client ID", "text"), secret("tsecret", "Client secret, only if your client is confidential"),
          h("button", { className: "primary", onclick: connect("loginTrello", "tid", "tsecret", () => ({ id: drafts.tid, secret: drafts.tsecret })) }, "Connect Trello"),
          h("details", {}, h("summary", {}, "Use an API key and token instead"), h("p", { className: "soft" }, "This token gives full access to your Trello. It is stored encrypted on this computer and sent only to Trello."), secret("tkey", "API key"), secret("ttoken", "Token"),
            h("button", { onclick: connect("connectTrello", "tkey", "ttoken", () => ({ key: drafts.tkey, token: drafts.ttoken })) }, "Connect with a token"))]),
    h("div", { className: "card" }, h("h2", {}, "Google Calendar"),
      S.google ? [h("p", {}, "Connected. Dream Stride sees when you're busy, not what your events are."), h("button", { onclick: () => act("disconnect", { which: "google" }) }, "Disconnect")]
        : [h("p", { className: "soft" }, "Your browser opens for the sign-in. Dream Stride sees when you're busy, not what your events are."), secret("gid", "Desktop client ID", "text"), secret("gsecret", "Client secret"),
          h("button", { className: "primary", onclick: connect("connectGoogle", "gid", "gsecret", () => ({ id: drafts.gid, secret: drafts.gsecret })) }, "Connect Google")])];
}

function clear(key) { delete drafts[key]; const el = document.querySelector(`[data-draft="${CSS.escape(key)}"]`); if (el) el.value = ""; }
function show(view) {
  for (const b of document.querySelectorAll("nav button")) b.ariaPressed = String(b.dataset.view === view);
  for (const v of document.querySelectorAll(".view")) v.hidden = v.id !== view;
  fail(""); scrollTo(0, 0);
}
for (const b of document.querySelectorAll("nav button")) b.addEventListener("click", () => show(b.dataset.view));
window.dreamStride.onState(render);
render(await window.dreamStride.state());
