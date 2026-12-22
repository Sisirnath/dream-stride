// Trello: read every open card, and, only after you press a button, comment on one and finish it.

import { isDoneList } from "./cards.js";

const API = "https://api.trello.com/1";

export class Trello {
  constructor(key, token, fetcher = fetch) { Object.assign(this, { key, token, fetcher }); }

  async call(method, path, params = {}) {
    // The key and token go in a header, so they never show up in an address or a log.
    const res = await this.fetcher(`${API}${path}?${new URLSearchParams(params)}`, {
      method, headers: { Accept: "application/json", Authorization: `OAuth oauth_consumer_key="${this.key}", oauth_token="${this.token}"` },
    });
    if (res.status === 401) throw new Error("Trello didn't accept the key or token. Check both in Settings.");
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
