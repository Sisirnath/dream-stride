import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Trello } from "../src/trello.js";
import { openStore } from "../src/store.js";
import { toWav } from "../ui/voice.js";

const reply = (body, status = 200) => ({ ok: status < 400, status, json: async () => body });

test("Trello: reads open cards, skips completed ones, keeps the token out of the address", async () => {
  const urls = [];
  const t = new Trello("KEY", "TOKEN", async (url, o) => {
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
    const t = new Trello("k", "t", async (url, o) => { if (o.method === "PUT") put = url; return reply(lists); });
    assert.equal(await t.finish({ id: "c", boardId: "b" }), expected);
    assert.match(put, /dueComplete=true/);
    assert.equal(put.includes("idList=d"), expected === "Done");
  }
});
test("Trello: a bad token gives a clear message", async () => {
  await assert.rejects(new Trello("k", "t", async () => reply({}, 401)).openCards(), /didn't accept/);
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
