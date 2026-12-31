/* Storan. Dua adapter dengan antara muka sama:
   - awan: db artifak Claude, laluan peribadi data/users/<id>/lists/<koleksi>
   - peranti: IndexedDB, bila app dibuka di hosting sendiri (PWA)
   Untuk pindah ke backend lain, tulis satu lagi adapter {start, put, del, upload, removeFile, fileUrl}. */
(function () {
  'use strict';
  const COLS = ['config', 'months', 'checks', 'txns'];
  const plain = o => JSON.parse(JSON.stringify(o));

  function cloud() {
    let base, db, assets;
    const col = c => db.collection(base + '/lists/' + c);
    return {
      kind: 'awan',
      async start(on, fail, slow) {
        db = await claude.use('db');
        const user = await claude.use('user'), id = user && await user.id();
        if (!db || !id) throw new Error('Storan akaun tidak tersedia. Pastikan anda log masuk ke Claude, kemudian buka semula halaman ini.');
        base = 'data/users/' + id;
        claude.use('assets').then(a => { assets = a; });
        const timer = setTimeout(slow, 10000), fresh = new Set();
        COLS.forEach(c => col(c).onSnapshot(s => {
          if (!s.metadata.fromCache) { fresh.add(c); if (fresh.size === COLS.length) clearTimeout(timer); }
          const o = {}; s.docs.forEach(d => { o[d.id] = d.data(); });
          on(c, o, !s.metadata.fromCache);
        }, e => { clearTimeout(timer); fail(e); }));
      },
      put: (c, id, d) => col(c).doc(id).set(d),
      del: (c, id) => col(c).doc(id).delete(),
      async upload(file) { if (!assets) throw new Error('Muat naik resit tidak tersedia di sini.'); const r = await assets.upload(file); return { id: r.id, name: file.name, type: r.contentType }; },
      removeFile: id => assets ? assets.delete(id) : Promise.resolve(),
      fileUrl: async r => '/_blob/' + r.id
    };
  }

  function device() {
    let db, on; const mem = {};
    const req = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
    const st = (n, mode) => db.transaction(n, mode).objectStore(n);
    const bc = 'BroadcastChannel' in window ? new BroadcastChannel('hadzrin-budget') : null;
    async function load(c) {
      const s = st('docs', 'readonly'), r = IDBKeyRange.bound(c + '/', c + '/\uffff');
      const [k, v] = await Promise.all([req(s.getAllKeys(r)), req(s.getAll(r))]);
      mem[c] = {}; k.forEach((x, i) => { mem[c][x.slice(c.length + 1)] = v[i]; }); on(c, { ...mem[c] }, true);
    }
    return {
      kind: 'peranti',
      async start(cb) {
        on = cb;
        const o = indexedDB.open('hadzrin-budget', 1);
        o.onupgradeneeded = () => { o.result.createObjectStore('docs'); o.result.createObjectStore('files'); };
        db = await req(o);
        if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
        for (const c of COLS) await load(c);
        if (bc) bc.onmessage = e => load(e.data);
      },
      async put(c, id, d) { await req(st('docs', 'readwrite').put(plain(d), c + '/' + id)); if (bc) bc.postMessage(c); },
      async del(c, id) { await req(st('docs', 'readwrite').delete(c + '/' + id)); if (bc) bc.postMessage(c); },
      async upload(file) { const id = crypto.randomUUID(); await req(st('files', 'readwrite').put(file, id)); return { id, name: file.name, type: file.type }; },
      removeFile: id => req(st('files', 'readwrite').delete(id)),
      async fileUrl(r) { const f = await req(st('files', 'readonly').get(r.id)); if (!f) throw new Error('Resit tiada pada peranti ini.'); return URL.createObjectURL(f); }
    };
  }

  /* Satu tulisan pada satu masa bagi setiap dokumen. */
  const chain = {};
  window.HBStore = {
    COLS,
    make() {
      const a = window.claude && window.claude.use ? cloud() : device();
      const q = (k, f) => { const p = (chain[k] || Promise.resolve()).catch(() => {}).then(f); chain[k] = p; return p; };
      return { ...a, put: (c, id, d) => q(c + '/' + id, () => a.put(c, id, plain(d))), del: (c, id) => q(c + '/' + id, () => a.del(c, id)) };
    }
  };
})();
