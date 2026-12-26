import { createValidGlb } from "../../tests/fixtures/glbFixtures.js";

export function createMockProvider() {
  if (process.env.NODE_ENV !== "test" || process.env.AI_PROVIDER !== "mock") {
    throw new Error("Mock provider is restricted to explicit NODE_ENV=test and AI_PROVIDER=mock.");
  }

  return Object.freeze({
    name: "deterministic-mock",
    async generate({ textured = false } = {}) {
      return {
        buffer: Buffer.from(createValidGlb()),
        provider: "deterministic-mock",
        endpoint: textured ? "/mock/textured" : "/mock/standard",
        textured: Boolean(textured),
        format: "glb"
      };
    }
  });
}
