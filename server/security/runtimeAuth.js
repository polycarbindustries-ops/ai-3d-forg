import { loadAuthConfig } from "./authConfig.js";
import { createJwtAuthenticator } from "./jwtAuthenticator.js";
import { loadAsymmetricVerifierConfig } from "./asymmetricAuthConfig.js";
import { createRs256JwtAuthenticator } from "./rs256JwtAuthenticator.js";

/**
 * Build trusted identity adapter. RS256 mode loads only the public key.
 * HS256 remains available only as an explicit compatibility path.
 */
export function createRuntimeAuth(env = process.env, options = {}) {
  if (env.TITAN_AUTH_MODE === "RS256") {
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
