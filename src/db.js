// Local database on the device (IndexedDB). Holds the imported signs without the
// ~5 MB limit of localStorage. Nothing leaves the device.
//   signs: one record per sign or phrase, { id: 'g:ΓΕΙΑ' | 'p:<sentence>', gloss | phrase, entry }
//   kv:    small key → value store (camera sign book, one-time migration flags)
const NAME = 'noima-db', VERSION = 2;
let opening = null;

function open() {
  if (!opening) {
    opening = new Promise((resolve, reject) => {
      if (!('indexedDB' in self)) return reject(new Error('IndexedDB is not available'));
      const req = indexedDB.open(NAME, VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('signs')) db.createObjectStore('signs', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
        if (!db.objectStoreNames.contains('clips')) db.createObjectStore('clips'); // original signer clips, by sign id
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    opening.catch(() => (opening = null));
  }
  return opening;
}

// run fn inside one transaction; resolves when the transaction has been written
function tx(store, mode, fn) {
  return open().then((db) => new Promise((resolve, reject) => {
    const t = db.transaction(store, mode);
    const req = fn(t.objectStore(store));
    t.oncomplete = () => resolve(req ? req.result : undefined);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error || new Error('The save was cancelled (is the device full?)'));
  }));
}

export const signsDB = {
  all: () => tx('signs', 'readonly', (s) => s.getAll()),
  count: () => tx('signs', 'readonly', (s) => s.count()),
  // add/replace some records and delete others, all in one transaction
  write: (put = [], del = []) => (put.length || del.length) ? tx('signs', 'readwrite', (s) => { for (const r of put) s.put(r); for (const id of del) s.delete(id); }) : Promise.resolve(),
  clear: () => tx('signs', 'readwrite', (s) => { s.clear(); }),
};

export const clipsDB = {
  get: (id) => tx('clips', 'readonly', (s) => s.get(id)),
  put: (id, clip) => tx('clips', 'readwrite', (s) => { s.put({ sheet: clip.sheet, n: clip.n, cols: clip.cols, w: clip.w, h: clip.h, fps: clip.fps }, id); }),
  del: (ids) => tx('clips', 'readwrite', (s) => { for (const id of ids) s.delete(id); }),
};

export const kv = {
  get: (k) => tx('kv', 'readonly', (s) => s.get(k)),
  set: (k, v) => tx('kv', 'readwrite', (s) => { s.put(v, k); }),
};

// ask the browser not to delete our data when the device is low on space
export async function keepData() { try { return !!(await navigator.storage?.persist?.()); } catch { return false; } }
export async function usedMB() { try { const e = await navigator.storage?.estimate?.(); return e ? e.usage / 1048576 : null; } catch { return null; } }
