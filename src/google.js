// Google sign-in for a desktop app (system browser, loopback address, PKCE) and two narrow permissions:
// free/busy times without titles, and a calendar of Dream Stride's own.

import { browserSignIn } from "./oauth.js";

const SCOPES = ["https://www.googleapis.com/auth/calendar.freebusy", "https://www.googleapis.com/auth/calendar.app.created"];
const CAL = "https://www.googleapis.com/calendar/v3";

async function token(params) {
  const res = await fetch("https://oauth2.googleapis.com/token", { method: "POST", body: new URLSearchParams(params) });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error === "invalid_grant" ? "Your Google sign-in has expired. Connect again in Settings." : `Google sign-in failed: ${data.error_description || data.error}`);
  return data;
}

/** Opens the browser and resolves with a refresh token. */
export async function signIn({ clientId, clientSecret, openBrowser }) {
  const { code, verifier, redirect } = await browserSignIn({
    name: "Google", authorizeUrl: "https://accounts.google.com/o/oauth2/v2/auth", openBrowser,
    params: { client_id: clientId, scope: SCOPES.join(" "), access_type: "offline", prompt: "consent" },
  });
  const data = await token({ client_id: clientId, client_secret: clientSecret, code, code_verifier: verifier, grant_type: "authorization_code", redirect_uri: redirect });
  const granted = (data.scope || "").split(" ");
  if (!SCOPES.every((s) => granted.includes(s))) throw new Error("Dream Stride needs both calendar permissions. Connect again and tick both boxes.");
  return data.refresh_token;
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
