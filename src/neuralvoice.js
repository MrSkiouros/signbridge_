// Neural Greek voice, fully in the browser: espeak-ng phonemizer (WASM) + Piper VITS model (ONNX Runtime Web).
// Voice: Piper «el_GR-rapunzelina-low» (rhasspy/piper-voices, MIT). Files are served from ./voice/ when present
// (offline demo), otherwise the model is downloaded once from Hugging Face and kept in the browser cache.
const BASE = new URL('voice/', location.href).href;
const NAME = 'el_GR-rapunzelina-low.onnx';
const HF = 'https://huggingface.co/rhasspy/piper-voices/resolve/v1.0.0/el/el_GR/rapunzelina/low/' + NAME;
const CACHE = 'fulltable-voice-v1';
const DEFAULT_CFG = { espeak: { voice: 'el' }, inference: { noise_scale: 0.667, length_scale: 1, noise_w: 0.8 }, audio: { sample_rate: 16000 }, num_speakers: 1 };

let ort = null, session = null, cfg = null, loading = null, ctx = null, phonemizerReady = null;
export const neural = { ready: false, error: '', source: '' };

function loadScript(src) {
  return new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('δεν φορτώθηκε ' + src)); document.head.append(s); });
}

async function fetchCached(urls, onProgress) {
  let cache = null;
  try { cache = await caches.open(CACHE); } catch {}
  for (const url of urls) {
    try {
      const hit = cache && (await cache.match(url));
      if (hit) { neural.source = url; return await hit.arrayBuffer(); }
      const r = await fetch(url);
      if (!r.ok) continue;
      const total = +r.headers.get('content-length') || 0;
      const reader = r.body.getReader(); const parts = []; let got = 0;
      for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); got += value.length; onProgress?.(got, total); }
      const buf = new Uint8Array(got); let o = 0; for (const p of parts) { buf.set(p, o); o += p.length; }
      try { await cache?.put(url, new Response(buf, { headers: { 'content-type': 'application/octet-stream' } })); } catch {}
      neural.source = url; return buf.buffer;
    } catch {}
  }
  throw new Error('Δεν βρέθηκε το μοντέλο φωνής (ούτε τοπικά ούτε online).');
}

export function loadNeural(onProgress) {
  if (loading) return loading;
  loading = (async () => {
    const ph = phonemizerAssets();
    ort = await import(/* @vite-ignore */ BASE + 'ort.wasm.min.mjs');
    ort.env.wasm.wasmPaths = BASE;
    ort.env.wasm.numThreads = 1;              // no SharedArrayBuffer needed (works on any static host)
    try { const j = await fetchCached([BASE + NAME + '.json', HF + '.json']); cfg = { ...DEFAULT_CFG, ...JSON.parse(new TextDecoder().decode(j)) }; } catch { cfg = DEFAULT_CFG; }
    const model = await fetchCached([BASE + NAME, HF], onProgress);
    session = await ort.InferenceSession.create(new Uint8Array(model), { executionProviders: ['wasm'] });
    await ph;
    neural.ready = true; neural.error = '';
  })().catch((e) => { neural.error = e.message || String(e); loading = null; throw e; });
  return loading;
}

// phonemizer assets are fetched once and handed to every run (no 18 MB re-download per sentence)
let pAssets = null;
function phonemizerAssets() {
  return (pAssets ||= (async () => {
    const [wasm, data] = await Promise.all([fetchBuf(BASE + 'piper_phonemize.wasm'), fetchBuf(BASE + 'piper_phonemize.data')]);
    await (phonemizerReady ||= loadScript(BASE + 'piper_phonemize.js'));
    return { wasm, data };
  })().catch((e) => { pAssets = null; throw e; }));
}
async function fetchBuf(url) {
  let cache = null; try { cache = await caches.open(CACHE); } catch {}
  const hit = cache && (await cache.match(url));
  if (hit) return hit.arrayBuffer();
  const r = await fetch(url); if (!r.ok) throw new Error('λείπει ' + url.split('/').pop());
  const b = await r.arrayBuffer();
  try { await cache?.put(url, new Response(b.slice(0))); } catch {}
  return b;
}

export async function phonemize(text, voice = 'el') {
  const { wasm, data } = await phonemizerAssets();
  return new Promise((resolve, reject) => {
    // eslint-disable-next-line no-undef
    createPiperPhonemize({
      wasmBinary: wasm,
      getPreloadedPackage: () => data,
      print: (d) => { try { resolve(JSON.parse(d).phoneme_ids); } catch (e) { reject(e); } },
      printErr: (m) => reject(new Error(m)),
      locateFile: (u) => BASE + u.split('/').pop(),
    }).then((m) => m.callMain(['-l', voice, '--input', JSON.stringify([{ text }]), '--espeak_data', '/espeak-ng-data']), reject);
  });
}

// split long text into sentences so the first one plays quickly
const sentences = (t) => (t.match(/[^.!;?…\n]+[.!;?…]*/g) || [t]).map((s) => s.trim()).filter(Boolean);

export async function synth(text, rate = 1) {
  await loadNeural();
  const ids = await phonemize(text, cfg.espeak?.voice || 'el');
  const inf = cfg.inference || DEFAULT_CFG.inference;
  const feeds = {
    input: new ort.Tensor('int64', BigInt64Array.from(ids.map(BigInt)), [1, ids.length]),
    input_lengths: new ort.Tensor('int64', BigInt64Array.from([BigInt(ids.length)]), [1]),
    scales: new ort.Tensor('float32', Float32Array.from([inf.noise_scale, inf.length_scale / Math.max(0.5, rate), inf.noise_w]), [3]),
  };
  if ((cfg.num_speakers || 1) > 1) feeds.sid = new ort.Tensor('int64', BigInt64Array.from([0n]), [1]);
  const out = await session.run(feeds);
  return { pcm: out.output.data, rate: cfg.audio?.sample_rate || 16000 };
}

let current = null;
export function stopNeural() { try { current?.stop(); } catch {} current = null; }

// Speak sentence by sentence (synthesise the next while the current one plays). Resolves true when finished.
export async function speakNeural(text, { rate = 1, listener } = {}) {
  try {
    await loadNeural();
    ctx ||= new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') await ctx.resume();
    stopNeural();
    listener?.pause();
    const parts = sentences(text);
    let next = synth(parts[0], rate);
    for (let i = 0; i < parts.length; i++) {
      const { pcm, rate: sr } = await next;
      if (i + 1 < parts.length) next = synth(parts[i + 1], rate);
      const buf = ctx.createBuffer(1, pcm.length, sr); buf.copyToChannel(pcm, 0);
      const src = ctx.createBufferSource(); src.buffer = buf; src.connect(ctx.destination);
      current = src;
      await new Promise((r) => { src.onended = r; src.start(); });
    }
    return true;
  } catch (e) {
    neural.error = e.message || String(e);
    return false;
  } finally { current = null; listener?.resume(); }
}
