// The two local helpers: Ollama (the language model) and whisper.cpp (speech to text). Both run on this computer.

import { spawn, execFile } from "node:child_process";
import { existsSync, mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { OLLAMA } from "./agent.js";

// Apps started from the Dock don't get the shell's PATH, so look in the usual places.
const find = (name, extra = []) => [`/opt/homebrew/bin/${name}`, `/usr/local/bin/${name}`, ...extra].find(existsSync);
const VOICE_MODEL = join(homedir(), ".dream-stride", "models", "ggml-small.bin");
let server = null;

const models = async () => {
  const res = await fetch(`${OLLAMA}/api/tags`, { signal: AbortSignal.timeout(2000) });
  return (await res.json()).models.map((m) => m.name);
};

/** Starts Ollama if it isn't running yet. Returns { ok, message }. */
export async function ensureModel(model) {
  let have = await models().catch(() => null);
  if (!have && !server) {
    const bin = find("ollama", ["/Applications/Ollama.app/Contents/Resources/ollama"]);
    if (!bin) return { ok: false, message: "Ollama isn't installed. Get it from ollama.com, then restart Dream Stride." };
    server = spawn(bin, ["serve"], { stdio: "ignore" });
    server.on("exit", () => { server = null; });
    server.on("error", () => { server = null; });
  }
  for (let i = 0; !have && i < 20; i++) {
    await new Promise((r) => setTimeout(r, 500));
    have = await models().catch(() => null);
  }
  if (!have) return { ok: false, message: "Ollama didn't start. Open it yourself, then try again." };
  return have.includes(model) ? { ok: true, message: "" } : { ok: false, message: `The AI model is missing. Run this in a terminal: ollama pull ${model}` };
}
/** Stops only the server Dream Stride started itself. */
export const stopModel = () => server?.kill();

export const voiceReady = () => Boolean(find("whisper-cli") && existsSync(VOICE_MODEL));

/** Turns a 16 kHz WAV recording into text. The recording is deleted straight away. */
export async function transcribe(wav) {
  const bin = find("whisper-cli");
  if (!bin || !existsSync(VOICE_MODEL)) throw new Error("Voice isn't set up yet. Type instead, or see the README.");
  const dir = mkdtempSync(join(tmpdir(), "dream-stride-"));
  try {
    const file = join(dir, "note.wav");
    writeFileSync(file, wav, { mode: 0o600 });
    const text = await new Promise((ok, no) => execFile(bin, ["-m", VOICE_MODEL, "-f", file, "-l", "en", "-nt", "-np"], { timeout: 120_000 }, (e, out) => (e ? no(new Error("I couldn't turn that recording into text. Try again, or type.")) : ok(out))));
    return text.replace(/\[[^\]]*\]|\([^)]*\)/g, " ").replace(/\s+/g, " ").trim();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
