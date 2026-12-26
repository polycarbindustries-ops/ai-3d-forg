import { loadAuthConfig } from "./authConfig.js";
import { createJwtAuthenticator } from "./jwtAuthenticator.js";
import { loadAsymmetricVerifierConfig } from "./asymmetricAuthConfig.js";
import { createRs256JwtAuthenticator } from "./rs256JwtAuthenticator.js";
import { assertDurableRevocationStore } from "./tokenRevocationStore.js";

/**
 * Build trusted identity adapter. RS256 mode loads only the public key.
 * Durable revocation is opt-in via an injected shared store; no DB connection
 * or credentials are created/read by this module.
 */
export function createRuntimeAuth(env = process.env, options = {}) {
  const mode = env.TITAN_AUTH_MODE || "HS256";
  if (mode !== "RS256" && mode !== "HS256") {
    throw new Error("TITAN_AUTH_MODE must be RS256 or HS256.");
  }
  const requireDurable = env.TITAN_REQUIRE_DURABLE_REVOCATION === "true";
  if (mode === "RS256") {
    const config = loadAsymmetricVerifierConfig(env);
    const revocationStore = options.revocationStore
      ? assertDurableRevocationStore(options.revocationStore)
      : null;
    if (requireDurable && !revocationStore) {
      throw new Error("Durable session revocation is required but no store was injected.");
    }
    return Object.freeze({
      ownerSubject: config.ownerSubject,
      revocationEnabled: Boolean(revocationStore),
      authenticate: createRs256JwtAuthenticator(config, {
        ...(options.clock ? { clock: options.clock } : {}),
        ...(revocationStore ? { revocationStore } : {})
      })
    });
  }
  if (requireDurable) {
    throw new Error("Durable session revocation requires RS256 authentication mode.");
  }
  if (options.revocationStore) {
    throw new Error("A revocation store can only be used with RS256 authentication.");
  }

  const config = loadAuthConfig(env);
  return Object.freeze({
    ownerSubject: config.ownerSubject,
    revocationEnabled: false,
    authenticate: createJwtAuthenticator(config, options.clock ? { clock: options.clock } : {})
  });
}
