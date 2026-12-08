// WebAudio synth sound effects: every sound is built from oscillators and
// filtered noise, so the game ships no audio files and never fetches one.
export function createAudio() {
  let ctx = null;
  let master = null;

  function ensure() {
    if (ctx) return ctx;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.35;
      master.connect(ctx.destination);
    } catch {
      return null;
    }
    return ctx;
  }

  function tone(freq, dur, type, vol, slideTo) {
    const c = ensure();
    if (!c) return;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, c.currentTime);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, c.currentTime + dur);
    gain.gain.setValueAtTime(vol, c.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, c.currentTime + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start();
    osc.stop(c.currentTime + dur);
  }

  function noise(dur, vol, filterFreq) {
    const c = ensure();
    if (!c) return;
    const len = Math.floor(c.sampleRate * dur);
    const buffer = c.createBuffer(1, len, c.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
    const src = c.createBufferSource();
    src.buffer = buffer;
    const filter = c.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    const gain = c.createGain();
    gain.gain.setValueAtTime(vol, c.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, c.currentTime + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    src.start();
  }

  return {
    /** Short boot blip when the page gains audio. */
    unlock() { ensure(); },
    click() { tone(660, 0.07, 'square', 0.12); },
    pass() { tone(300, 0.09, 'triangle', 0.25, 520); },
    kick() { tone(140, 0.14, 'sine', 0.5, 60); noise(0.08, 0.2, 900); },
    bounce() { tone(220, 0.06, 'sine', 0.18, 140); },
    whistle(long) {
      tone(2350, long ? 0.7 : 0.25, 'square', 0.16);
      tone(2380, long ? 0.7 : 0.25, 'square', 0.1);
    },
    save() { noise(0.25, 0.3, 1400); tone(180, 0.2, 'sawtooth', 0.15, 90); },
    /** Goal cheer: crowd noise swell under a rising major chord. */
    goal() {
      noise(1.4, 0.5, 1100);
      tone(523, 0.5, 'triangle', 0.22);
      tone(659, 0.5, 'triangle', 0.22);
      tone(784, 0.7, 'triangle', 0.26);
      tone(1047, 0.9, 'triangle', 0.2);
    },
  };
}
