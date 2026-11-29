// Batch import of the GSLW dataset (Greek Sign Language in the Wild, CC BY 4.0).
// The user downloads and unzips GSLW from Zenodo, then picks the folder here.
// Each video goes through the same MediaPipe importer as single videos.
// Videos with one gloss become signs; full-sentence videos become phrases.

export const GSL_CREDIT = 'GSL: Greek Sign Language dataset (Adaloglou et al., ΕΚΕΤΑ/ΙΠΤΗΛ, Zenodo 3941811), CC BY 4.0. Η κίνηση μεταφέρθηκε στο avatar.';
export const GSLW_CREDIT = 'GSLW: Greek Sign Language in the Wild (ΕΚΕΤΑ/ΙΠΤΗΛ, Παν. Πατρών, ΚΕΝΓ, MLS), CC BY 4.0. Η κίνηση μεταφέρθηκε στο avatar.';

const VIDEO = /\.(mp4|mov|avi|mkv|webm|m4v)$/i;

function splitRow(line, d) {
  const out = []; let cur = '', q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') { if (q && line[i + 1] === '"') { cur += '"'; i++; } else q = !q; }
    else if (c === d && !q) { out.push(cur.trim()); cur = ''; }
    else cur += c;
  }
  out.push(cur.trim());
  return out;
}

// Parse GSLW.csv without assuming its exact layout
export function parseCsv(text) {
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  if (!lines.length) throw new Error('Το CSV είναι άδειο.');
  const d = ['|', '\t', ';', ','].map((c) => [c, lines[0].split(c).length]).sort((a, b) => b[1] - a[1])[0][0];
  let rows = lines.map((l) => splitRow(l, d));
  const head = rows[0].map((h) => h.toLowerCase());
  let col = { path: -1, gloss: -1, sent: -1 };
  const hasHeader = head.some((h) => /path|video|file|gloss|sentence|transl|text/.test(h)) && !rows[0].some((v) => VIDEO.test(v) || v.includes('/') || /\d{3,}/.test(v));
  if (hasHeader) {
    col.path = head.findIndex((h) => /path|video|file|name/.test(h));
    col.gloss = head.findIndex((h) => /gloss/.test(h));
    col.sent = head.findIndex((h) => /sent|transl|greek|text/.test(h) && !/gloss/.test(h));
    rows = rows.slice(1);
  }
  // fill gaps by looking at the values
  const n = Math.max(...rows.slice(0, 50).map((r) => r.length));
  const sample = (i) => rows.slice(0, 50).map((r) => r[i] || '');
  for (let i = 0; i < n; i++) {
    const s = sample(i);
    if (col.path < 0 && s.filter((v) => VIDEO.test(v) || v.includes('/')).length > s.length / 2) { col.path = i; continue; }
    if (col.gloss < 0 && i !== col.path && s.filter((v) => v && v === v.toUpperCase() && /[Α-ΩA-Z]/.test(v)).length > s.length / 2) { col.gloss = i; continue; }
    if (col.sent < 0 && i !== col.path && i !== col.gloss && s.filter((v) => /[α-ω]/.test(v)).length > s.length / 2) col.sent = i;
  }
  // no paths with folders: a column of file/folder names such as signer1_rep2_0045
  if (col.path < 0) col.path = [...Array(n).keys()].find((i) => i !== col.gloss && i !== col.sent && sample(i).filter((v) => /^[\w.-]*[A-Za-z][\w.-]*\d[\w.-]*$/.test(v)).length > sample(i).length / 2) ?? -1;
  if (col.path < 0) throw new Error('Δεν βρέθηκε στήλη με διαδρομές βίντεο στο CSV.');
  return rows.map((r) => ({ path: r[col.path] || '', glosses: (r[col.gloss] || '').split(/\s+/).filter(Boolean), sentence: r[col.sent] || '' })).filter((r) => r.path);
}

// map CSV paths to the files of the picked folder
// a video is a File; a frame folder is an array of image Files
const IMAGE = /\.(jpe?g|png|bmp|webp)$/i;
export function indexFiles(fileList) {
  const byTail = new Map(), dirs = new Map();
  for (const f of fileList) {
    const p = (f.webkitRelativePath || f.name).replace(/\\/g, '/');
    const parts = p.split('/');
    if (VIDEO.test(p)) for (let k = 1; k <= Math.min(4, parts.length); k++) byTail.set(parts.slice(-k).join('/').toLowerCase(), f);
    else if (IMAGE.test(p) && parts.length > 1) { const d = parts.slice(0, -1).join('/'); if (!dirs.has(d)) dirs.set(d, []); dirs.get(d).push(f); }
  }
  for (const [d, imgs] of dirs) if (imgs.length >= 5) { const parts = d.split('/'); for (let k = 1; k <= Math.min(4, parts.length); k++) { const key = parts.slice(-k).join('/').toLowerCase(); if (!byTail.has(key)) byTail.set(key, imgs); } }
  return (path) => {
    const parts = path.replace(/\\/g, '/').split('/').filter(Boolean);
    for (let k = Math.min(4, parts.length); k >= 1; k--) {
      const hit = byTail.get(parts.slice(-k).join('/').toLowerCase());
      if (hit) return hit;
    }
    // CSV may list the path without extension
    for (const ext of ['.mp4', '.avi', '.mov', '.webm']) { const hit = byTail.get((parts.at(-1) + ext).toLowerCase()); if (hit) return hit; }
    return null;
  };
}
