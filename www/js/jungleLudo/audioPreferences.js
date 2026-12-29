const STORAGE_KEY = "titan-jungle-ludo-audio-v1";
const DEFAULTS = Object.freeze({ muteAll: false, sfxMuted: false, ambienceEnabled: false });

export function normalizeAudioPreferences(value = {}) {
  return {
    muteAll: Boolean(value?.muteAll),
    sfxMuted: Boolean(value?.sfxMuted),
    ambienceEnabled: Boolean(value?.ambienceEnabled)
  };
}

export function readAudioPreferences(storage) {
  try {
    const target = storage ?? globalThis.localStorage;
    const raw = target?.getItem(STORAGE_KEY);
    return raw ? normalizeAudioPreferences(JSON.parse(raw)) : { ...DEFAULTS };
  } catch {
    return { ...DEFAULTS };
  }
}

export function writeAudioPreferences(value, storage) {
  try {
    const target = storage ?? globalThis.localStorage;
    if (!target?.setItem) return false;
    target.setItem(STORAGE_KEY, JSON.stringify(normalizeAudioPreferences(value)));
    return true;
  } catch {
    return false;
  }
}
