// Νόημα — microphone input (streaming Greek speech recognition) and speech output.
//
// Streaming strategy: the Web Speech API returns "interim" hypotheses that keep
// changing. A word is committed for signing as soon as it has been the same in
// two consecutive hypotheses AND is not the last word (the last word is still
// being spoken). The rest is committed when the engine marks the result final.
// This lets the avatar start signing ~1 word behind the speaker instead of
// waiting for the whole sentence.

const SR = window.SpeechRecognition || window.webkitSpeechRecognition;

export const speechSupported = !!SR;

export const trackInputSupported = (() => {
  // Chrome/Edge 135+ desktop accept an audio track in start(); Android Chrome does not (yet)
  const m = navigator.userAgent.match(/(?:Chrome|Edg)\/(\d+)/);
  return !!SR && !!m && +m[1] >= 135 && !/Android|Mobile/i.test(navigator.userAgent);
})();

export class Listener {
  constructor({ lang = 'el-GR', onInterim, onCommit, onFinal, onState, onError, onSpeechStart, onEvent } = {}) {
    this.lang = lang;
    this.cb = { onInterim, onCommit, onFinal, onState, onError, onSpeechStart, onEvent };
    this.want = false;     // user wants the mic on
    this.paused = false;   // temporarily paused (e.g. while TTS speaks)
    this.rec = null;
    this.seg = new Map();  // result index → { committed, prev[] }
    this.wordId = 0;
    this.restartDelay = 150;
    this.stats = { starts: 0, restarts: 0, errors: {}, finals: 0, dupes: 0, watchdog: 0 };
    this.lastFinal = { norm: '', at: 0 };
    this.lastEventAt = 0;
    this.track = null;     // optional cleaned/boosted mic track (desktop)
    // watchdog: some devices stop delivering events without ever firing 'end'
    setInterval(() => {
      if (this.want && !this.paused && this.rec && performance.now() - this.lastEventAt > 25000) {
        this.stats.watchdog++; this.log('watchdog-restart');
        try { this.rec.abort(); } catch {}
      }
    }, 5000);
  }

  log(type, data) { this.lastEventAt = performance.now(); this.cb.onEvent?.({ t: Math.round(performance.now()), type, ...data }); }

  makeRec() {
    const r = new SR();
    r.lang = this.lang;
    r.continuous = true;
    r.interimResults = true;
    r.maxAlternatives = 1;
    r.onstart = () => { this.restartDelay = 150; this.log('start'); this.cb.onState?.('listening'); };
    r.onaudiostart = () => this.log('audiostart');
    r.onsoundstart = () => this.log('soundstart');
    r.onspeechstart = () => { this.log('speechstart'); this.cb.onSpeechStart?.(); };
    r.onspeechend = () => this.log('speechend');
    r.onresult = (e) => this.handle(e);
    r.onnomatch = () => this.log('nomatch');
    r.onerror = (e) => {
      this.stats.errors[e.error] = (this.stats.errors[e.error] || 0) + 1;
      this.log('error', { error: e.error });
      if (e.error === 'no-speech' || e.error === 'aborted') return;
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') { this.want = false; }
      // mic briefly busy or network hiccup: keep trying quietly (onend restarts)
      if ((e.error === 'audio-capture' || e.error === 'network') && (this.stats.errors[e.error] % 5) !== 1) return;
      this.cb.onError?.(e.error);
    };
    r.onend = () => {
      this.log('end');
      this.flushOpen();
      this.rec = null;
      // Chrome stops after silence / ~60 s (phones: after every sentence): restart transparently
      if (this.want && !this.paused) {
        this.stats.restarts++;
        setTimeout(() => this.want && !this.paused && this.startRec(), this.restartDelay);
        this.restartDelay = Math.min(2000, this.restartDelay * 1.6);
      } else this.cb.onState?.(this.paused ? 'paused' : 'off');
    };
    return r;
  }

  startRec() {
    if (this.rec) return;
    this.seg = new Map();
    this.stats.starts++;
    try {
      this.rec = this.makeRec();
      if (this.track && this.track.readyState === 'live') {
        try { this.rec.start(this.track); this.log('start-call', { input: 'track' }); return; }
        catch (err) { this.log('track-unsupported', { msg: String(err.message || err) }); this.track = null; this.rec = this.makeRec(); }
      }
      this.rec.start(); this.log('start-call', { input: 'mic' });
    } catch (err) { this.rec = null; this.log('start-failed', { msg: String(err.message || err) }); this.cb.onError?.(String(err.message || err)); }
  }

  start(track = null) { if (!SR) return this.cb.onError?.('unsupported'); this.track = track; this.want = true; this.paused = false; this.restartDelay = 150; this.startRec(); }
  stop() { this.want = false; this.paused = false; this.rec?.stop(); }
  pause() { if (!this.want) return; this.paused = true; this.rec?.abort(); }
  resume() { if (!this.want) return; this.paused = false; this.startRec(); }

  words(text) { return text.trim().split(/\s+/).filter(Boolean); }

  handle(e) {
    let interim = '';
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const res = e.results[i];
      const text = res[0].transcript;
      const st = this.seg.get(i) || { committed: 0, prev: [] };
      const ws = this.words(text);
      if (res.isFinal) {
        if (st.done) continue; // some phones resend finals that were already handled
        st.done = true;
        const hadCommitted = st.committed > 0;
        let fresh = ws.slice(st.committed);
        // Android: a new final may repeat the previous one ("γεια" → "γεια σου") or be identical
        const norm = ws.map(normaliseLite).join(' ');
        const prev = this.lastFinal;
        if (prev.norm && performance.now() - prev.at < 4000 && st.committed === 0) {
          if (norm === prev.norm) { fresh = []; this.stats.dupes++; }
          else if (norm.startsWith(prev.norm + ' ')) { fresh = ws.slice(prev.norm.split(' ').length); this.stats.dupes++; }
        }
        this.commit(fresh);
        st.committed = ws.length;
        this.lastFinal = { norm, at: performance.now() };
        this.stats.finals++;
        this.log('final', { text: text.trim(), conf: +(res[0].confidence || 0).toFixed(2), idx: i, n: e.results.length, dup: !hadCommitted && fresh.length < ws.length });
        const deduped = !hadCommitted && fresh.length < ws.length;
        if (fresh.length || hadCommitted) this.cb.onFinal?.(deduped ? fresh.join(' ') : text.trim(), res[0].confidence);
        this.seg.set(i, st);
        continue;
      }
      // stable-prefix commit: same as last hypothesis and not the last word
      let k = st.committed;
      while (k < ws.length - 1 && st.prev[k] && normaliseLite(st.prev[k]) === normaliseLite(ws[k])) k++;
      if (k > st.committed) { this.commit(ws.slice(st.committed, k)); st.committed = k; }
      st.prev = ws;
      this.seg.set(i, st);
      interim += (interim ? ' ' : '') + ws.slice(st.committed).join(' ');
    }
    this.log('interim', { text: interim.slice(0, 80) });
    this.cb.onInterim?.(interim);
  }

  flushOpen() {
    // engine stopped mid-utterance: commit whatever was heard
    for (const st of this.seg.values()) if (!st.done && st.prev.length > st.committed) { this.commit(st.prev.slice(st.committed)); st.committed = st.prev.length; }
    this.cb.onInterim?.('');
  }

  commit(ws) {
    if (!ws.length) return;
    this.cb.onCommit?.(ws.map((text) => ({ text, id: ++this.wordId })));
  }

  // typed input from the hearing person (also used when no microphone is available)
  inject(text) {
    const ws = this.words(text);
    this.commit(ws);
    this.cb.onFinal?.(text.trim(), 1);
  }
}

// Desktop "clear voice" chain for speech recognition (Chrome/Edge 135+):
// mic (with the browser's own echo/noise/gain processing) → high-pass 100 Hz
// (rumble, AC hum) → boost → limiter, handed to recognition as an audio track.
export class VoiceChain {
  async start(boost = 2) {
    this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    this.ctx.resume?.().catch(() => {});
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
    const src = this.ctx.createMediaStreamSource(this.stream);
    const hp = this.ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 100;
    this.gain = this.ctx.createGain(); this.gain.gain.value = boost;
    const lim = this.ctx.createDynamicsCompressor(); lim.threshold.value = -6; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.003; lim.release.value = 0.1;
    this.an = this.ctx.createAnalyser(); this.an.fftSize = 512;
    const dst = this.ctx.createMediaStreamDestination();
    src.connect(hp).connect(this.gain).connect(lim).connect(dst);
    lim.connect(this.an);
    this.buf = new Float32Array(this.an.fftSize);
    return dst.stream.getAudioTracks()[0];
  }
  level() { if (!this.an) return 0; this.an.getFloatTimeDomainData(this.buf); let q = 0; for (const v of this.buf) q += v * v; return Math.min(1, Math.sqrt(q / this.buf.length) * 6); }
  setBoost(b) { if (this.gain) this.gain.gain.value = b; }
  stop() { this.stream?.getTracks().forEach((t) => t.stop()); this.stream = null; this.ctx?.close().catch(() => {}); this.ctx = null; this.an = null; }
}

function normaliseLite(w) { return w.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[.,;!?·…"«»]/g, ''); }

// Microphone level meter (visual cue that sound is being picked up).
// Uses the browser's echo cancellation / noise suppression / auto gain.
// Room noise: raw microphone (no suppression, no auto gain) so the number
// reflects the real room. Noise floor = quiet moments (15th percentile of the
// last ~4 s); speech = loud moments (90th percentile). Levels in dBFS, approximate.
export function noiseClass(floor) {
  if (floor == null) return null;
  return floor > -36 ? 'high' : floor > -48 ? 'mid' : 'low';
}
const NOISE_WORKLET = `registerProcessor('fulltable-rms', class extends AudioWorkletProcessor {
  constructor() { super(); this.sum = 0; this.n = 0; }
  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    if (ch) { for (let i = 0; i < ch.length; i++) this.sum += ch[i] * ch[i]; this.n += ch.length; }
    if (this.n >= sampleRate / 40) { this.port.postMessage(Math.sqrt(this.sum / this.n)); this.sum = 0; this.n = 0; }
    return true;
  }
});`;
export class NoiseMeter {
  constructor() { this.hist = []; }
  // RMS is computed on the audio thread (AudioWorklet, one value per 25 ms of
  // audio), so a busy 3D frame on the main thread cannot starve the meter.
  async start(onUpdate, { ms = 0 } = {}) {
    if (!navigator.mediaDevices?.getUserMedia) return false;
    try {
      // create the audio context first, while the tap still counts as a user gesture (phones)
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      this.ctx.resume?.().catch(() => {});
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 } });
      if (this.ctx.state === 'suspended') await Promise.race([this.ctx.resume().catch(() => {}), new Promise((r) => setTimeout(r, 300))]);
      const url = URL.createObjectURL(new Blob([NOISE_WORKLET], { type: 'text/javascript' }));
      await this.ctx.audioWorklet.addModule(url);
      URL.revokeObjectURL(url);
      this.node = new AudioWorkletNode(this.ctx, 'fulltable-rms');
      this.ctx.createMediaStreamSource(this.stream).connect(this.node);
      const sink = this.ctx.createGain(); sink.gain.value = 0; this.node.connect(sink).connect(this.ctx.destination); // keep the graph pulling
    } catch { this.stop(); return false; }
    this.hist = [];
    let lastEmit = 0, blocks = 0;
    const need = ms ? Math.ceil(ms / 25) : 0;
    return new Promise((resolve) => {
      this.node.port.onmessage = (e) => {
        const rms = e.data;
        this.hist.push(20 * Math.log10(rms + 1e-9)); if (this.hist.length > 160) this.hist.shift(); // last ~4 s
        blocks++;
        const now = performance.now();
        if (onUpdate && now - lastEmit > 250) { lastEmit = now; onUpdate({ level: Math.min(1, rms * 6), ...this.summary() }); }
        if (need && blocks >= need) { const r = this.summary(); this.stop(); resolve(r); }
      };
      if (!need) resolve(true);
      // never hang the caller: if the audio thread doesn't deliver (suspended context,
      // busy phone), give back whatever was measured
      else setTimeout(() => { if (this.stream) { const r = this.summary(); this.stop(); resolve(r); } }, ms + 1500);
    });
  }
  summary() {
    if (this.hist.length < 12) return { floor: null, speech: null, snr: null, cls: null };
    const a = [...this.hist].sort((x, y) => x - y);
    const floor = a[Math.floor(a.length * 0.15)], speech = a[Math.floor(a.length * 0.9)];
    return { floor, speech, snr: speech - floor, cls: noiseClass(floor) };
  }
  stop() {
    if (this.node) this.node.port.onmessage = null;
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null; this.node = null;
    this.ctx?.close().catch(() => {}); this.ctx = null;
  }
}

export class Meter {
  async start(onLevel) {
    if (!navigator.mediaDevices?.getUserMedia) return false;
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      const src = this.ctx.createMediaStreamSource(this.stream);
      const an = this.ctx.createAnalyser();
      an.fftSize = 512;
      src.connect(an);
      const buf = new Float32Array(an.fftSize);
      const tick = () => {
        if (!this.stream) return;
        an.getFloatTimeDomainData(buf);
        let sum = 0; for (const v of buf) sum += v * v;
        const rms = Math.sqrt(sum / buf.length);
        onLevel(Math.min(1, rms * 6));
        this.raf = requestAnimationFrame(tick);
      };
      tick();
      return true;
    } catch { return false; }
  }
  stop() {
    cancelAnimationFrame(this.raf);
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.ctx?.close();
  }
}

// Speech output for the Deaf user's replies. The mic is paused while speaking
// so the app does not transcribe and sign its own voice.
export function voicesFor(lang = 'el') {
  if (!('speechSynthesis' in window)) return [];
  return speechSynthesis.getVoices().filter((x) => x.lang?.toLowerCase().startsWith(lang));
}
import { speakNeural, stopNeural, neural } from './neuralvoice.js';
// 'device' = the phone's own voice, 'neural' = our Greek Piper voice (falls back to the device voice if it fails)
// preferLocal: the team put the Piper model in voice/, so in 'auto' it is used even when the device has a Greek voice
export const voicePref = { engine: 'auto', preferLocal: false };
export function speak(text, opts = {}) {
  const { lang = 'el' } = opts;
  const greekDevice = hasGreekVoice();
  const wantNeural = lang === 'el' && (voicePref.engine === 'neural' || (voicePref.engine === 'auto' && neural.ready && (!greekDevice || voicePref.preferLocal)));
  if (wantNeural) return speakNeural(text, opts).then((ok) => ok || speakDevice(text, opts));
  return speakDevice(text, opts);
}
export { stopNeural };
function speakDevice(text, { rate = 1, pitch = 1, voice = '', lang = 'el', listener } = {}) {
  return new Promise((resolve) => {
    if (!('speechSynthesis' in window)) return resolve(false);
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang === 'en' ? 'en-GB' : 'el-GR';
    u.rate = rate;
    u.pitch = pitch;
    const list = voicesFor(lang);
    const v = list.find((x) => x.voiceURI === voice) || list[0];
    if (v) u.voice = v;
    else if (lang === 'el' && speechSynthesis.getVoices().length) return resolve(false); // no Greek voice: don't read Greek with an English one
    listener?.pause();
    // some systems (e.g. Linux without a speech engine) never fire onend:
    // never leave the microphone paused — resume after the expected duration
    let done = false;
    const finish = (ok) => { if (done) return; done = true; clearTimeout(guard); listener?.resume(); resolve(ok); };
    const guard = setTimeout(() => finish(speechSynthesis.speaking), 1500 + text.length * 110 / rate);
    u.onend = () => finish(true);
    u.onerror = () => finish(false);
    speechSynthesis.cancel();
    speechSynthesis.speak(u);
  });
}
export function hasGreekVoice() {
  return 'speechSynthesis' in window && speechSynthesis.getVoices().some((x) => x.lang?.toLowerCase().startsWith('el'));
}
