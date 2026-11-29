import { clipMaker } from './clip.js';
// Import a sign from a video of a real signer (e.g. a native ΕΝΓ signer, or a
// licensed dictionary clip). MediaPipe Holistic finds body + hand landmarks in
// every frame; we convert them into the avatar's own keyframe format
// (palm position, finger direction, palm normal, finger curls, brows, mouth).
// Runs fully in the browser; the model files are served from ./mp/.

const MP_BASE = 'mp/';
let holisticPromise = null;

function loadScript(src) {
  return new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('Δεν φορτώθηκε το ' + src)); document.head.append(s); });
}
async function getHolistic() {
  if (!holisticPromise) holisticPromise = (async () => {
    if (!window.Holistic) await loadScript(MP_BASE + 'holistic.js');
    const h = new window.Holistic({ locateFile: (f) => MP_BASE + f });
    h.setOptions({ modelComplexity: 1, smoothLandmarks: true, refineFaceLandmarks: false, minDetectionConfidence: 0.5, minTrackingConfidence: 0.5 });
    await h.initialize();
    return h;
  })();
  return holisticPromise;
}

// ---- small vector helpers
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const nrm = (a) => { const l = len(a) || 1; return mul(a, 1 / l); };
const ang = (a, b) => Math.acos(Math.max(-1, Math.min(1, dot(nrm(a), nrm(b)))));
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));

// image landmark → avatar-oriented vector (x: signer's left, y: up, z: towards camera)
function conv(p, aspect, mirror) { return [(mirror ? -1 : 1) * p.x * aspect, -p.y, -p.z * aspect]; }

function handFrame(hand, aspect, mirror, isRight) {
  const P = hand.map((p) => conv(p, aspect, mirror));
  const F = nrm(sub(P[9], P[0]));                 // wrist → middle knuckle
  const T = nrm(sub(P[5], P[17]));                // pinky knuckle → index knuckle (≈ thumb side)
  // right hand: thumb = F × N  →  N = T × F ; left hand mirrors
  let N = isRight ? cross(T, F) : cross(F, T);
  N = nrm(sub(N, mul(F, dot(N, F))));
  const fingers = [[5, 6, 7, 8], [9, 10, 11, 12], [13, 14, 15, 16], [17, 18, 19, 20]].map(([m, p, d]) => {
    const meta = sub(P[m], P[0]);
    const mcp = clamp(ang(meta, sub(P[p], P[m])) / 1.5);
    const pip = clamp(ang(sub(P[p], P[m]), sub(P[d], P[p])) / 1.75);
    return [+mcp.toFixed(2), +pip.toFixed(2)];
  });
  const palmSize = len(sub(P[9], P[0])) || 1;
  const thumb = {
    abd: +clamp(ang(sub(P[4], P[1]), sub(P[5], P[0])) / 0.9).toFixed(2),
    opp: +clamp(1.4 - len(sub(P[4], P[13])) / palmSize).toFixed(2),
    curl: +clamp(ang(sub(P[3], P[2]), sub(P[4], P[3])) / 1.2).toFixed(2),
  };
  const spread = +clamp(ang(sub(P[8], P[5]), sub(P[20], P[17])) / 0.6).toFixed(2);
  return { F, N, shape: { f: fingers, spread, t: thumb } };
}

// Analyse a video file → frames for the Player
export async function importVideo(file, { mirror = false, fps = 12, leftHanded = false, onProgress } = {}) {
  const holistic = await getHolistic();
  const video = document.createElement('video');
  video.muted = true; video.playsInline = true;
  video.src = URL.createObjectURL(file);
  await new Promise((res, rej) => { video.onloadeddata = res; video.onerror = () => rej(new Error('Το βίντεο δεν διαβάζεται (μορφή/codec ' + (video.error?.code === 4 ? 'που δεν υποστηρίζεται' : 'με σφάλμα ' + (video.error?.code || '?')) + ')')); });
  if (!video.videoWidth) throw new Error('Το βίντεο δεν διαβάζεται (ο browser δεν αποκωδικοποιεί την εικόνα του, π.χ. HEVC/H.265)');
  const aspect = video.videoWidth / video.videoHeight;
  const dur = video.duration;
  let last = null;
  holistic.onResults((r) => (last = r));
  const raw = [];
  const clip = clipMaker(Math.ceil(dur * fps), aspect, fps); // the real signer, kept next to the avatar
  for (let t = 0; t < dur; t += 1 / fps) {
    video.currentTime = t;
    await new Promise((r) => (video.onseeked = r));
    clip.add(video);
    last = null;
    await holistic.send({ image: video });
    if (last?.poseLandmarks) raw.push({ t, r: last });
    onProgress?.(Math.min(1, t / dur));
  }
  URL.revokeObjectURL(video.src);
  return withClip(toFrames(raw, aspect, { mirror, fps, leftHanded }), clip);
}
// the clip travels with the frames but is not part of them (JSON.stringify skips it)
async function withClip(frames, maker) {
  const clip = await maker.done().catch(() => null);
  if (clip) Object.defineProperty(frames, 'clip', { value: clip });
  return frames;
}

// Analyse a folder of frame images (one video stored as frame_0001.jpg, frame_0002.jpg, …)
export async function importFrames(files, { mirror = false, fps = 12, srcFps = 25, leftHanded = false, onProgress } = {}) {
  const holistic = await getHolistic();
  const list = [...files].sort((x, y) => x.name.localeCompare(y.name, undefined, { numeric: true }));
  const step = Math.max(1, Math.round(srcFps / fps)); // keep about `fps` frames per second
  let last = null, aspect = 4 / 3, clip = null;
  holistic.onResults((r) => (last = r));
  const raw = [];
  for (let i = 0; i < list.length; i += step) {
    const img = await createImageBitmap(list[i]);
    aspect = img.width / img.height;
    clip ||= clipMaker(Math.ceil(list.length / step), aspect, srcFps / step);
    clip.add(img);
    last = null;
    await holistic.send({ image: img });
    img.close?.();
    if (last?.poseLandmarks) raw.push({ t: i / srcFps, r: last });
    onProgress?.(Math.min(1, i / list.length));
  }
  const frames = toFrames(raw, aspect, { mirror, fps: srcFps / step, leftHanded });
  return clip ? withClip(frames, clip) : frames;
}

// MediaPipe results → avatar frames (shared by videos and frame folders)
function toFrames(raw, aspect, { mirror, fps, leftHanded }) {
  if (raw.length < 3) throw new Error('Δεν βρέθηκε άνθρωπος στο βίντεο. Χρειάζεται να φαίνονται κορμός και χέρια.');

  // body frame from the first frames: shoulder centre and width → avatar scale
  const first = raw[0].r.poseLandmarks;
  const Ls = conv(first[11], aspect, mirror), Rs = conv(first[12], aspect, mirror);
  const k = 0.41 / Math.hypot(Ls[0] - Rs[0], Ls[1] - Rs[1]);
  const mid = mul(add(Ls, Rs), 0.5);
  const toAvatar = (p) => { const d = mul(sub(p, mid), k); return [d[0], 1.415 + d[1], Math.max(0.17, 0.2 + d[2])]; };
  const face0 = first && raw[0].r.faceLandmarks;
  const browBase = face0 ? browMetric(face0) : null;

  const frames = [];
  let prev = { R: null, L: null };
  for (const { r } of raw) {
    const pose = r.poseLandmarks;
    const hands = [r.leftHandLandmarks, r.rightHandLandmarks].filter(Boolean);
    // assign each detected hand to the nearest pose wrist (15 = signer's left, 16 = signer's right)
    const assign = { R: null, L: null };
    for (const h of hands) {
      const dl = Math.hypot(h[0].x - pose[15].x, h[0].y - pose[15].y), dr = Math.hypot(h[0].x - pose[16].x, h[0].y - pose[16].y);
      assign[dr < dl ? 'R' : 'L'] = h;
    }
    const out = {};
    for (const side of ['R', 'L']) {
      const h = assign[side];
      const wrist = pose[side === 'R' ? 16 : 15];
      if (!h || wrist.visibility < 0.3) { out[side] = prev[side]; continue; }
      const isRight = side === 'R' ? !mirror : mirror;
      const hf = handFrame(h, aspect, mirror, isRight);
      // palm centre: mean of wrist, index and pinky knuckles (image), depth from the pose wrist
      const c = conv({ x: (h[0].x + h[5].x + h[17].x) / 3, y: (h[0].y + h[5].y + h[17].y) / 3, z: wrist.z }, aspect, mirror);
      const pos = toAvatar(c);
      // to lateral coordinates: lateral x = world x × side sign (right hand side sign = −1)
      const s = side === 'R' ? -1 : 1;
      const lat = (v) => [+(v[0] * s).toFixed(3), +v[1].toFixed(3), +v[2].toFixed(3)];
      out[side] = { pos: lat(pos), F: lat(hf.F), N: lat(hf.N), shape: hf.shape };
    }
    prev = out;
    const face = {};
    if (r.faceLandmarks && browBase) {
      face.brow = +clamp((browMetric(r.faceLandmarks) - browBase) * 25, 0, 1).toFixed(2);
      face.open = +clamp(mouthMetric(r.faceLandmarks) * 12 - 0.2).toFixed(2);
    }
    frames.push({ R: out.R, L: out.L, t: 1 / fps, hold: 0, face });
  }
  // dominant hand of the signer → the avatar's dominant slot
  if (leftHanded) for (const f of frames) [f.R, f.L] = [f.L, f.R];
  return trim(frames);
}
function browMetric(f) { const h = Math.abs(f[10].y - f[152].y) || 1; return ((f[159].y - f[105].y) + (f[386].y - f[334].y)) / 2 / h; }
function mouthMetric(f) { const h = Math.abs(f[10].y - f[152].y) || 1; return Math.abs(f[14].y - f[13].y) / h; }

// drop the hands-down lead-in/out and near-duplicate frames
function trim(frames) {
  const active = (f) => (f.R && f.R.pos[1] > 1.08) || (f.L && f.L.pos[1] > 1.08);
  let a = frames.findIndex(active), b = frames.length - 1 - [...frames].reverse().findIndex(active);
  if (a < 0) a = 0, b = frames.length - 1;
  const cut = frames.slice(Math.max(0, a - 1), b + 2).filter((f) => f.R);
  const out = [];
  for (const f of cut) {
    const p = out[out.length - 1];
    if (p && len(sub(p.R.pos, f.R.pos)) < 0.008 && (!f.L || !p.L || len(sub(p.L.pos, f.L.pos)) < 0.008)) { p.t += f.t; continue; }
    out.push(f);
  }
  return out;
}
