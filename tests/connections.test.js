import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Trello, TrelloLogin, keyLogin, TRELLO_CALLBACK } from "../src/trello.js";
import { openStore } from "../src/store.js";
import { toWav } from "../ui/voice.js";

const reply = (body, status = 200) => ({ ok: status < 400, status, json: async () => body });

test("Trello: reads open cards, skips completed ones, keeps the token out of the address", async () => {
  const urls = [];
  const t = new Trello(keyLogin("KEY", "TOKEN"), async (url, o) => {
    urls.push(url); assert.match(o.headers.Authorization, /TOKEN/);
    return url.includes("/members/me") ? reply([{ id: "b1", name: "Home", lists: [{ id: "l1", name: "Someday" }] }])
      : reply([{ id: "1", name: "A", desc: "", due: null, dueComplete: false, idList: "l1", shortUrl: "u", labels: [{ name: "Me" }] }, { id: "2", dueComplete: true, idList: "l1", labels: [] }]);
  });
  const cards = await t.openCards();
  assert.deepEqual(cards.map((c) => [c.name, c.list, c.labels]), [["A", "Someday", ["Me"]]]);
  assert.ok(urls.every((u) => !u.includes("TOKEN")));
});
test("Trello: finish moves to Done, or only marks complete when there is no Done list", async () => {
  for (const [lists, expected] of [[[{ id: "d", name: "Done" }], "Done"], [[{ id: "x", name: "Later" }], null]]) {
    let put = "";
    const t = new Trello(keyLogin("k", "t"), async (url, o) => { if (o.method === "PUT") put = url; return reply(lists); });
    assert.equal(await t.finish({ id: "c", boardId: "b" }), expected);
    assert.match(put, /dueComplete=true/);
    assert.equal(put.includes("idList=d"), expected === "Done");
  }
});
test("Trello: a bad token gives a clear message", async () => {
  await assert.rejects(new Trello(keyLogin("k", "t"), async () => reply({}, 401)).openCards(), /didn't accept/);
});
test("store: remembers data, and secrets never reach the data file", () => {
  const dir = mkdtempSync(join(tmpdir(), "dream-stride-test-"));
  const crypto = { isEncryptionAvailable: () => true, encryptString: (s) => Buffer.from([...s].reverse().join("")), decryptString: (b) => [...b.toString()].reverse().join("") };
  const s = openStore(dir, crypto);
  s.data.goals.push({ id: "g1", title: "x" }); s.save(); s.setSecrets({ trelloToken: "very-secret" });
  const again = openStore(dir, crypto);
  assert.equal(again.data.goals.length, 1);
  assert.equal(again.secret("trelloToken"), "very-secret");
  assert.ok(!readFileSync(join(dir, "dream-stride.json"), "utf8").includes("very-secret"));
});
test("voice: the WAV header matches its data", () => {
  const wav = toWav(new Float32Array(1600));
  assert.equal(wav.length, 44 + 3200);
  assert.equal(new DataView(wav.buffer).getUint32(24, true), 16000);
});

test("Trello OAuth: PKCE sign-in, then one shared refresh that saves the new token", async () => {
  const saved = [], sent = [];
  const fetcher = async (_, o) => { const b = JSON.parse(o.body); sent.push(b); return reply({ access_token: `a${sent.length}`, refresh_token: `r${sent.length}`, expires_in: 3600 }); };
  const login = new TrelloLogin({ clientId: "ID", save: (t) => saved.push(t), fetcher });
  await login.signIn(async (url) => {
    const q = new URL(url).searchParams;
    assert.equal(q.get("redirect_uri"), TRELLO_CALLBACK);
    assert.equal(q.get("code_challenge_method"), "S256");
    assert.equal((await fetch(`${TRELLO_CALLBACK}?code=stolen&state=wrong`)).status, 404);
    await fetch(`${TRELLO_CALLBACK}?code=C&state=${q.get("state")}`);
  });
  assert.equal(sent[0].code, "C");
  assert.ok(sent[0].code_verifier && !("client_secret" in sent[0]));
  login.access.until = 0;
  assert.deepEqual(await Promise.all([login.header(), login.header(), login.header()]), ["Bearer a2", "Bearer a2", "Bearer a2"]);
  assert.equal(sent[1].refresh_token, "r1");
  assert.deepEqual(saved, ["r1", "r2"]);
});
