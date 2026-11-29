// SignBridge — sign → speech (prototype).
// The phone's front camera watches the Deaf user. MediaPipe Holistic gives body
// and hand landmarks; we turn every frame into a small feature vector (hand
// positions relative to the shoulders + hand shape), cut the stream into single
// signs (hands drop or pause), and match each sign against examples recorded by
// the user or the team (nearest neighbour with dynamic time warping).
// Everything runs on the device; no video is stored, only landmark numbers.

const MP_BASE = 'mp/';
let holisticP = null;
function loadScript(src) {
  return new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('Δεν φορτώθηκε το ' + src)); document.head.append(s); });
}
export async function getHolistic() {
  if (!holisticP) holisticP = (async () => {
    if (!window.Holistic) await loadScript(MP_BASE + 'holistic.js');
    const h = new window.Holistic({ locateFile: (f) => MP_BASE + f });
    h.setOptions({ modelComplexity: 0, smoothLandmarks: true, refineFaceLandmarks: false, minDetectionConfidence: 0.5, minTrackingConfidence: 0.5 });
    await h.initialize();
    return h;
  })();
  return holisticP;
}

// ------------------------------------------------------------ features
const SHAPE_PTS = [3, 4, 5, 8, 9, 12, 13, 16, 17, 20];
export const DIM = 2 * (1 + 2 + SHAPE_PTS.length * 2);
const W_PRES = 0.8, W_POS = 2.0, W_SHAPE = 0.55;

// r: holistic-like result { poseLandmarks, leftHandLandmarks, rightHandLandmarks }, image aspect (w/h)
export function frameFeatures(r, aspect = 4 / 3) {
  const P = r.poseLandmarks;
  if (!P || !P[11] || !P[12]) return null;
  const pt = (p) => [p.x * aspect, -p.y];
  const ls = pt(P[11]), rs = pt(P[12]);
  const o = [(ls[0] + rs[0]) / 2, (ls[1] + rs[1]) / 2];
  const sw = Math.hypot(ls[0] - rs[0], ls[1] - rs[1]) || 0.2;
  const rel = (p) => [(p[0] - o[0]) / sw, (p[1] - o[1]) / sw];
  const out = [];
  // the person's right hand first (MediaPipe names hands from the person's point of view)
  for (const [hand, poseWrist] of [[r.rightHandLandmarks, P[16]], [r.leftHandLandmarks, P[15]]]) {
    if (hand && hand.length === 21) {
      const H = hand.map(pt);
      const w = H[0], ps = Math.hypot(H[9][0] - w[0], H[9][1] - w[1]) || 0.05;
      const wp = rel(w);
      out.push(W_PRES, wp[0] * W_POS, wp[1] * W_POS);
      for (const i of SHAPE_PTS) out.push(((H[i][0] - w[0]) / ps) * W_SHAPE, ((H[i][1] - w[1]) / ps) * W_SHAPE);
    } else {
      const wp = poseWrist && (poseWrist.visibility ?? 1) > 0.3 ? rel(pt(poseWrist)) : [0, -2];
      out.push(0, wp[0] * W_POS, wp[1] * W_POS);
      for (let i = 0; i < SHAPE_PTS.length * 2; i++) out.push(0);
    }
  }
  return { f: out, active: handActive(out), wrists: [[out[1] / W_POS, out[2] / W_POS], [out[1 + DIM / 2] / W_POS, out[2 + DIM / 2] / W_POS]] };
}
// a hand counts as signing when it is seen and raised above the lower torso
function handActive(f) {
  const half = DIM / 2;
  for (const k of [0, half]) if (f[k] > 0 && f[k + 2] / W_POS > -1.35) return true;
  return false;
}

// ------------------------------------------------------------ segmentation
// Cuts the frame stream into signs: a sign ends when the hands drop, or when
// they hold still for a moment after moving (pause between signs).
export class Segmenter {
  constructor({ onSign, onState } = {}) { this.onSign = onSign; this.onState = onState; this.reset(); }
  reset() { this.state = 'idle'; this.buf = []; this.pre = []; this.still = 0; this.inactive = 0; this.moved = 0; this.last = null; }
  push(fr, t) {
    if (!fr) { this.inactive += 1; if (this.state === 'rec' && this.inactive > 6) this.end('lost'); return; }
    const speed = this.last ? Math.max(dist2(fr.wrists[0], this.last.wrists[0]), dist2(fr.wrists[1], this.last.wrists[1])) / Math.max(0.016, (t - this.last.t) / 1000) : 0;
    this.last = { wrists: fr.wrists, t };
    const item = { f: fr.f, t, a: fr.active, v: speed };
    if (this.state === 'idle') {
      this.pre.push(item); if (this.pre.length > 3) this.pre.shift();
      if (fr.active) { this.state = 'rec'; this.buf = [...this.pre]; this.still = 0; this.inactive = 0; this.moved = 0; this.t0 = t; this.onState?.('rec'); }
      return;
    }
    if (this.state === 'held') { // after a pause: wait for movement before the next sign
      if (!fr.active) { this.state = 'idle'; this.onState?.('idle'); return; }
      if (speed > 1.2) { this.state = 'rec'; this.buf = [item]; this.still = 0; this.moved = 0; this.t0 = t; this.onState?.('rec'); }
      return;
    }
    // recording
    this.buf.push(item);
    if (speed > 1.0) this.moved += 1;
    this.inactive = fr.active ? 0 : this.inactive + 1;
    this.still = speed < 0.35 ? this.still + (t - (this.buf[this.buf.length - 2]?.t ?? t)) : 0;
    const dur = t - this.t0;
    if (this.inactive >= 4) return this.end('down');
    if (this.still > 450 && dur > 500 && this.moved >= 2) return this.end('pause');
    if (dur > 3200) return this.end('long');
  }
  end(why) {
    // trim: from the first frame with a raised hand to the last frame that still moved
    // (drops the rest pose before, and the hold or the hands falling after)
    let a = this.buf.findIndex((x) => x.a);
    let b = this.buf.length - 1;
    while (b > a && (!this.buf[b].a || this.buf[b].v < 0.35)) b--;
    if (a < 0) a = 0;
    if (b - a < 4) b = Math.min(this.buf.length - 1, a + 4);
    const part = this.buf.slice(a, b + 1);
    const seq = part.map((x) => x.f);
    const dur = (part.at(-1)?.t ?? 0) - (part[0]?.t ?? 0);
    this.state = why === 'pause' ? 'held' : 'idle';
    this.buf = []; this.pre = [];
    this.onState?.(this.state);
    if (seq.length >= 5 && dur >= 250) this.onSign?.(seq, why);
  }
}
const dist2 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

// ------------------------------------------------------------ matching
const N = 20; // every sign is resampled to 20 steps
export function resample(seq, n = N) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const x = (i * (seq.length - 1)) / (n - 1), a = Math.floor(x), b = Math.min(seq.length - 1, a + 1), k = x - a;
    out.push(seq[a].map((v, j) => v * (1 - k) + seq[b][j] * k));
  }
  return out;
}
function fd(a, b) { let s = 0; for (let i = 0; i < a.length; i++) { const d = a[i] - b[i]; s += d * d; } return Math.sqrt(s); }
export function dtw(A, B, band = 4) {
  const n = A.length, m = B.length, INF = 1e9;
  let prev = new Float64Array(m + 1).fill(INF), cur = new Float64Array(m + 1);
  prev[0] = 0;
  for (let i = 1; i <= n; i++) {
    cur.fill(INF);
    for (let j = Math.max(1, i - band); j <= Math.min(m, i + band); j++) {
      cur[j] = fd(A[i - 1], B[j - 1]) + Math.min(prev[j], cur[j - 1], prev[j - 1]);
    }
    [prev, cur] = [cur, prev];
  }
  return prev[m] / (n + m);
}

export class SignBook {
  constructor() { this.items = []; } // { gloss, seq(resampled) }
  add(gloss, seq) { this.items.push({ gloss, seq: resample(seq) }); }
  count(gloss) { return this.items.filter((x) => x.gloss === gloss).length; }
  glosses() { return [...new Set(this.items.map((x) => x.gloss))]; }
  remove(gloss) { this.items = this.items.filter((x) => x.gloss !== gloss); }
  // typical spread of each sign's own examples: used to reject unknown movements
  spread(gloss) {
    const it = this.items.filter((x) => x.gloss === gloss);
    if (it.length < 2) return null;
    let s = 0, n = 0;
    for (let i = 0; i < it.length; i++) for (let j = i + 1; j < it.length; j++) { s += dtw(it[i].seq, it[j].seq); n++; }
    return s / n;
  }
  classify(seq, { strict = 1 } = {}) {
    if (!this.items.length) return null;
    const q = resample(seq);
    const best = new Map();
    for (const it of this.items) { const d = dtw(q, it.seq); if (!best.has(it.gloss) || d < best.get(it.gloss)) best.set(it.gloss, d); }
    const ranked = [...best].sort((a, b) => a[1] - b[1]);
    const [g, d] = ranked[0];
    const sp = this.spread(g);
    const limit = (sp ? Math.max(sp * 2.2, 0.35) : 0.9) / strict;
    const margin = ranked[1] ? ranked[1][1] / d : 9;
    // accept when close to this sign's own examples, or clearly closer to it than to any other sign
    const ok = d <= limit || (margin > 1.6 && d <= limit * 1.8);
    return { gloss: ok ? g : null, best: g, dist: d, limit, margin, alts: ranked.slice(0, 3) };
  }
  toJSON() { return { v: 1, kind: 'fulltable-signs', dim: DIM, items: this.items.map((x) => ({ g: x.gloss, s: x.seq.map((f) => f.map((v) => +v.toFixed(3))) })) }; }
  load(j) {
    if (!j || j.kind !== 'fulltable-signs' || j.dim !== DIM) throw new Error('Μη συμβατό αρχείο νοημάτων.');
    for (const x of j.items) this.items.push({ gloss: x.g, seq: x.s });
  }
}

// ------------------------------------------------------------ gloss sentence → Greek text
// Simple, honest rules: ΕΝΓ word order isn't Greek word order, so we show the
// glosses and build a readable Greek sentence the user confirms before it's spoken.
const WORD = { ΕΓΩ: 'εγώ', ΕΣΥ: 'εσύ', ΘΕΛΩ: 'θέλω', ΝΕΡΟ: 'νερό', ΚΑΦΕΣ: 'καφέ', ΦΑΓΗΤΟ: 'φαγητό', ΣΠΙΤΙ: 'σπίτι', ΑΥΡΙΟ: 'αύριο', ΣΗΜΕΡΑ: 'σήμερα', ΦΙΛΟΣ: 'φίλος', ΚΑΛΑ: 'καλά', ΝΑΙ: 'ναι', ΟΧΙ: 'όχι', ΓΕΙΑ: 'γεια', ΕΥΧΑΡΙΣΤΩ: 'ευχαριστώ', ΠΑΡΑΚΑΛΩ: 'παρακαλώ', ΣΥΓΓΝΩΜΗ: 'συγγνώμη', ΒΟΗΘΕΙΑ: 'βοήθεια', ΠΟΥ: 'πού', ΤΙ: 'τι', ΠΟΤΕ: 'πότε', ΠΟΙΟΣ: 'ποιος', ΓΙΑΤΙ: 'γιατί', ΠΩΣ: 'πώς', ΠΗΓΑΙΝΩ: 'πάω', ΕΡΧΟΜΑΙ: 'έρχομαι', ΤΟΥΑΛΕΤΑ: 'τουαλέτα', ΚΟΥΡΑΣΜΕΝΟΣ: 'κουρασμένος', ΣΤΑΜΑΤΑ: 'σταμάτα', ΞΑΝΑ: 'ξανά', ΑΡΓΑ: 'αργά', ΚΑΤΑΛΑΒΑΙΝΩ: 'καταλαβαίνω', ΔΕΝ: 'δεν' };
const QW = new Set(['ΠΟΥ', 'ΤΙ', 'ΠΟΤΕ', 'ΠΟΙΟΣ', 'ΓΙΑΤΙ', 'ΠΩΣ']);
export function glossesToGreek(gl) {
  if (!gl.length) return '';
  const q = gl.some((g) => QW.has(g));
  // ΕΝΓ often puts the question word last: move it to the front for Greek
  const order = q ? [...gl.filter((g) => QW.has(g)), ...gl.filter((g) => !QW.has(g))] : gl;
  const words = order.map((g) => WORD[g] || g.toLowerCase());
  let s = words.join(' ');
  s = s.charAt(0).toUpperCase() + s.slice(1);
  return s + (q ? ';' : '.');
}
export const STARTER_GLOSSES = ['ΝΑΙ', 'ΟΧΙ', 'ΕΥΧΑΡΙΣΤΩ', 'ΓΕΙΑ', 'ΚΑΛΑ', 'ΘΕΛΩ', 'ΝΕΡΟ', 'ΚΑΦΕΣ', 'ΦΑΓΗΤΟ', 'ΠΟΥ', 'ΤΙ', 'ΠΟΤΕ', 'ΒΟΗΘΕΙΑ', 'ΣΥΓΓΝΩΜΗ', 'ΕΓΩ', 'ΕΣΥ', 'ΤΟΥΑΛΕΤΑ', 'ΞΑΝΑ', 'ΑΡΓΑ', 'ΚΑΤΑΛΑΒΑΙΝΩ'];
