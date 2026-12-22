// Google sign-in for a desktop app (system browser, loopback address, PKCE) and two narrow permissions:
// free/busy times without titles, and a calendar of Dream Stride's own.

import http from "node:http";
import { createHash, randomBytes } from "node:crypto";

const SCOPES = ["https://www.googleapis.com/auth/calendar.freebusy", "https://www.googleapis.com/auth/calendar.app.created"];
const CAL = "https://www.googleapis.com/calendar/v3";
const b64 = (buf) => buf.toString("base64url");

async function token(params) {
  const res = await fetch("https://oauth2.googleapis.com/token", { method: "POST", body: new URLSearchParams(params) });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error === "invalid_grant" ? "Your Google sign-in has expired. Connect again in Settings." : `Google sign-in failed: ${data.error_description || data.error}`);
  return data;
}

/** Opens the browser and resolves with a refresh token. */
export async function signIn({ clientId, clientSecret, openBrowser }) {
  const verifier = b64(randomBytes(48));
  const state = b64(randomBytes(16));
  const server = http.createServer();
  await new Promise((ok, no) => server.once("error", no).listen(0, "127.0.0.1", ok));
  const redirect = `http://127.0.0.1:${server.address().port}`;
  let timer;
  try {
    const code = new Promise((ok, no) => {
      timer = setTimeout(() => no(new Error("The Google sign-in wasn't finished within 5 minutes.")), 300_000);
      server.on("request", (req, res) => {
        const q = new URL(req.url, redirect).searchParams;
        if (q.get("state") !== state) return res.writeHead(404).end();
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", Connection: "close" }).end("<p style='font:16px system-ui;padding:40px'>You can close this tab and go back to Dream Stride.</p>");
        q.get("code") ? ok(q.get("code")) : no(new Error("Google sign-in was cancelled."));
      });
    });
    code.catch(() => {});
    await openBrowser(`https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({
      client_id: clientId, redirect_uri: redirect, response_type: "code", scope: SCOPES.join(" "), state,
      code_challenge: b64(createHash("sha256").update(verifier).digest()), code_challenge_method: "S256", access_type: "offline", prompt: "consent",
    })}`);
    const data = await token({ client_id: clientId, client_secret: clientSecret, code: await code, code_verifier: verifier, grant_type: "authorization_code", redirect_uri: redirect });
    const granted = (data.scope || "").split(" ");
    if (!SCOPES.every((s) => granted.includes(s))) throw new Error("Dream Stride needs both calendar permissions. Connect again and tick both boxes.");
    return data.refresh_token;
  } finally {
    clearTimeout(timer);
    server.close();
  }
}

export class GoogleCalendar {
  constructor({ clientId, clientSecret, refreshToken }) { Object.assign(this, { clientId, clientSecret, refreshToken, access: null }); }

  async call(path, options = {}) {
    if (!this.access || Date.now() > this.access.until) {
      const t = await token({ client_id: this.clientId, client_secret: this.clientSecret, refresh_token: this.refreshToken, grant_type: "refresh_token" });
      this.access = { token: t.access_token, until: Date.now() + (t.expires_in - 60) * 1000 };
    }
    const res = await fetch(`${CAL}${path}`, { ...options, headers: { Authorization: `Bearer ${this.access.token}`, "Content-Type": "application/json" } });
    if (!res.ok) throw Object.assign(new Error(`Google Calendar failed (${res.status}). Try again.`), { status: res.status });
    return res.json();
  }

  async busy(from, to) {
    const data = await this.call("/freeBusy", { method: "POST", body: JSON.stringify({ timeMin: new Date(from).toISOString(), timeMax: new Date(to).toISOString(), items: [{ id: "primary" }] }) });
    const cal = data.calendars.primary;
    if (cal.errors?.length) throw new Error("Google didn't return your calendar's busy times. Try again.");
    return cal.busy.map((b) => ({ start: Date.parse(b.start), end: Date.parse(b.end) }));
  }

  /** Books on the "Dream Stride" calendar, and creates that calendar the first time. Returns its id. */
  async book(calendarId, { title, start, end, description }) {
    const id = calendarId || (await this.call("/calendars", { method: "POST", body: JSON.stringify({ summary: "Dream Stride" }) })).id;
    const body = JSON.stringify({ summary: title, description, start: { dateTime: new Date(start).toISOString() }, end: { dateTime: new Date(end).toISOString() } });
    try {
      await this.call(`/calendars/${encodeURIComponent(id)}/events`, { method: "POST", body });
      return id;
    } catch (e) {
      if (calendarId && e.status === 404) return this.book("", { title, start, end, description }); // you deleted the calendar
      throw e;
    }
  }
}
