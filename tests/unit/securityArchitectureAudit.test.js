import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("security architecture audit documents existing controls and production blockers", async () => {
  const [audit, server, routes, auth] = await Promise.all([
    read("../../docs/TITAN_TASK43_SECURITY_ARCHITECTURE_AUDIT_2026-12-26.md"),
    read("../../server/server.js"),
    read("../../server/security/routeSecurity.js"),
    read("../../server/security/runtimeAuth.js")
  ]);
  assert.match(routes, /requireOwner/);
  assert.match(routes, /beginAction/);
  assert.match(server, /MAX_IMAGE_SIZE/);
  assert.match(server, /MAX_MODEL_SIZE/);
  assert.match(server, /downloadProviderFile/);
  assert.match(server, /validateProviderUrl/);
  const downloadGuard = await read("../../server/security/providerDownloadGuard.js");
  assert.match(downloadGuard, /maxRedirects = 3/);
  assert.match(downloadGuard, /resolvePublicProviderAddress/);
  assert.doesNotMatch(downloadGuard, /redirect: "follow"/);
  assert.match(auth, /TITAN_AUTH_MODE \|\| "HS256"/);
  assert.match(audit, /Provider-returned URL and redirect trust boundary/);
  assert.match(audit, /Plugin execution boundary is not implemented/);
  assert.match(audit, /No demonstrated global abuse controls/);
  assert.match(audit, /not a penetration test/);
});
