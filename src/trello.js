// Trello: read every open card, and, only after you press a button, comment on one and finish it.

import { isDoneList } from "./cards.js";
import { browserSignIn } from "./oauth.js";

const API = "https://api.trello.com/1";

// OAuth 2.0: boards and cards, plus the profile that says which boards are yours. No other account rights.
const SCOPES = "read:board:trello write:board:trello read:member:trello offline_access";
export const TRELLO_CALLBACK = "http://localhost:47615/trello";

async function token(params, fetcher) {
  const res = await fetcher("https://auth.atlassian.com/oauth/token", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(params) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(params.grant_type === "refresh_token" && res.status < 500 ? "Your Trello sign-in has expired. Connect again in Settings." : `Trello sign-in failed: ${data.error_description || data.error || res.status}`);
  return data;
}

/** Signs requests with an OAuth 2.0 token. Trello's refresh tokens work once, so each new one is saved through `save`. */
export class TrelloLogin {
  constructor({ clientId, clientSecret, refreshToken, save, fetcher = fetch }) { Object.assign(this, { clientId, clientSecret, refreshToken, save, fetcher, access: null, pending: null }); }

  client() { return { client_id: this.clientId, ...(this.clientSecret ? { client_secret: this.clientSecret } : {}) }; }
  keep(data) {
    this.access = { token: data.access_token, until: Date.now() + (data.expires_in - 60) * 1000 };
    if (data.refresh_token) { this.refreshToken = data.refresh_token; this.save(data.refresh_token); }
  }
  async signIn(openBrowser) {
    const { hostname, port, pathname } = new URL(TRELLO_CALLBACK);
    const { code, verifier, redirect } = await browserSignIn({
      name: "Trello", authorizeUrl: "https://auth.atlassian.com/authorize", openBrowser, host: hostname, port: Number(port), path: pathname,
      params: { client_id: this.clientId, scope: SCOPES, prompt: "consent" },
    });
    const data = await token({ ...this.client(), grant_type: "authorization_code", code, code_verifier: verifier, redirect_uri: redirect }, this.fetcher);
    if (!data.refresh_token) throw new Error("Trello didn't return a lasting sign-in. Try again.");
    this.keep(data);
  }
  async header() {
    if (!this.access || Date.now() > this.access.until) {
      // One refresh at a time: a second one would use up the same token and sign you out.
      this.pending ??= token({ ...this.client(), grant_type: "refresh_token", refresh_token: this.refreshToken }, this.fetcher).then((d) => this.keep(d)).finally(() => { this.pending = null; });
      await this.pending;
    }
    return `Bearer ${this.access.token}`;
  }
}

/** The older way: a personal key and token, which open the whole account. */
export const keyLogin = (key, token) => ({ header: async () => `OAuth oauth_consumer_key="${key}", oauth_token="${token}"` });

export class Trello {
  constructor(login, fetcher = fetch) { Object.assign(this, { login, fetcher }); }

  async call(method, path, params = {}) {
    // The sign-in goes in a header, so they never show up in an address or a log.
    const res = await this.fetcher(`${API}${path}?${new URLSearchParams(params)}`, {
      method, headers: { Accept: "application/json", Authorization: await this.login.header() },
    });
    if (res.status === 401) throw new Error("Trello didn't accept the sign-in. Connect again in Settings.");
    if (res.status === 429) throw new Error("Trello asks for a pause. Try again in a minute.");
    if (!res.ok) throw new Error(`Trello failed (${res.status}). Try again.`);
    return res.json();
  }

  async openCards() {
    const boards = await this.call("GET", "/members/me/boards", { filter: "open", fields: "name", lists: "open" });
    const perBoard = await Promise.all(boards.map(async (b) => {
      const lists = new Map(b.lists.map((l) => [l.id, l.name]));
      const cards = await this.call("GET", `/boards/${b.id}/cards/open`, { fields: "name,desc,due,dueComplete,idList,shortUrl,labels" });
      return cards.filter((c) => !c.dueComplete && lists.has(c.idList)).map((c) => ({
        id: c.id, name: c.name, desc: c.desc, board: b.name, boardId: b.id, list: lists.get(c.idList),
        due: c.due ? new Date(c.due).getTime() : null, url: c.shortUrl, labels: c.labels.map((l) => l.name).filter(Boolean),
      }));
    }));
    return perBoard.flat();
  }

  comment(cardId, text) { return this.call("POST", `/cards/${cardId}/actions/comments`, { text }); }

  /** Moves the card to its board's Done list. A board without one gets the card marked complete instead. */
  async finish(card) {
    const lists = await this.call("GET", `/boards/${card.boardId}/lists`, { filter: "open", fields: "name" });
    const done = lists.find((l) => isDoneList(l.name));
    await this.call("PUT", `/cards/${card.id}`, { dueComplete: "true", ...(done ? { idList: done.id, pos: "top" } : {}) });
    return done?.name || null;
  }
}
