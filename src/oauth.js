// The browser part of an OAuth 2.0 sign-in with PKCE. Google and Trello both use it.

import http from "node:http";
import { createHash, randomBytes } from "node:crypto";

const b64 = (buf) => buf.toString("base64url");

/** Opens the sign-in page, waits for the answer on this computer, and returns { code, verifier, redirect }. */
export async function browserSignIn({ name, authorizeUrl, params, openBrowser, host = "127.0.0.1", port = 0, path = "" }) {
  const verifier = b64(randomBytes(48));
  const state = b64(randomBytes(16));
  const server = http.createServer();
  await new Promise((ok, no) => server.once("error", no).listen(port, "127.0.0.1", ok)).catch(() => {
    throw new Error(`Dream Stride couldn't start the ${name} sign-in. Another sign-in may still be open. Try again in a few minutes.`);
  });
  const redirect = `http://${host}:${server.address().port}${path}`;
  let timer;
  try {
    const code = new Promise((ok, no) => {
      timer = setTimeout(() => no(new Error(`The ${name} sign-in wasn't finished within 5 minutes.`)), 300_000);
      server.on("request", (req, res) => {
        const q = new URL(req.url, redirect).searchParams;
        if (q.get("state") !== state) return res.writeHead(404).end();
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", Connection: "close" }).end("<p style='font:16px system-ui;padding:40px'>You can close this tab and go back to Dream Stride.</p>");
        q.get("code") ? ok(q.get("code")) : no(new Error(`${name} sign-in was cancelled.`));
      });
    });
    code.catch(() => {});
    await openBrowser(`${authorizeUrl}?${new URLSearchParams({
      ...params, redirect_uri: redirect, response_type: "code", state,
      code_challenge: b64(createHash("sha256").update(verifier).digest()), code_challenge_method: "S256",
    })}`);
    return { code: await code, verifier, redirect };
  } finally {
    clearTimeout(timer);
    server.close();
  }
}
