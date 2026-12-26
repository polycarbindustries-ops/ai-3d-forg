import { loadAuthConfig } from "./authConfig.js";
import { createJwtAuthenticator } from "./jwtAuthenticator.js";

/**
 * Build the trusted identity adapter and configured owner identity.
 * Call only during server startup; never expose the returned config or secret.
 */
export function createRuntimeAuth(env = process.env, options = {}) {
  const config = loadAuthConfig(env);
  return Object.freeze({
    ownerSubject: config.ownerSubject,
    authenticate: createJwtAuthenticator(config, options)
  });
}
