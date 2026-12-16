// 零外部依賴 Web Audio 國風音效合成器（古琴五聲音階、戰鼓、彈反金屬錚鳴、2048合併清音）
const SoundFX = (() => {
  let ctx = null;
  let enabled = true;

  function ensureCtx() {
    if (!enabled) return null;
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) ctx = new AudioCtx();
    }
    if (ctx && ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  // 古琴五聲音階（宮商角徵羽）
  const PENTATONIC = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25];

  function pluck(freq = 392, duration = 0.45, volume = 0.16) {
    const c = ensureCtx();
    if (!c) return;
    const now = c.currentTime;
    const osc = c.createOscillator();
    const osc2 = c.createOscillator();
    const gain = c.createGain();
    osc.type = 'triangle';
    osc2.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    osc2.frequency.setValueAtTime(freq * 2, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + duration);
    osc.connect(gain);
    osc2.connect(gain);
    gain.connect(c.destination);
    osc.start(now);
    osc2.start(now);
    osc.stop(now + duration);
    osc2.stop(now + duration);
  }

  function click() {
    pluck(PENTATONIC[Math.floor(Math.random() * 5)], 0.22, 0.11);
  }

  function merge(tier = 2) {
    const base = PENTATONIC[Math.min(tier + 1, PENTATONIC.length - 1)];
    pluck(base, 0.4, 0.16);
    setTimeout(() => pluck(base * 1.5, 0.55, 0.14), 75);
  }

  function parry() {
    const c = ensureCtx();
    if (!c) return;
    const now = c.currentTime;
    // 刀劍錚鳴＋沉重低鼓
    [880, 1318, 1760].forEach((f, idx) => {
      const osc = c.createOscillator();
      const g = c.createGain();
      osc.type = idx === 0 ? 'sawtooth' : 'sine';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(f * 0.85, now + 0.35);
      g.gain.setValueAtTime(0.12 / (idx + 1), now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
      osc.connect(g);
      g.connect(c.destination);
      osc.start(now);
      osc.stop(now + 0.42);
    });
    drum(110, 0.35, 0.28);
  }

  function drum(freq = 90, duration = 0.3, volume = 0.25) {
    const c = ensureCtx();
    if (!c) return;
    const now = c.currentTime;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(36, now + duration);
    g.gain.setValueAtTime(volume, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(g);
    g.connect(c.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  function insight() {
    [329.63, 392.0, 523.25, 659.25].forEach((f, i) => {
      setTimeout(() => pluck(f, 0.6, 0.15), i * 110);
    });
  }

  function hit() {
    drum(135, 0.18, 0.24);
    pluck(196, 0.16, 0.12);
  }

  function whoosh() {
    const c = ensureCtx();
    if (!c) return;
    const now = c.currentTime;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.exponentialRampToValueAtTime(120, now + 0.22);
    g.gain.setValueAtTime(0.08, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(g);
    g.connect(c.destination);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  function toggle() {
    enabled = !enabled;
    return enabled;
  }

  return { click, pluck, merge, parry, hit, whoosh, drum, insight, toggle, isEnabled: () => enabled };
})();
