#!/usr/bin/env node
import { pathToFileURL } from "node:url";
import { loadAuthConfig } from "../server/security/authConfig.js";
import { issueOwnerToken } from "../server/security/ownerTokenIssuer.js";

export function runOwnerTokenIssuer({ env = process.env, stdout = process.stdout, stderr = process.stderr, now = Date.now() } = {}) {
  if (!stdout.isTTY) {
    stderr.write("Refusing to emit an owner token to redirected or captured output. Run in a trusted interactive terminal.\\n");
    return 2;
  }
  let config;
  try { config = loadAuthConfig(env); }
  catch (error) { stderr.write(`${error.message}\\n`); return 2; }

  const requestedTtl = env.TITAN_OWNER_TOKEN_TTL_SECONDS === undefined
    ? 300 : Number(env.TITAN_OWNER_TOKEN_TTL_SECONDS);
  let token;
  try { token = issueOwnerToken(config, { now, ttlSeconds: requestedTtl }); }
  catch (error) { stderr.write(`${error.message}\\n`); return 2; }

  // Emit once to the interactive terminal only; never log or persist the token.
  stdout.write(`${token}\\n`);
  stderr.write("Short-lived owner token issued. Paste only into the trusted TITAN owner sign-in field. Do not share, save or send it. It expires automatically.\\n");
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = runOwnerTokenIssuer();
}
