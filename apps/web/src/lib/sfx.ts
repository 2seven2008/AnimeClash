'use client';
/**
 * Efeitos sonoros estilo mangá, sintetizados com Web Audio (sem arquivos).
 * O navegador só libera áudio depois de um toque/clique: até lá `sfx()` não toca nada.
 */

type Tone = { type?: OscillatorType; f: number; f2?: number; dur: number; vol: number; at?: number; a?: number };
type Noise = { type?: BiquadFilterType; f: number; f2?: number; dur: number; vol: number; at?: number; a?: number; q?: number };

const KEY = 'sfx-muted';
let ctx: AudioContext | null = null;
let out: GainNode | null = null;
let noiseBuf: AudioBuffer | null = null;
let muted = typeof localStorage !== 'undefined' && localStorage.getItem(KEY) === '1';

function audio(): AudioContext | null {
  if (!ctx) return null;
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}
function unlock() {
  if (ctx) return;
  ctx = new AudioContext();
  out = ctx.createGain();
  out.gain.value = muted ? 0 : 0.6;
  out.connect(ctx.createDynamicsCompressor()).connect(ctx.destination);
}
if (typeof window !== 'undefined') {
  window.addEventListener('pointerdown', unlock, { capture: true, once: true });
  window.addEventListener('keydown', unlock, { capture: true, once: true });
}

function env(c: AudioContext, g: GainNode, t: number, vol: number, a: number, dur: number) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  g.connect(out!);
}
function tone({ type = 'sine', f, f2, dur, vol, at = 0, a = 0.004 }: Tone) {
  const c = audio(); if (!c) return;
  const t = c.currentTime + at + 0.005, o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
  env(c, g, t, vol, a, dur);
  o.connect(g); o.start(t); o.stop(t + dur + 0.05);
}
function noise({ type = 'bandpass', f, f2, dur, vol, at = 0, a = 0.004, q = 1 }: Noise) {
  const c = audio(); if (!c) return;
  if (!noiseBuf) {
    noiseBuf = c.createBuffer(1, c.sampleRate, c.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const t = c.currentTime + at + 0.005, s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain();
  s.buffer = noiseBuf; s.loop = true;
  fl.type = type; fl.frequency.setValueAtTime(f, t); fl.Q.value = q;
  if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + dur);
  env(c, g, t, vol, a, dur);
  s.connect(fl).connect(g); s.start(t); s.stop(t + dur + 0.05);
}
const midi = (m: number) => 440 * 2 ** ((m - 69) / 12);
const taiko = (at = 0) => { tone({ f: 165, f2: 45, dur: 0.4, vol: 0.55, at }); noise({ type: 'lowpass', f: 500, dur: 0.06, vol: 0.3, at }); };
const PENTA = [64, 67, 69, 71, 74, 76, 79, 81];

const SOUNDS = {
  hover: () => noise({ type: 'highpass', f: 4000, dur: 0.03, vol: 0.05 }),
  /** pincelada */
  select: () => noise({ f: 900, f2: 4500, dur: 0.14, vol: 0.25, q: 0.8, a: 0.02 }),
  /** taiko */
  confirm: () => taiko(),
  /** virada de página (roleta) */
  tick: () => noise({ f: 2800, dur: 0.025, vol: 0.12, q: 2 }),
  /** `tier` = índice da raridade (0 comum … 6 secreto) */
  reveal: (tier = 0) => {
    noise({ f: 300, f2: 3500, dur: 0.32, vol: 0.3, q: 0.6, a: 0.2 });
    const hits = tier >= 5 ? 3 : tier >= 3 ? 2 : 1;
    for (let i = 0; i < hits; i++) taiko(0.3 + i * 0.16);
    if (tier >= 2) for (let i = 0; i <= tier; i++) tone({ type: 'sawtooth', f: midi(PENTA[i]), dur: 0.25, vol: 0.045, at: 0.4 + hits * 0.16 + i * 0.07, a: 0.002 });
  },
  /** bloco de madeira: últimos segundos */
  urgent: () => { tone({ f: 1250, dur: 0.04, vol: 0.18 }); tone({ type: 'square', f: 625, dur: 0.02, vol: 0.04 }); },
  /** gongo */
  timeout: () => { tone({ f: 98, dur: 1.6, vol: 0.3, a: 0.01 }); tone({ f: 147, dur: 1.2, vol: 0.14, a: 0.01 }); tone({ f: 233, dur: 0.9, vol: 0.08, a: 0.01 }); noise({ type: 'lowpass', f: 300, dur: 0.1, vol: 0.3 }); },
  /** outro jogador escolheu */
  opp: () => { noise({ f: 1500, dur: 0.05, vol: 0.14 }); tone({ f: 700, dur: 0.05, vol: 0.08 }); },
  count: (i = 0) => tone({ f: 900 + i * 120, dur: 0.04, vol: 0.18 }),
  stamp: () => { noise({ type: 'lowpass', f: 700, dur: 0.08, vol: 0.4 }); tone({ f: 120, f2: 60, dur: 0.15, vol: 0.3 }); },
  win: () => { [0, 0.16, 0.32, 0.6].forEach((a) => taiko(a)); [64, 67, 69, 71, 76].forEach((m, i) => tone({ type: 'sawtooth', f: midi(m), dur: 0.3, vol: 0.045, at: 0.8 + i * 0.08 })); },
  lose: () => { [76, 72, 69, 64].forEach((m, i) => tone({ type: 'sawtooth', f: midi(m), dur: 0.35, vol: 0.045, at: i * 0.22 })); tone({ f: 98, dur: 1.4, vol: 0.25, at: 0.9 }); },
};
export type SfxName = keyof typeof SOUNDS;

export function sfx(name: SfxName, arg?: number): void {
  if (muted || !ctx) return;
  try { SOUNDS[name](arg); } catch { /* áudio nunca pode quebrar o jogo */ }
}
export const isMuted = () => muted;
export function setMuted(m: boolean): void {
  muted = m;
  localStorage.setItem(KEY, m ? '1' : '0');
  if (out) out.gain.value = m ? 0 : 0.6;
}
