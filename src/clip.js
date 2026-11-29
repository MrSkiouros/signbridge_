// The original signer's clip, kept next to each imported sign so anyone can compare
// the avatar with the real Deaf signer. Stored as one small JPEG "sprite sheet"
// (frames laid out in a grid): works for videos and for frame folders, needs no codec.
const MAX_FRAMES = 48, CELL_H = 160, MAX_COLS = 8;

// total = how many frames will be offered to add(); keeps at most MAX_FRAMES of them
export function clipMaker(total, aspect, fps) {
  const stride = Math.max(1, Math.ceil(total / MAX_FRAMES));
  const n = Math.max(1, Math.ceil(total / stride));
  const h = CELL_H, w = Math.round(Math.min(2, Math.max(0.5, aspect || 4 / 3)) * h);
  const cols = Math.min(MAX_COLS, n), rows = Math.ceil(n / cols);
  const cv = document.createElement('canvas');
  cv.width = w * cols; cv.height = h * rows;
  const g = cv.getContext('2d');
  let seen = 0, k = 0;
  return {
    add(src) {
      if (seen++ % stride || k >= n) return;
      g.drawImage(src, (k % cols) * w, Math.floor(k / cols) * h, w, h);
      k++;
    },
    async done() {
      if (k < 3) return null;
      const sheet = await new Promise((res) => cv.toBlob(res, 'image/jpeg', 0.72));
      return sheet ? { sheet, n: k, cols, w, h, fps: +(fps / stride).toFixed(2) } : null;
    },
  };
}

// decoded sprite sheet, from the device database (Blob) or from the app's pack (URL)
const decoded = new WeakMap();
async function sheetOf(clip) {
  if (decoded.has(clip)) return decoded.get(clip);
  const blob = clip.sheet instanceof Blob ? clip.sheet : await (await fetch(clip.src)).blob();
  const img = await createImageBitmap(blob);
  decoded.set(clip, img);
  return img;
}

// Play a clip into a canvas, looping until the returned stop() is called
export function playClip(canvas, clip, { onReady, onFail } = {}) {
  let stopped = false, raf = 0;
  sheetOf(clip).then((img) => {
    if (stopped) return;
    canvas.width = clip.w; canvas.height = clip.h;
    const g = canvas.getContext('2d');
    const t0 = performance.now();
    let last = -1;
    const tick = (now) => {
      if (stopped) return;
      const k = Math.floor(((now - t0) / 1000) * clip.fps) % clip.n;
      if (k !== last) { g.drawImage(img, (k % clip.cols) * clip.w, Math.floor(k / clip.cols) * clip.h, clip.w, clip.h, 0, 0, clip.w, clip.h); last = k; }
      raf = requestAnimationFrame(tick);
    };
    onReady?.();
    raf = requestAnimationFrame(tick);
  }).catch(() => onFail?.());
  return () => { stopped = true; cancelAnimationFrame(raf); };
}

// ---- a tiny ZIP writer (no compression) for the downloadable pack: enl-pack.json + clips/*.jpg
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = (b) => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
export async function makeZip(files) {
  const enc = new TextEncoder(), parts = [], central = [];
  let off = 0;
  for (const f of files) {
    const data = f.data instanceof Blob ? new Uint8Array(await f.data.arrayBuffer()) : typeof f.data === 'string' ? enc.encode(f.data) : f.data;
    const name = enc.encode(f.name), crc = crc32(data);
    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(12, 0x21, true);
    lh.setUint32(14, crc, true); lh.setUint32(18, data.length, true); lh.setUint32(22, data.length, true); lh.setUint16(26, name.length, true);
    parts.push(lh, name, data);
    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(14, 0x21, true);
    ch.setUint32(16, crc, true); ch.setUint32(20, data.length, true); ch.setUint32(24, data.length, true); ch.setUint16(28, name.length, true); ch.setUint32(42, off, true);
    central.push(ch, name);
    off += 30 + name.length + data.length;
  }
  const size = central.reduce((s, p) => s + p.byteLength, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, size, true); end.setUint32(16, off, true);
  return new Blob([...parts, ...central, end], { type: 'application/zip' });
}
