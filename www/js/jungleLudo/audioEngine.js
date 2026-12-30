const EVENT_MAP = Object.freeze({
  "jungle-ambience": { channel: "ambience", synthesis: ["filtered wind noise", "waterfall noise", "soft bamboo resonance", "bird chirps", "cricket pulses", "torch crackle"] },
  "lion-voice": { channel: "sfx", synthesis: ["low formant-like saw sweep", "warm breath noise"] },
  "monkey-voice": { channel: "sfx", synthesis: ["short playful FM chirps"] },
  "turtle-voice": { channel: "sfx", synthesis: ["soft water splash", "hollow shell thud"] },
  "fox-voice": { channel: "sfx", synthesis: ["short bright yip sweep"] },
  "snake-voice": { channel: "sfx", synthesis: ["soft breathy hiss noise"] },
  "pawn-hop-stone": { channel: "sfx", synthesis: ["low rounded thud", "short stone tick"] },
  "pawn-hop-leaf": { channel: "sfx", synthesis: ["soft thud", "filtered leaf-noise puff"] },
  "dice-rattle": { channel: "sfx", synthesis: ["wooden clicks", "stone ticks", "short rolling noise"] },
  "tile-tap": { channel: "sfx", synthesis: ["muted wooden tap"] },
  "shield-hum": { channel: "sfx", synthesis: ["soft emerald two-tone hum"] },
  "power-boost": { channel: "sfx", synthesis: ["ascending amber chime", "short air whoosh"] },
  "power-swap": { channel: "sfx", synthesis: ["ascending and descending cyan swirl", "filtered portal whoosh"] },
  "capture-sparkle": { channel: "sfx", synthesis: ["friendly high sparkle", "soft leaf poof"] },
  "capture-impact": { channel: "sfx", synthesis: ["cinematic low impact boom", "short muted thump"] },
  "capture-lion": { channel: "sfx", synthesis: ["warm low lion roar cue"] },
  "capture-turtle": { channel: "sfx", synthesis: ["hollow shell thud", "gentle water leaf splash"] },
  "capture-monkey": { channel: "sfx", synthesis: ["playful monkey chatter chirps", "leaf flutter"] },
  "capture-fox": { channel: "sfx", synthesis: ["short bright fox yip", "amber air swish"] },
  "turn-start": { channel: "sfx", synthesis: ["soft marimba and low hand-drum tone"] },
  "room-join": { channel: "sfx", synthesis: ["welcoming two-note ping"] },
  "room-leave": { channel: "sfx", synthesis: ["gentle descending two-note ping"] },
  "bot-takeover": { channel: "sfx", synthesis: ["gentle alert chime"] },
  "crown-victory": { channel: "sfx", synthesis: ["warm tribal-style drum pulse", "golden shimmer chord"] }
});

const PATTERNS = Object.freeze({
  "lion-voice": [[74, .38, "sawtooth", .045, 0], [58, .44, "triangle", .035, .08]],
  "monkey-voice": [[720, .11, "sine", .025, 0], [980, .10, "sine", .022, .12], [810, .13, "triangle", .02, .24]],
  "turtle-voice": [[180, .18, "sine", .028, 0], [110, .16, "triangle", .035, .12]],
  "fox-voice": [[620, .12, "triangle", .035, 0], [880, .14, "sine", .025, .08]],
  "snake-voice": [[240, .28, "sawtooth", .009, 0]],
  "pawn-hop-stone": [[125, .11, "triangle", .045, 0], [420, .045, "square", .012, .035]],
  "pawn-hop-leaf": [[105, .12, "sine", .035, 0], [330, .09, "triangle", .012, .025]],
  "dice-rattle": [[280, .045, "square", .016, 0], [390, .05, "square", .014, .045], [510, .045, "triangle", .012, .09], [340, .05, "square", .012, .14]],
  "tile-tap": [[260, .055, "triangle", .02, 0]],
  "shield-hum": [[392, .26, "sine", .018, 0], [587, .3, "sine", .014, .08]],
  "power-boost": [[523, .32, "sine", .028, 0], [659, .32, "sine", .026, .08], [784, .4, "sine", .024, .16], [1046, .42, "triangle", .018, .25]],
  "power-swap": [[330, .34, "sine", .022, 0], [494, .32, "sine", .022, .09], [740, .32, "sine", .02, .18], [494, .28, "triangle", .018, .27]],
  "capture-sparkle": [[880, .22, "sine", .026, 0], [1175, .25, "sine", .02, .08], [1480, .28, "sine", .014, .16], [220, .12, "triangle", .018, .02]],
  "capture-impact": [[74,.2,"triangle",.05,0],[118,.16,"sine",.025,.04]],
  "capture-lion": [[66,.42,"sawtooth",.035,0],[92,.28,"triangle",.025,.1]],
  "capture-turtle": [[160,.18,"sine",.03,0],[240,.12,"triangle",.018,.08]],
  "capture-monkey": [[740,.1,"sine",.022,0],[980,.11,"sine",.02,.08],[810,.12,"triangle",.018,.16]],
  "capture-fox": [[590,.11,"triangle",.026,0],[870,.13,"sine",.022,.08]],
  "turn-start": [[392, .22, "triangle", .026, 0], [523, .24, "sine", .022, .1], [82, .16, "triangle", .025, .02]],
  "room-join": [[587, .16, "sine", .025, 0], [784, .2, "sine", .022, .12]],
  "room-leave": [[784, .14, "sine", .018, 0], [523, .2, "sine", .022, .1]],
  "bot-takeover": [[440, .14, "triangle", .022, 0], [660, .18, "sine", .018, .12]],
  "crown-victory": [[82, .28, "triangle", .05, 0], [110, .3, "sine", .035, .13], [392, .36, "sine", .026, .18], [523, .38, "sine", .024, .28], [659, .5, "triangle", .02, .4], [1046, .55, "sine", .016, .5]]
});

export const JUNGLE_AUDIO_EVENT_MAP = EVENT_MAP;
export const JUNGLE_AUDIO_EVENT_NAMES = Object.freeze(Object.keys(EVENT_MAP));

export function getJungleAudioEvent(name) {
  return EVENT_MAP[name] ?? null;
}

export function createJungleAudioEngine({ contextFactory, getPreferences = () => ({}) } = {}) {
  let context = null;
  let ambienceNodes = [];
  let ambienceEnabled = false;
  let disposed = false;

  function ensureContext() {
    if (disposed) return null;
    if (!context) {
      const Factory = contextFactory ?? (() => {
        const Audio = globalThis.AudioContext ?? globalThis.webkitAudioContext;
        return Audio ? new Audio() : null;
      });
      context = Factory();
    }
    if (context?.state === "suspended") {
      try { context.resume?.(); } catch {}
    }
    return context;
  }

  function tone(ctx, frequency, duration, type, volume, offset = 0, endFrequency = frequency) {
    if (!ctx?.createOscillator || !ctx?.createGain) return;
    const start = ctx.currentTime + offset;
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, start);
    if (endFrequency !== frequency) oscillator.frequency.exponentialRampToValueAtTime(Math.max(1, endFrequency), start + duration);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, volume), start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.connect(gain); gain.connect(ctx.destination);
    oscillator.start(start); oscillator.stop(start + duration + 0.025);
  }

  function noise(ctx, duration, volume, offset = 0, frequency = 900, q = 0.6) {
    if (!ctx?.createBuffer || !ctx?.createBufferSource || !ctx?.createBiquadFilter || !ctx?.createGain) return;
    const sampleRate = ctx.sampleRate || 22050;
    const buffer = ctx.createBuffer(1, Math.max(1, Math.floor(sampleRate * duration)), sampleRate);
    const data = buffer.getChannelData(0);
    let seed = 0x13579bdf;
    for (let i = 0; i < data.length; i += 1) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      data[i] = ((seed / 4294967296) * 2 - 1) * (1 - i / data.length);
    }
    const source = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    source.buffer = buffer; filter.type = "bandpass"; filter.frequency.value = frequency; filter.Q.value = q;
    gain.gain.setValueAtTime(0.0001, ctx.currentTime + offset);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, volume), ctx.currentTime + offset + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + offset + duration);
    source.connect(filter); filter.connect(gain); gain.connect(ctx.destination);
    source.start(ctx.currentTime + offset); source.stop(ctx.currentTime + offset + duration + 0.03);
  }

  function dispatch(name) {
    if (!EVENT_MAP[name] || EVENT_MAP[name].channel !== "sfx" || disposed) return false;
    const preferences = getPreferences() ?? {};
    if (preferences.muteAll || preferences.sfxMuted) return false;
    const ctx = ensureContext();
    if (!ctx) return false;
    for (const [frequency, duration, type, volume, offset] of PATTERNS[name] ?? []) {
      tone(ctx, frequency, duration, type, volume, offset);
    }
    if (name === "dice-rattle" || name === "pawn-hop-leaf" || name === "capture-sparkle" || name === "capture-turtle" || name === "power-boost" || name === "power-swap") {
      noise(ctx, name === "dice-rattle" ? .19 : .22, name === "dice-rattle" ? .009 : .006, .015, name === "power-swap" ? 420 : 1200);
    }
    if (name === "lion-voice" || name === "turtle-voice") noise(ctx, .22, .008, .02, 260, .8);
    if (name === "snake-voice") noise(ctx, .32, .006, .01, 1800, 1.2);
    return true;
  }

  function loopNoise(ctx, duration, volume, frequency, q = 0.35) {
    if (!ctx?.createBuffer || !ctx?.createBufferSource || !ctx?.createBiquadFilter || !ctx?.createGain) return;
    const sampleRate = ctx.sampleRate || 22050;
    const buffer = ctx.createBuffer(1, Math.max(1, Math.floor(sampleRate * duration)), sampleRate);
    const data = buffer.getChannelData(0);
    let seed = 0x2468ace1;
    for (let i = 0; i < data.length; i += 1) {
      seed = (seed * 1103515245 + 12345) >>> 0;
      data[i] = ((seed / 4294967296) * 2 - 1) * 0.65;
    }
    const source = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain();
    source.buffer = buffer; source.loop = true; filter.type = "bandpass"; filter.frequency.value = frequency; filter.Q.value = q; gain.gain.value = volume;
    source.connect(filter); filter.connect(gain); gain.connect(ctx.destination); source.start();
    ambienceNodes.push(source, gain);
  }

  function addModulatedTone(ctx, frequency, volume, pulseRate, type = "sine") {
    if (!ctx?.createOscillator || !ctx?.createGain) return;
    const carrier = ctx.createOscillator(), lfo = ctx.createOscillator(), depth = ctx.createGain(), gain = ctx.createGain();
    carrier.type = type; carrier.frequency.value = frequency; lfo.frequency.value = pulseRate;
    depth.gain.value = volume * 0.48; gain.gain.value = volume * 0.52;
    lfo.connect(depth); depth.connect(gain.gain); carrier.connect(gain); gain.connect(ctx.destination);
    carrier.start(); lfo.start(); ambienceNodes.push(carrier, lfo, gain);
  }

  function stopAmbience() {
    ambienceNodes.forEach(node => { try { node.stop?.(); } catch {} try { node.disconnect?.(); } catch {} });
    ambienceNodes = [];
    ambienceEnabled = false;
  }

  function setAmbience(enabled) {
    ambienceEnabled = Boolean(enabled);
    if (!ambienceEnabled || disposed) { stopAmbience(); return false; }
    const preferences = getPreferences() ?? {};
    if (preferences.muteAll) { stopAmbience(); return false; }
    if (ambienceNodes.length) return true;
    const ctx = ensureContext();
    if (!ctx) return false;
    const addDrone = (frequency, volume, type = "sine") => {
      if (!ctx.createOscillator || !ctx.createGain) return;
      const oscillator = ctx.createOscillator(), gain = ctx.createGain();
      oscillator.type = type; oscillator.frequency.value = frequency; gain.gain.value = volume;
      oscillator.connect(gain); gain.connect(ctx.destination); oscillator.start(); ambienceNodes.push(oscillator, gain);
    };
    addDrone(58, .0028, "sine"); addDrone(87, .0018, "triangle");
    loopNoise(ctx, 3.2, .0015, 340, .25); // soft breeze
    loopNoise(ctx, 4.4, .0010, 760, .18); // distant waterfall wash
    loopNoise(ctx, 2.1, .00045, 2200, 1.4); // sparse torch / insect texture
    addModulatedTone(ctx, 1760, .0014, 2.1, "sine"); // distant bird-like calls
    addModulatedTone(ctx, 4850, .0005, 4.8, "triangle"); // night cricket pulse
    return true;
  }

  function syncPreferences() {
    const preferences = getPreferences() ?? {};
    if (preferences.muteAll && ambienceNodes.length) stopAmbience();
    else if (!preferences.muteAll && ambienceEnabled && !ambienceNodes.length) setAmbience(true);
  }

  function dispose() {
    if (disposed) return;
    stopAmbience(); disposed = true;
    try { context?.close?.(); } catch {}
    context = null;
  }

  return Object.freeze({ dispatch, setAmbience, syncPreferences, stopAmbience, dispose, get isAmbienceEnabled() { return ambienceEnabled; } });
}
