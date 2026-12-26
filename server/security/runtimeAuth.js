import { loadAuthConfig } from "./authConfig.js";
import { createJwtAuthenticator } from "./jwtAuthenticator.js";
import { loadAsymmetricVerifierConfig } from "./asymmetricAuthConfig.js";
import { createRs256JwtAuthenticator } from "./rs256JwtAuthenticator.js";

/**
 * Build trusted identity adapter. RS256 mode loads only the public key.
 * HS256 remains available only as an explicit compatibility path.
 */
export function createRuntimeAuth(env = process.env, options = {}) {
  const mode = env.TITAN_AUTH_MODE || "HS256";
  if (mode !== "RS256" && mode !== "HS256") {
    throw new Error("TITAN_AUTH_MODE must be RS256 or HS256.");
  }
  if (mode === "RS256") {
    const config = loadAsymmetricVerifierConfig(env);
    return Object.freeze({
      ownerSubject: config.ownerSubject,
      authenticate: createRs256JwtAuthenticator(config, options)
    });
  }

  const config = loadAuthConfig(env);
  return Object.freeze({
    ownerSubject: config.ownerSubject,
    authenticate: createJwtAuthenticator(config, options)
  });
}
