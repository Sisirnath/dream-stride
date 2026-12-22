// Everything Dream Stride remembers, in two files on this computer: plain data, and secrets encrypted
// with a key from the system keychain. Nothing is sent anywhere from here.

import { readFileSync, writeFileSync, renameSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const read = (file) => { try { return readFileSync(file); } catch (e) { if (e.code === "ENOENT") return null; throw e; } };
function write(file, data) {
  writeFileSync(`${file}.tmp`, data, { mode: 0o600 });
  renameSync(`${file}.tmp`, file); // never leaves a half-written file
}

export const DEFAULTS = {
  settings: {
    job: { days: [1, 2, 3, 4, 5], start: "08:00", end: "16:30" },
    windows: [
      { days: [1, 2, 3, 4, 5], start: "06:00", end: "07:15" },
      { days: [1, 2, 3, 4, 5], start: "20:30", end: "21:30" },
      { days: [6, 0], start: "06:00", end: "10:30" },
    ],
    extras: [],
    prompts: true,
    onTop: false,
    presence: true,
    weeklyLimit: 20, // project hours a week, 0 for no limit
    principle: "", // your own words, for example "Family first"
    model: "qwen3.5:9b",
    addToCalendar: true,
  },
  goals: [],
  entries: [],
  plan: [],
  presence: [],
  asked: {},
  ownCalendarId: "",
};

export function openStore(dir, crypto) {
  mkdirSync(dir, { recursive: true });
  const dataFile = join(dir, "dream-stride.json");
  const secretFile = join(dir, "secrets.bin");
  const saved = JSON.parse(read(dataFile) || "{}");
  const data = { ...structuredClone(DEFAULTS), ...saved, settings: { ...structuredClone(DEFAULTS.settings), ...saved.settings } };
  let secrets = {};
  const blob = read(secretFile);
  if (blob) { try { secrets = JSON.parse(crypto.decryptString(blob)); } catch { secrets = {}; } }
  return {
    data,
    save: () => write(dataFile, JSON.stringify(data, null, 2)),
    secret: (name) => secrets[name] || "",
    setSecrets(values) {
      if (!crypto.isEncryptionAvailable()) throw new Error("The system keychain isn't available, so Dream Stride can't store this safely.");
      secrets = Object.fromEntries(Object.entries({ ...secrets, ...values }).filter(([, v]) => v));
      write(secretFile, crypto.encryptString(JSON.stringify(secrets)));
    },
  };
}
