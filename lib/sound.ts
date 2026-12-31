"use client";
// أصوات خفيفة بدون ملفات (Web Audio)
let ctx: AudioContext | null = null;
let muted: boolean | null = null;
export function isMuted(): boolean {
  if (muted == null)
    try {
      muted = localStorage.getItem("nawa_mute") === "1";
    } catch {
      muted = false;
    }
  return muted;
}
export function setMuted(v: boolean) {
  muted = v;
  try {
    localStorage.setItem("nawa_mute", v ? "1" : "0");
  } catch {}
}
function ac() {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    const C = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!C) return null;
    ctx = new C();
  }
  if (ctx.state === "suspended") ctx.resume().catch(() => {});
  return ctx;
}
function tone(freq: number, start: number, dur: number, type: OscillatorType = "sine", vol = 0.15) {
  if (isMuted()) return;
  const c = ac();
  if (!c) return;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.value = freq;
  const t = c.currentTime + start;
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(c.destination);
  o.start(t);
  o.stop(t + dur + 0.05);
}
export const sounds = {
  unlock() { ac(); },
  tick() { tone(880, 0, 0.08, "square", 0.05); },
  start() { [523, 659, 784].forEach((f, i) => tone(f, i * 0.1, 0.25, "triangle")); },
  finish() { tone(660, 0, 0.15, "sine"); tone(990, 0.12, 0.25, "sine"); },
  chat() { tone(1200, 0, 0.08, "sine", 0.08); tone(1500, 0.08, 0.1, "sine", 0.08); },
  error() { tone(220, 0, 0.25, "sawtooth", 0.08); },
  timeUp() { [440, 349, 262].forEach((f, i) => tone(f, i * 0.18, 0.35, "triangle", 0.18)); },
  turn() { tone(784, 0, 0.12, "sine", 0.12); tone(1047, 0.1, 0.2, "sine", 0.12); },
  place() { tone(420, 0, 0.09, "triangle", 0.16); },
  drop() { tone(300, 0, 0.1, "triangle", 0.16); tone(190, 0.22, 0.12, "triangle", 0.2); },
  card() { tone(620, 0, 0.05, "triangle", 0.1); tone(480, 0.04, 0.06, "triangle", 0.08); },
  dice() { [310, 420, 280, 390].forEach((f, i) => tone(f, i * 0.06, 0.05, "square", 0.04)); },
  hit() { tone(330, 0, 0.14, "sawtooth", 0.07); tone(196, 0.1, 0.22, "sawtooth", 0.07); },
  home() { [659, 880, 1175].forEach((f, i) => tone(f, i * 0.08, 0.18, "sine", 0.13)); },
  uno() { tone(880, 0, 0.12, "square", 0.05); tone(1320, 0.1, 0.22, "square", 0.05); },
  lose() { [392, 330, 262].forEach((f, i) => tone(f, i * 0.16, 0.28, "sine", 0.12)); },
  win() { [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, i * 0.13, 0.3, "triangle", 0.18)); },
};
