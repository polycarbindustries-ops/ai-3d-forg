export function getAudioState({ sfxMuted = false, ambienceEnabled = false } = {}) {
  return Object.freeze({ sfxMuted: Boolean(sfxMuted), ambienceEnabled: Boolean(ambienceEnabled) && !Boolean(sfxMuted) });
}
