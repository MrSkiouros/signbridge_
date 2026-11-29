// Speaker recognition for "Παρέα" mode.
//
// 1. AudioTap keeps the last 30 s of microphone audio at 16 kHz.
// 2. Each person records a short voice sample (enrolment).
// 3. When someone speaks, the matching slice of audio is turned into a
//    "voice fingerprint" (embedding) and compared with the enrolled ones.
//
// Two engines:
//  - AI: WavLM-Base-Plus speaker-verification model (x-vectors) running
//    in the browser with Transformers.js. Downloaded once (~100 MB, cached).
//  - Light: a fast spectral fingerprint (log-mel average + pitch). Works
//    offline instantly, good enough to tell 2–4 clearly different voices apart.

const TF_URL = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/dist/transformers.web.min.js';
const MODEL_ID = 'Xenova/wavlm-base-plus-sv';
const SR = 16000;

export class AudioTap {
  constructor(seconds = 30) {
    this.buf = new Float32Array(SR * seconds);
    this.write = 0;      // total samples written
    this.t0 = 0;         // performance.now() at sample 0
    this.level = 0;
  }
  async start() {
    if (this.stream) return true;
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
    } catch { return false; }
    this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    const src = this.ctx.createMediaStreamSource(this.stream);
    const proc = this.ctx.createScriptProcessor(4096, 1, 1);
    const ratio = this.ctx.sampleRate / SR;
    this.t0 = performance.now();
    let frac = 0;
    proc.onaudioprocess = (e) => {
      const x = e.inputBuffer.getChannelData(0);
      let sum = 0;
      // linear-interpolation resampling to 16 kHz
      for (; frac < x.length - 1; frac += ratio) {
        const i = frac | 0, f = frac - i;
        const v = x[i] * (1 - f) + x[i + 1] * f;
        this.buf[this.write % this.buf.length] = v;
        this.write++;
        sum += v * v;
      }
      frac -= x.length;
      this.level = Math.min(1, Math.sqrt(sum / (x.length / ratio)) * 6);
    };
    src.connect(proc);
    proc.connect(this.ctx.destination);
    this.proc = proc;
    return true;
  }
  stop() { this.proc?.disconnect(); this.stream?.getTracks().forEach((t) => t.stop()); this.ctx?.close(); this.stream = null; }
  now() { return this.t0 + (this.write / SR) * 1000; }
  // audio between two performance.now() timestamps
  slice(fromMs, toMs) {
    const end = Math.min(this.write, Math.round(((toMs - this.t0) / 1000) * SR));
    const start = Math.max(end - this.buf.length + 1, Math.round(((fromMs - this.t0) / 1000) * SR), 0);
    if (end <= start) return new Float32Array(0);
    const out = new Float32Array(end - start);
    for (let k = start; k < end; k++) out[k - start] = this.buf[k % this.buf.length];
    return out;
  }
}

// ---------------------------------------------------------------- light engine
function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len, wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let j = 0; j < len / 2; j++) {
        const a = i + j, b = a + len / 2;
        const tr = re[b] * cr - im[b] * ci, ti = re[b] * ci + im[b] * cr;
        re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
        const nr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = nr;
      }
    }
  }
}
const NFFT = 512, NMEL = 32;
const melFilters = (() => {
  const mel = (f) => 2595 * Math.log10(1 + f / 700), inv = (m) => 700 * (10 ** (m / 2595) - 1);
  const pts = Array.from({ length: NMEL + 2 }, (_, i) => inv(mel(80) + ((mel(7600) - mel(80)) * i) / (NMEL + 1)));
  const bins = pts.map((f) => Math.floor(((NFFT + 1) * f) / SR));
  return Array.from({ length: NMEL }, (_, m) => {
    const w = new Float32Array(NFFT / 2 + 1);
    for (let k = bins[m]; k < bins[m + 1]; k++) w[k] = (k - bins[m]) / Math.max(1, bins[m + 1] - bins[m]);
    for (let k = bins[m + 1]; k < bins[m + 2]; k++) w[k] = (bins[m + 2] - k) / Math.max(1, bins[m + 2] - bins[m + 1]);
    return w;
  });
})();
function pitch(frame) {
  // autocorrelation pitch in 75–400 Hz
  let best = 0, lag = 0;
  for (let l = Math.floor(SR / 400); l <= Math.floor(SR / 75); l++) {
    let s = 0;
    for (let i = 0; i + l < frame.length; i++) s += frame[i] * frame[i + l];
    if (s > best) { best = s; lag = l; }
  }
  return lag ? SR / lag : 0;
}
export function lightEmbed(audio) {
  const hop = 256, acc = new Float64Array(NMEL), acc2 = new Float64Array(NMEL);
  let n = 0; const pitches = [];
  const win = Float32Array.from({ length: NFFT }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / NFFT));
  for (let s = 0; s + NFFT <= audio.length; s += hop) {
    let e = 0; for (let i = 0; i < NFFT; i++) e += audio[s + i] ** 2;
    if (Math.sqrt(e / NFFT) < 0.01) continue; // skip silence
    const re = new Float32Array(NFFT), im = new Float32Array(NFFT);
    for (let i = 0; i < NFFT; i++) re[i] = audio[s + i] * win[i];
    fft(re, im);
    const pw = new Float32Array(NFFT / 2 + 1);
    for (let k = 0; k <= NFFT / 2; k++) pw[k] = re[k] * re[k] + im[k] * im[k];
    melFilters.forEach((w, m) => { let v = 0; for (let k = 0; k < w.length; k++) v += w[k] * pw[k]; const l = Math.log(v + 1e-8); acc[m] += l; acc2[m] += l * l; });
    n++;
    if (n % 4 === 0) { const p = pitch(audio.subarray(s, s + NFFT)); if (p) pitches.push(p); }
  }
  if (n < 8) return null;
  const mean = Array.from(acc, (v) => v / n);
  const std = Array.from(acc2, (v, i) => Math.sqrt(Math.max(0, v / n - mean[i] ** 2)));
  const mu = mean.reduce((a, b) => a + b, 0) / NMEL;
  pitches.sort((a, b) => a - b);
  const f0 = pitches.length ? pitches[pitches.length >> 1] : 150;
  // spectral shape (mean removed), its variation, and pitch (weighted)
  return [...mean.map((v) => v - mu), ...std.map((v) => v * 0.5), Math.log(f0) * 6];
}

// ---------------------------------------------------------------- AI engine
let ai = null;
export async function loadAI(onProgress) {
  if (ai) return ai;
  const url = TF_URL; // kept in a variable so the bundler leaves it as a runtime import
  const T = await import(/* @vite-ignore */ url);
  const opts = { dtype: 'q8', progress_callback: (p) => onProgress?.(p) };
  const processor = await T.AutoProcessor.from_pretrained(MODEL_ID, opts);
  const model = await T.AutoModel.from_pretrained(MODEL_ID, opts);
  ai = {
    async embed(audio) {
      const inputs = await processor(audio);
      const { embeddings } = await model(inputs);
      return Array.from(embeddings.data);
    },
  };
  return ai;
}
export const aiReady = () => !!ai;

// ---------------------------------------------------------------- matching
const norm = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };
const cos = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);

const dist = (a, b) => Math.sqrt(a.reduce((s, x, i) => s + (x - b[i]) ** 2, 0));

export class VoiceBook {
  constructor() { this.people = new Map(); } // name → { light, ai, spread }
  async enrol(name, audio) {
    const e = { light: lightEmbed(audio), ai: ai ? await ai.embed(audio) : null };
    if (!e.light) throw new Error('Δεν ακούστηκε αρκετή φωνή. Μίλα λίγο περισσότερο.');
    // how much this person's own fingerprint varies: compare the two halves
    // of the sample. Used to decide when a new voice is "too far" = unknown.
    const h = audio.length >> 1;
    const a = lightEmbed(audio.subarray(0, h)), b = lightEmbed(audio.subarray(h));
    e.spread = a && b ? dist(a, b) : null;
    this.people.set(name, e);
    return e;
  }
  get size() { return this.people.size; }
  // a corrected or confirmed utterance nudges that person's fingerprint
  async adapt(name, audio, weight = 0.25) {
    const p = this.people.get(name);
    if (!p || audio.length < SR * 0.8) return false;
    const l = lightEmbed(audio);
    if (!l) return false;
    p.light = p.light.map((x, i) => x * (1 - weight) + l[i] * weight);
    if (p.ai && ai) { const q = await ai.embed(audio); p.ai = p.ai.map((x, i) => x * (1 - weight) + q[i] * weight); }
    return true;
  }
  async identify(audio) {
    if (this.people.size === 0 || audio.length < SR * 0.6) return null;
    const useAI = ai && [...this.people.values()].every((p) => p.ai);
    if (useAI) {
      const q = norm(await ai.embed(audio));
      let best = null;
      for (const [name, p] of this.people) { const s = cos(q, norm(p.ai)); if (!best || s > best.score) best = { name, score: s }; }
      // WavLM: same speaker ≈ 0.9+, different ≈ 0.6–0.8 (threshold is data-dependent)
      return best && best.score >= 0.82 ? { ...best, engine: 'AI' } : { name: null, score: best?.score ?? 0, engine: 'AI' };
    }
    const qv = lightEmbed(audio);
    if (!qv) return null;
    // centre on the enrolled set so differences between people dominate
    const all = [...this.people.values()].map((p) => p.light);
    const mean = qv.map((_, i) => all.reduce((s, v) => s + v[i], 0) / all.length);
    const centre = (v) => norm(v.map((x, i) => x - (all.length > 1 ? mean[i] : 0)));
    const q = centre(qv);
    const ranked = [...this.people].map(([name, p]) => ({ name, score: cos(q, centre(p.light)), d: dist(qv, p.light), spread: p.spread })).sort((a, b) => b.score - a.score);
    const best = ranked[0], second = ranked[1];
    // unknown when the voice is far from everyone enrolled (relative to how
    // much the enrolled voice varies with itself), or when two people tie
    // calibrated on synthetic voices: same speaker ≈ 1.8–2.2, other ≈ 2.6+;
    // short clips are noisier, so they get a little more room
    const limit = Math.max(2.5, 1.1 * (best.spread || 0)) * (audio.length < SR * 2 ? 1.15 : 1);
    if (best.d > limit) return { name: null, score: best.score, engine: 'light', why: 'far' };
    if (second && best.score - second.score < 0.05) return { name: null, score: best.score, engine: 'light', why: 'tie' };
    return { name: best.name, score: best.score, engine: 'light' };
  }
}
