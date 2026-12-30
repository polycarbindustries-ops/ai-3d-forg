import { serializeGameState, deserializeGameState } from "./gameStateCodec.js";

export function createJungleLudoSaveStore(storage, { key = "jungle-ludo-save", now = () => Date.now() } = {}) {
  if (!storage || typeof storage.getItem !== "function" || typeof storage.setItem !== "function" ||
      typeof storage.removeItem !== "function" || typeof now !== "function" || !key) {
    throw new TypeError("A storage adapter, save key and clock are required");
  }
  const stagingKey = key + ".staging";
  const read = candidateKey => {
    try {
      const raw = storage.getItem(candidateKey);
      if (typeof raw !== "string") return null;
      const record = JSON.parse(raw);
      if (!record || record.schemaVersion !== 1 || !Number.isFinite(record.savedAt) ||
          typeof record.serializedState !== "string") return null;
      return { ...record, game: deserializeGameState(record.serializedState), sourceKey: candidateKey };
    } catch { return null; }
  };
  return Object.freeze({
    save(game) {
      const savedAt = now();
      if (!Number.isFinite(savedAt)) throw new TypeError("Save clock must return a finite timestamp");
      const record = { schemaVersion: 1, savedAt, serializedState: serializeGameState(game) };
      const encoded = JSON.stringify(record);
      storage.setItem(stagingKey, encoded);
      storage.setItem(key, encoded);
      storage.removeItem(stagingKey);
      return Object.freeze({ schemaVersion: record.schemaVersion, savedAt });
    },
    load() {
      const primary = read(key);
      const staging = read(stagingKey);
      const selected = !primary ? staging : !staging ? primary :
        staging.savedAt > primary.savedAt ? staging : primary;
      return selected ? Object.freeze({
        savedAt: selected.savedAt, game: structuredClone(selected.game),
        recoveredFromStaging: selected.sourceKey === stagingKey
      }) : null;
    },
    clear() { storage.removeItem(key); storage.removeItem(stagingKey); }
  });
}
