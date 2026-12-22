// npm run demo: starts Dream Stride with invented goals and cards, in an empty temporary folder, at 20:31 on a Tuesday.
// Your own cards, goals, sign-ins and time log are never loaded, so it is safe to record.

import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import electron from "electron";

const dir = mkdtempSync(join(tmpdir(), "dream-stride-demo-"));
const env = { ...process.env, DREAM_STRIDE_DATA: dir, DREAM_STRIDE_NOW: process.argv[2] || "2026-12-22T20:31" };
spawn(electron, [".", ...process.argv.slice(3)], { env, stdio: "inherit" }).on("exit", () => rmSync(dir, { recursive: true, force: true }));
