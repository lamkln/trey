/** Tiny Web Audio bed. No files, no network. Punchy pops and rising clears. */

export function createAudio() {
  let ctx = null;
  let muted = false;

  function ac() {
    if (!ctx) {
      const C = window.AudioContext || window.webkitAudioContext;
      if (!C) return null;
      ctx = new C();
    }
    return ctx;
  }

  async function unlock() {
    const c = ac();
    if (!c) return;
    if (c.state === "suspended") {
      try {
        await c.resume();
      } catch {}
    }
  }

  function beep({ freq = 220, dur = 0.08, type = "sine", gain = 0.08, at = 0, slide = 0 }) {
    if (muted) return;
    const c = ac();
    if (!c || c.state !== "running") return;
    const t0 = c.currentTime + at;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(c.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function noiseBurst({ dur = 0.04, gain = 0.04, at = 0 }) {
    if (muted) return;
    const c = ac();
    if (!c || c.state !== "running") return;
    const n = 256;
    const buf = c.createBuffer(1, n, c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < n; i++) data[i] = Math.random() * 2 - 1;
    const src = c.createBufferSource();
    src.buffer = buf;
    const g = c.createGain();
    const t0 = c.currentTime + at;
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(g);
    g.connect(c.destination);
    src.start(t0);
    src.stop(t0 + dur + 0.02);
  }

  return {
    unlock,
    setMuted(v) {
      muted = !!v;
    },
    isMuted() {
      return muted;
    },
    place() {
      noiseBurst({ dur: 0.03, gain: 0.05 });
      beep({ freq: 320, dur: 0.06, type: "triangle", gain: 0.07, slide: -40 });
    },
    clear(combo = 1) {
      const n = Math.max(1, Math.min(combo, 8));
      const base = 420 + (n - 1) * 70;
      noiseBurst({ dur: 0.05, gain: 0.06 });
      [0, 4, 7].forEach((step, i) => {
        beep({ freq: base * Math.pow(2, step / 12), dur: 0.14, type: "sine", gain: 0.07, at: i * 0.04 });
      });
    },
    allClear() {
      [523, 659, 784, 1046].forEach((f, i) => beep({ freq: f, dur: 0.16, type: "triangle", gain: 0.07, at: i * 0.07 }));
    },
    dead() {
      beep({ freq: 200, dur: 0.28, type: "sine", gain: 0.07, slide: -120 });
    },
    win() {
      [523, 659, 784].forEach((f, i) => beep({ freq: f, dur: 0.14, type: "triangle", gain: 0.06, at: i * 0.09 }));
    },
    combo(n = 2) {
      const freq = 520 + Math.min(n, 8) * 80;
      beep({ freq, dur: 0.12, type: "triangle", gain: 0.06, slide: 120 });
    },
    tease() {
      beep({ freq: 440, dur: 0.08, type: "sine", gain: 0.05, slide: -30 });
      beep({ freq: 330, dur: 0.1, type: "sine", gain: 0.04, at: 0.08, slide: -40 });
    },
  };
}
