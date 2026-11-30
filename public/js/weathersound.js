// The weather's sounds: rain, wind, blowing sand, a tornado's roar, thunder, a rockslide's rumble,
// a tree creaking and coming down, an axe in wood. Sound effects only (the game has no music). Nothing is
// downloaded: each sound is made here from hiss shaped by filters, so it costs no loading time.
//
// They are on unless the player turns them off (Settings → Sound).
const TRACKS = ['rain', 'wind', 'dust', 'hail', 'twister'];

// Build the sounds on an audio context (the real one, or an offline one that writes a recording).
export function buildWeatherSound(ctx, dest = ctx.destination) {
  const hiss = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
  const data = hiss.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  // hailstones: a few seconds of sharp little knocks, each dying away at once
  const knocks = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate);
  const kd = knocks.getChannelData(0);
  for (let n = 0; n < 360; n++) {
    const at = Math.floor(Math.random() * (kd.length - 800)), loud = 0.25 + Math.random() ** 2 * 0.75, len = 150 + Math.random() * 500;
    for (let i = 0; i < len; i++) kd[at + i] += (Math.random() * 2 - 1) * loud * Math.exp(-i / (len * 0.22));
  }
  const muffle = ctx.createBiquadFilter(); // (indoors you hear it through the walls)
  muffle.type = 'lowpass'; muffle.frequency.value = 18000;
  const master = ctx.createGain();
  master.gain.value = 0.55;
  master.connect(muffle).connect(dest);

  const filter = (type, freq, q = 0.7) => { const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q; return f; };
  const through = (src, ...nodes) => nodes.reduce((a, b) => a.connect(b), src);
  // a hiss that plays on and on through some filters, silent until its level is set
  function bed(buffer, ...filters) {
    const src = ctx.createBufferSource();
    src.buffer = buffer; src.loop = true; src.loopStart = Math.random();
    const level = ctx.createGain();
    level.gain.value = 0;
    through(src, ...filters, level, master);
    src.start();
    return level.gain;
  }
  const wobble = (param, hz, depth) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = hz; g.gain.value = depth; o.connect(g).connect(param); o.start(); };
  const windBand = filter('bandpass', 380, 0.9), roarGate = ctx.createGain();
  wobble(windBand.frequency, 0.13, 170);
  wobble(roarGate.gain, 6.5, 0.25);
  const levels = {
    rain: bed(hiss, filter('highpass', 700), filter('lowpass', 7500)),
    wind: bed(hiss, windBand),
    dust: bed(hiss, filter('highpass', 2600)),
    hail: bed(knocks, filter('bandpass', 2400, 0.8)),
    twister: bed(hiss, filter('lowpass', 150), roarGate),
  };
  const LOUD = { rain: 0.3, wind: 0.5, dust: 0.14, hail: 1.1, twister: 1.6 };

  // a burst of hiss through some filters, its loudness following `shape`: [[seconds from now, level], ...]
  function burst(at, shape, ...filters) {
    const src = ctx.createBufferSource();
    src.buffer = hiss; src.loop = true;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, at);
    for (const [t, v] of shape) g.gain.linearRampToValueAtTime(v, at + t);
    through(src, ...filters, g, master);
    src.start(at, Math.random() * 2);
    src.stop(at + shape[shape.length - 1][0] + 0.05);
  }
  function tone(at, type, from, to, secs, loud, ...filters) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(from, at);
    o.frequency.exponentialRampToValueAtTime(to, at + secs);
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(loud, at + 0.04);
    g.gain.linearRampToValueAtTime(0, at + secs);
    through(o, ...filters, g, master);
    o.start(at); o.stop(at + secs + 0.05);
  }

  return {
    // how hard each is going, 0 to 1 (see hazards.js); `muffled`: you are indoors or underground
    set(v) {
      const t = ctx.currentTime;
      for (const k of TRACKS) levels[k].setTargetAtTime(Math.max(0, Math.min(1, v[k] || 0)) ** 1.5 * LOUD[k], t, 0.5);
      muffle.frequency.setTargetAtTime(v.muffled ? 420 : 18000, t, 0.3);
      master.gain.setTargetAtTime(v.muffled ? 0.3 : 0.55, t, 0.3);
    },
    // thunder from a bolt `dist` metres away: it comes later and duller the further off it fell
    thunder(dist = 300) {
      const at = ctx.currentTime + Math.min(4, dist / 343), loud = Math.max(0.18, 1.1 - dist / 1000);
      if (dist < 450) burst(at, [[0.01, 0.9 * loud], [0.09, 0.25 * loud], [0.3, 0]], filter('highpass', 1400));
      const low = filter('lowpass', Math.max(160, 700 - dist * 0.45));
      low.frequency.setTargetAtTime(70, at + 0.3, 1.4);
      const shape = [[0.03, loud]];
      let t = 0.03;
      for (let i = 0; i < 9; i++) { t += 0.2 + Math.random() * 0.5; shape.push([t, loud * (0.3 + Math.random() * 0.6) * (1 - i * 0.09)]); }
      shape.push([t + 3 + dist / 500, 0]);
      burst(at, shape, low);
      // ...and it rolls back off the hills, lower and fainter
      burst(at + t * 0.6, [[0.8, loud * 0.35], [2.2, loud * 0.2], [3 + Math.random(), loud * 0.3], [7, 0]], filter('lowpass', 110));
    },
    // the air crackling before a bolt falls on you
    crackle() { const at = ctx.currentTime; for (let i = 0; i < 12; i++) { const t = Math.random() * 1.6; burst(at + t, [[0.004, 0.25 + t * 0.2], [0.03, 0]], filter('highpass', 3500)); } },
    // rocks breaking loose and coming down, `dist` metres away
    rumble(secs = 10, dist = 40) {
      const at = ctx.currentTime, loud = Math.max(0.2, 1 - dist / 220);
      burst(at, [[1.2, 0.5 * loud], [secs * 0.4, 1.2 * loud], [secs, 0]], filter('lowpass', 190));
      for (let i = 0; i < 16; i++) { const t = 1.5 + Math.random() * (secs - 3); burst(at + t, [[0.005, 0.35 * loud], [0.07, 0]], filter('bandpass', 500 + Math.random() * 900, 2)); }
    },
    // a tree going over, from the first lean until it lands (`secs` away): it groans, the wood
    // cracks faster and faster, and its leaves rush through the air...
    creak(secs = 2.2) {
      const at = ctx.currentTime, lean = secs * 0.4;
      tone(at, 'sawtooth', 95, 62, lean + 0.3, 0.22, filter('bandpass', 640, 5));
      tone(at + lean * 0.7, 'sawtooth', 130, 44, secs - lean * 0.7, 0.3, filter('bandpass', 520, 4));
      tone(at + lean, 'sawtooth', 210, 70, secs - lean, 0.16, filter('bandpass', 900, 6));
      for (let i = 0; i < 14; i++) { const k = Math.random() ** 0.6, t = lean * 0.5 + k * (secs - lean * 0.5 - 0.05); burst(at + t, [[0.003, 0.35 + k * 0.5], [0.04 + Math.random() * 0.05, 0]], filter('bandpass', 1200 + Math.random() * 1800, 3)); }
      const rush = filter('bandpass', 900, 0.6);
      rush.frequency.setValueAtTime(900, at + lean);
      rush.frequency.exponentialRampToValueAtTime(2600, at + secs);
      burst(at + lean, [[(secs - lean) * 0.5, 0.12], [secs - lean, 0.55], [secs - lean + 0.25, 0]], rush);
    },
    // ...and hitting the ground (`loud` 0.5: a trunk breaking up under the axe)
    crash(loud = 1) {
      const at = ctx.currentTime;
      burst(at, [[0.01, 0.9 * loud], [0.25, 0.3 * loud], [0.8, 0]], filter('lowpass', 800));
      tone(at, 'sine', 70, 38, 0.35, 0.8 * loud);
      for (let i = 0; i < 8; i++) { const t = 0.05 + Math.random() * 0.7; burst(at + t, [[0.003, 0.4 * (1 - t) * loud], [0.05, 0]], filter('bandpass', 1500 + Math.random() * 2000, 3)); } // (branches breaking)
    },
    // an axe biting into wood: a hard knock and a dull thud
    chop() {
      const at = ctx.currentTime;
      burst(at, [[0.002, 0.7], [0.06, 0]], filter('bandpass', 1900, 2));
      tone(at, 'triangle', 190, 120, 0.12, 0.45, filter('lowpass', 700));
    },
    squelch() { const at = ctx.currentTime, f = filter('bandpass', 330, 6); f.frequency.exponentialRampToValueAtTime(110, at + 0.3); burst(at, [[0.03, 3.5], [0.3, 0]], f); },
  };
}

const QUIET = Object.fromEntries(['set', 'thunder', 'crackle', 'rumble', 'creak', 'crash', 'chop', 'squelch'].map((k) => [k, () => {}]));

// The game's own: silent until turned on, and (as browsers insist) until the player has touched
// the page once.
export function createWeatherSound(on = true) {
  let ctx = null, built = null;
  const wake = () => ctx?.state === 'suspended' && ctx.resume();
  function turn(v) {
    on = !!v;
    if (on && !ctx) {
      try { ctx = new (window.AudioContext || window.webkitAudioContext)(); built = buildWeatherSound(ctx); } catch { ctx = null; built = null; return; }
      window.addEventListener('pointerdown', wake);
      window.addEventListener('keydown', wake);
    }
    if (ctx) (on ? ctx.resume() : ctx.suspend()).catch(() => {});
  }
  turn(on);
  const api = { turn, get on() { return on; }, dispose() { window.removeEventListener('pointerdown', wake); window.removeEventListener('keydown', wake); ctx?.close().catch(() => {}); ctx = null; built = null; } };
  for (const k of Object.keys(QUIET)) api[k] = (...a) => { if (on && built && ctx.state === 'running') built[k](...a); };
  return api;
}
