// audio.js — all sound is synthesized with WebAudio: UI blips, footsteps,
// weapon hits, crits, healing chimes, phase horns and level-up fanfares.
// No audio files, nothing loaded. Created lazily on first user gesture.

let ctx = null;
let muted = false;

export function setMuted(m) { muted = m; }
export function isMuted() { return muted; }

function ac() {
  if (!ctx) {
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; }
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, type = 'sine', vol = 0.16, slideTo = null, delay = 0) {
  if (muted) return;
  const a = ac(); if (!a) return;
  const t = a.currentTime + delay;
  const osc = a.createOscillator();
  const gain = a.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t + dur);
  gain.gain.setValueAtTime(vol, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(gain).connect(a.destination);
  osc.start(t); osc.stop(t + dur + 0.02);
}

function noise(dur, vol = 0.2, freq = 900, delay = 0) {
  if (muted) return;
  const a = ac(); if (!a) return;
  const t = a.currentTime + delay;
  const len = Math.max(1, Math.floor(a.sampleRate * dur));
  const buf = a.createBuffer(1, len, a.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = a.createBufferSource(); src.buffer = buf;
  const filter = a.createBiquadFilter(); filter.type = 'bandpass'; filter.frequency.value = freq;
  const gain = a.createGain(); gain.gain.value = vol;
  src.connect(filter).connect(gain).connect(a.destination);
  src.start(t);
}

export const sfx = {
  select()   { tone(660, 0.07, 'triangle', 0.10); tone(880, 0.08, 'triangle', 0.08, null, 0.05); },
  cancel()   { tone(420, 0.09, 'triangle', 0.09, 300); },
  cursor()   { tone(520, 0.04, 'sine', 0.05); },
  step()     { noise(0.05, 0.06, 500); },
  wing()     { noise(0.16, 0.10, 1400); },
  swing()    { noise(0.14, 0.16, 2400); },
  bow()      { tone(300, 0.16, 'sawtooth', 0.05, 900); noise(0.1, 0.08, 3000); },
  magic()    { tone(880, 0.3, 'sine', 0.12, 220); tone(1320, 0.24, 'triangle', 0.07, 440, 0.04); },
  hit()      { noise(0.16, 0.26, 700); tone(140, 0.16, 'square', 0.10, 70); },
  crit()     { noise(0.28, 0.34, 1100); tone(1200, 0.3, 'sawtooth', 0.10, 200); tone(90, 0.34, 'square', 0.16, 45, 0.02); },
  miss()     { noise(0.18, 0.10, 3200); },
  heal()     { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.34, 'sine', 0.10, null, i * 0.09)); },
  poison()   { tone(392, 0.3, 'sine', 0.10, 196); tone(370, 0.3, 'sine', 0.08, 185, 0.12); },
  fall()     { tone(330, 0.7, 'triangle', 0.14, 82); noise(0.4, 0.12, 300, 0.1); },
  hornPlayer() { tone(392, 0.32, 'triangle', 0.14); tone(523, 0.42, 'triangle', 0.14, null, 0.16); },
  hornEnemy()  { tone(233, 0.4, 'sawtooth', 0.07); tone(220, 0.55, 'sawtooth', 0.07, null, 0.18); },
  levelup()  { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.4, 'triangle', 0.13, null, i * 0.11)); },
  victory()  { [392, 523, 659, 784, 659, 784, 1047].forEach((f, i) => tone(f, 0.5, 'triangle', 0.13, null, i * 0.17)); },
  defeat()   { [392, 370, 349, 311].forEach((f, i) => tone(f, 0.65, 'triangle', 0.13, null, i * 0.3)); },
  tonic()    { tone(700, 0.12, 'sine', 0.10, 1050); tone(1050, 0.18, 'sine', 0.09, null, 0.1); },
};
