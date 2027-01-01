/* Kawalan: keadaan, laluan, borang dan semua tulisan data. */
(function () {
  'use strict';
  const H = window.HB, X = window.HBExport, { V, TOUR, install, esc, LOGO, icon, NAV, act, btn, tag, charts, bar } = window.HBViews, f = H.fmt, $ = s => document.querySelector(s);
  const S = { config: {}, months: {}, checks: {}, txns: {} }, live = new Set(), store = window.HBStore.make(), ui = {};
  const clone = o => JSON.parse(JSON.stringify(o)), iso = () => new Date().toISOString(), uid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  let m = H.today().slice(0, 7), route = 'utama', fatal = '', slow = false, form = null, timer;
  const ready = () => live.size === window.HBStore.COLS.length, ctx = () => ({ S, m, now: H.today(), ui, kind: store.kind });

  /* ---------- lukis ---------- */
  function toast(s) { const t = $('#toast'); t.textContent = s; if (t.showPopover) { try { t.hidePopover(); } catch (e) {} t.showPopover(); } clearTimeout(timer); timer = setTimeout(() => { try { t.hidePopover(); } catch (e) {} }, 4200); }
  function chrome() {
    document.title = H.title(S);
    const on = k => k === route ? ' aria-current="page"' : '', known = ['utama', 'transaksi', 'semak'];
    $('#side').innerHTML = '<div class="brand">' + LOGO + '<span>' + esc(H.title(S)) + '</span></div>' + btn('Tambah transaksi', 'new', {}, 'go') + NAV.map(([k, l]) => '<button type="button"' + act('go', { to: k }) + on(k) + '>' + icon(k) + esc(l) + '</button>').join('');
    $('#top').innerHTML = '<div class="brand">' + LOGO + '<span>' + esc(H.title(S)) + '</span></div><div class="month"><button type="button" aria-label="Bulan sebelum"' + act('step', { d: -1 }) + '>' + icon('kiri') + '</button><button type="button" aria-label="Pilih bulan"' + act('pick') + '>' + H.shortM(m) + '</button><button type="button" aria-label="Bulan selepas"' + act('step', { d: 1 }) + '>' + icon('kanan') + '</button></div>';
    const tab = (k, l) => '<button type="button"' + act('go', { to: k }) + (k === 'lagi' && !known.includes(route) ? ' aria-current="page"' : on(k)) + '>' + icon(k) + l + '</button>';
    $('#tabs').innerHTML = tab('utama', 'Utama') + tab('transaksi', 'Transaksi') + '<button type="button" class="add" aria-label="Tambah transaksi"' + act('new') + '><span>' + icon('tambah') + '</span></button>' + tab('semak', 'Bayaran') + tab('lagi', 'Lagi');
  }
  const load = (h, b) => '<div class="load">' + LOGO + '<h1>' + esc(H.title(S)) + '</h1><p class="mute">Plan Smart. Spend Wisely. Build Freedom.</p><p>' + esc(h) + '</p>' + (b || '') + '</div>';
  /* iPhone/iPad dalam Safari biasa, belum dibuka dari ikon Home Screen. */
  const needIcon = () => !window.claude && 'standalone' in navigator && !navigator.standalone;
  function render() {
    chrome(); const M = $('#main'), a = document.activeElement, keep = a && M.contains(a) && a.id ? [a.id, a.selectionStart] : null;
    if (fatal) M.innerHTML = load(fatal);
    else if (!ready()) M.innerHTML = load(slow ? 'Rekod belum dapat dicapai. Semak sambungan internet; app akan sambung sendiri.' : 'Memuatkan rekod anda.');
    else if (!S.config.templat) M.innerHTML = load(needIcon() ? 'Ikut langkah di bawah sebelum mengisi data.' : 'Kali pertama guna? Tekan Mula kosong dan isi data anda sendiri. Sudah ada fail sandaran? Tekan Import fail.', (needIcon() ? install() : '') + '<div class="btns" style="justify-content:center">' + btn('Mula kosong', 'blank', {}, needIcon() ? '' : 'go') + btn('Import fail', 'restore') + '</div>');
    else { M.innerHTML = V[route](ctx()); charts(S, H.today()); }
    if (keep) { const e = document.getElementById(keep[0]); if (e) { e.focus({ preventScroll: true }); try { e.setSelectionRange(keep[1], keep[1]); } catch (x) {} } }
  }
  function go(k, noHash) { if (!V[k]) k = 'utama'; const ch = k !== route; route = k; if (!noHash && location.hash !== '#' + k) history.replaceState(null, '', '#' + k); render(); if (ch) scrollTo(0, 0); }

  /* ---------- tulis ---------- */
  async function put(c, id, d) {
    if (!ready()) throw new Error('Rekod masih dimuatkan. Cuba sebentar lagi.');
    const old = S[c][id]; S[c] = { ...S[c], [id]: d };
    try { await store.put(c, id, d); } catch (e) { if (S[c][id] === d) { const n = { ...S[c] }; if (old) n[id] = old; else delete n[id]; S[c] = n; } render(); throw new Error('Tidak dapat disimpan: ' + (e.message || e.code)); }
    render();
  }
  async function del(c, id) { const old = S[c][id]; const n = { ...S[c] }; delete n[id]; S[c] = n; try { await store.del(c, id); } catch (e) { S[c] = { ...S[c], [id]: old }; render(); throw new Error('Tidak dapat dipadam: ' + (e.message || e.code)); } render(); }
  const conf = (k, fn) => { const d = clone(S.config[k] || {}); fn(d); return put('config', k, d); };

  /* ---------- dialog ---------- */
  function ask(title, body, ok, bad) {
    return new Promise(r => { const d = $('#ask'); d.innerHTML = '<form method="dialog"><h2>' + esc(title) + '</h2><div style="margin-top:10px">' + body + '</div><div class="btns"><button class="btn" value="">Batal</button><button class="btn ' + (bad ? 'bad' : 'go') + '" value="ya">' + esc(ok) + '</button></div></form>'; d.returnValue = ''; d.onclose = () => r(d.returnValue === 'ya'); d.showModal(); });
  }
  function sheet(title, body, ok, submit, extra) {
    form = null; const d = $('#sheet');
    d.innerHTML = '<form novalidate><div class="head"><h2>' + esc(title) + '</h2><button type="button" class="x" aria-label="Tutup"' + act('close') + '>&times;</button></div><div id="fb">' + body + '</div><div class="err" role="alert"></div>' + (ok || extra ? '<div class="btns">' + (extra || '') + (ok ? '<button class="btn go">' + esc(ok) + '</button>' : '') + '</div>' : '') + '</form>';
    d.querySelector('form').onsubmit = async e => {
      e.preventDefault(); const b = d.querySelector('button.go:not([type=button])'), er = d.querySelector('.err'); er.textContent = ''; if (b) b.disabled = true;
      try { if (submit && await submit(vals()) !== false) d.close(); } catch (x) { er.textContent = x.message || String(x); er.scrollIntoView({ block: 'nearest' }); }
      if (b) b.disabled = false;
    };
    d.onclose = () => { form = null; }; if (!d.open) d.showModal(); d.scrollTop = 0;
  }
  const vals = () => { const o = {}; $('#sheet').querySelectorAll('[name]').forEach(e => { o[e.name] = e.type === 'checkbox' ? e.checked : e.type === 'file' ? e.files[0] : e.value; }); return o; };
  const fld = (l, h, hint) => '<label class="f"><span>' + esc(l) + '</span>' + h + (hint ? '<em>' + esc(hint) + '</em>' : '') + '</label>';
  const inp = (n, v, o) => '<input name="' + n + '" id="f-' + n + '" value="' + esc(v == null ? '' : v) + '" ' + (o || '') + '>', money = (n, v) => inp(n, typeof v === 'number' ? H.plain(v) : v, 'inputmode="decimal" placeholder="0.00" autocomplete="off"');
  const sel = (n, L, v) => '<select name="' + n + '" id="f-' + n + '">' + L.map(([k, l]) => '<option value="' + esc(k) + '"' + (String(k) === String(v == null ? '' : v) ? ' selected' : '') + '>' + esc(l) + '</option>').join('') + '</select>';
  const rm = (v, l) => { const n = H.parseRM(v); if (n == null) throw new Error(l + ' tidak sah. Contoh: 125.50'); return n; };
  const day = v => { if (v === '') return null; if (!/^\d{1,2}$/.test(v) || +v < 1 || +v > 31) throw new Error('Hari akhir bayaran mesti antara 1 dan 31.'); return +v; };
  const effect = (a, b) => '<p>Jumlah bajet <b>' + f(a.total) + '</b> menjadi <b>' + f(b.total) + '</b>.</p><p>' + (b.income == null ? 'Gaji bulan ini belum dimasukkan.' : 'Pendapatan ' + f(b.income) + '.') + '</p><p style="margin-top:8px">' + (b.diff == null ? '' : b.diff < 0 ? tag('Kurang ' + f(-b.diff), 'bad') : b.diff ? tag('Lebihan ' + f(b.diff), 'ok') : tag('Seimbang', 'ok')) + '</p>';

  /* ---------- borang transaksi ---------- */
  const METHOD = ['', 'Pindahan bank', 'DuitNow QR', 'Kad debit', 'Autodebit', 'Tunai', 'E-dompet', 'Lain-lain'];
  const insts = (v) => [...H.billAccs(S).flatMap(a => a.bills.filter(b => !b.done || v === a.id + '|' + b.month).map(b => [a.id + '|' + b.month, a.name + ', bil ' + H.shortM(b.month) + (b.amount == null ? '' : ', ' + f(b.left)), b.left, b.month])),
    ...H.plans(S).flatMap(p => p.list.filter(x => !x.done || v === 'p-' + p.id + '|' + x.n).map(x => ['p-' + p.id + '|' + x.n, p.name + ' ' + x.n + '/' + p.count + ' (' + H.shortM(x.month) + '), ' + f(x.left), x.left, x.month]))];
  function txBody(v) {
    const t = v.type, B = H.budget(S, H.isMonth(v.month || '') ? v.month : m).items, F = H.funds(S).map(x => [x.id, x.name + ', ' + f(x.balance)]), list = L => [['', 'Pilih'], ...L]; let o = '';
    o += fld('Jenis', sel('type', Object.entries(H.TYPES).filter(([k]) => k !== 'laras'), t));
    if (t === 'masuk') o += fld('Kategori', sel('cat', ['Gaji', 'Elaun', 'Kerja sampingan', 'Bayaran balik', 'Lain-lain'].map(x => [x, x]), v.cat));
    if (t === 'belanja') o += fld('Kategori', sel('ref', list([...B.filter(i => i.group === 'harian').map(i => [i.id, i.name]), ['lain', 'Lain-lain (luar bajet)']]), v.ref));
    if (t === 'bil') o += fld('Komitmen', sel('ref', list(B.filter(i => i.group === 'tetap' && !i.debt).map(i => [i.id, i.name + ', ' + f(i.amount)])), v.ref));
    if (t === 'paylater') o += fld('Ansuran', sel('inst', list(insts(v.inst)), v.inst));
    if (t === 'hutang') { const D = H.debts(S); if (!D.length) return o + '<p class="mute" style="margin-top:12px">Belum ada hutang direkod. Tambah hutang dalam modul Hutang dahulu.</p>'; o += fld('Hutang', sel('debt', D.map(d => [d.id, d.name + ', baki ' + f(d.balance)]), v.debt)); }
    if (t === 'simpan' || t === 'keluar') o += fld('Tabung', sel('ref', list(F), v.ref));
    if (t === 'pindah') o += '<div class="two">' + fld('Daripada', sel('ref', list(F), v.ref)) + fld('Kepada', sel('to', list(F), v.to)) + '</div>';
    o += fld(t === 'hutang' ? 'Jumlah bayaran (RM)' : 'Amaun (RM)', money('amount', v.amount));
    if (t === 'hutang') o += fld('Bahagian prinsipal (RM)', money('principal', v.principal), 'Kosongkan jika semua bayaran mengurangkan hutang. Bakinya dikira sebagai caj.') + '<label class="ck"><input type="checkbox" name="extra" id="f-extra"' + (v.extra ? ' checked' : '') + '>Bayaran tambahan, selain komitmen bulanan</label>';
    o += '<div class="two">' + fld('Tarikh', inp('date', v.date, 'type="date"')) + (t === 'paylater' ? '' : fld('Bulan bajet', inp('month', v.month, 'type="month" placeholder="2027-01"'))) + '</div>';
    if (H.OUT.includes(t)) o += fld('Dibayar daripada', sel('source', [['tunai', 'Tunai atau akaun bulan ini'], ...F], v.source), 'Pilih tabung jika wang diambil terus daripada simpanan.');
    o += fld('Keterangan', inp('desc', v.desc, 'maxlength="120" autocomplete="off"')) + fld('Kaedah', sel('method', [...new Set([...METHOD, v.method || ''])].map(x => [x, x || 'Tidak dinyatakan']), v.method)) + fld('Nota', '<textarea name="notes" id="f-notes" maxlength="500">' + esc(v.notes) + '</textarea>');
    o += v.receipt ? '<div class="btns" style="position:static">' + btn('Buka resit', 'receipt', { id: v.id }, 'sm') + '</div>' + fld('Ganti resit', '<input type="file" name="file" accept="image/*,application/pdf">') : fld('Resit (pilihan)', '<input type="file" name="file" accept="image/*,application/pdf">');
    return o;
  }
  function txForm(init, check) {
    const old = init && init.id ? S.txns[init.id] : null, now = H.today();
    const v = { type: 'belanja', date: now, month: m, source: 'tunai', cat: 'Gaji', ...init };
    if (v.type === 'paylater' && v.ref) v.inst = H.billAcc(S, v.ref) ? v.ref + '|' + v.month : v.ref + '|' + v.n;
    if (v.type === 'paylater' && v.amount == null) { const h = insts(v.inst).find(x => x[0] === v.inst); if (h && h[2] != null) v.amount = h[2]; }
    const send = async x => {
      if (x.type === 'hutang' && !x.debt) throw new Error('Tambah hutang dalam modul Hutang dahulu.');
      const t = { id: old ? old.id : uid('t'), at: old ? old.at : iso(), type: x.type, date: x.date, month: x.month, amount: rm(x.amount, 'Amaun'), desc: x.desc.trim(), method: x.method, notes: x.notes.trim() };
      if (H.OUT.includes(t.type)) t.source = x.source;
      if (t.type === 'masuk') t.cat = x.cat;
      if (['belanja', 'bil', 'simpan', 'keluar', 'pindah'].includes(t.type)) t.ref = x.ref;
      if (t.type === 'pindah') t.to = x.to;
      if (t.type === 'hutang') { t.extra = x.extra; if (x.debt !== 'utama') t.debt = x.debt; const di = [...H.budget(S, x.month).items, ...S.config.templat.items].find(i => H.debtOf(i) === x.debt); if (!t.extra) { if (di) t.ref = di.id; else if (old && old.ref && (old.debt || 'utama') === x.debt) t.ref = old.ref; } if (x.principal !== '') t.principal = rm(x.principal, 'Prinsipal'); }
      if (t.type === 'paylater') {
        const h = insts(x.inst).find(i => i[0] === x.inst); if (!h) throw new Error('Pilih ansuran yang dibayar.');
        const [ref, n] = x.inst.split('|'); t.ref = ref; t.month = h[3]; if (!H.billAcc(S, ref)) { t.n = +n; const p = H.plans(S).find(p => 'p-' + p.id === ref); if (init.arrears || v.month > p.end) t.month = v.month; }
      }
      if (t.ref) t.label = H.refName(S, t);
      const E = H.validate(S, t); if (E.length) throw new Error(E.join(' '));
      if (H.dupes(S, t).length && !await ask('Mungkin pendua', '<p>Transaksi yang sama jenis, tarikh, kategori dan amaun ' + f(t.amount) + ' sudah direkod.</p>', 'Simpan juga')) return false;
      if (!old && ['bil', 'hutang', 'paylater'].includes(t.type) && !t.extra) {
        let full = false; const it = H.budget(S, t.month).items.find(i => i.id === t.ref);
        if (t.type !== 'paylater') full = it && H.itemStatus(S, t.month, it).state === 'dibayar'; else { const h = insts(x.inst).find(i => i[0] === x.inst); full = h[2] != null && t.amount > h[2]; }
        if (full && !await ask('Melebihi amaun perlu dibayar', '<p>' + esc(H.refName(S, t)) + ' sudah cukup dibayar atau bayaran ini melebihi bakinya. Rekod juga?</p>', 'Rekod')) return false;
      }
      if (old && old.receipt) t.receipt = old.receipt;
      if (x.file) { if (x.file.size > 20e6) throw new Error('Fail resit melebihi 20 MB.'); t.receipt = await store.upload(x.file); }
      await put('txns', t.id, t);
      if (old && old.receipt && x.file) store.removeFile(old.receipt.id).catch(() => {});
      toast(old ? 'Transaksi dikemas kini.' : 'Transaksi disimpan.');
    };
    sheet(old ? 'Ubah transaksi' : check ? 'Sahkan ' + check.label : 'Tambah transaksi', txBody(v), old ? 'Simpan' : check ? 'Rekod bayaran' : 'Simpan', send,
      old ? btn('Padam', 'tx-del', { id: old.id }, 'bad') : check ? btn('Tanda sahaja', 'tick', { id: check.id }) : '');
    form = { v, check };
    $('#fb').onchange = e => {
      const x = vals(); delete x.file;
      if (e.target.name === 'type') Object.assign(v, x, { ref: '', inst: '', to: '' });
      else if (e.target.name === 'inst') { const h = insts(x.inst).find(i => i[0] === x.inst); Object.assign(v, x); if (h && h[2] != null) v.amount = h[2]; }
      else if (e.target.name === 'ref' && x.type === 'bil' && !x.amount) { const i = H.budget(S, x.month).items.find(i => i.id === x.ref); Object.assign(v, x); if (i) v.amount = i.amount; }
      else if (e.target.name === 'debt') { Object.assign(v, x); if (!old) { const i = H.budget(S, x.month).items.find(i => H.debtOf(i) === x.debt); v.amount = (i && i.amount) || H.debt(S, x.debt).regular || ''; } }
      else { Object.assign(v, x); return; }
      const file = $('#fb [type=file]'), F = file && file.files; $('#fb').innerHTML = txBody(v); if (F && F.length) $('#fb [type=file]').files = F;
      const again = document.getElementById(e.target.id); if (again) again.focus();
    };
  }
  /* Borang bayaran untuk satu item bajet. */
  function payFor(ref, month, n, check) {
    const it = H.budget(S, month).items.find(i => i.id === ref) || {}, left = it.id ? Math.max(0, H.itemStatus(S, month, it).left) : null, b = { month, ref, amount: left || it.amount };
    if (H.billAcc(S, ref)) return txForm({ type: 'paylater', month, ref }, check);
    if (ref.startsWith('p-')) { const p = H.plans(S).find(p => 'p-' + p.id === ref), x = n ? p.list[n - 1] : p.list.find(x => x.month === month && !x.done) || p.list.find(x => !x.done); if (!x) return toast('Semua ansuran sudah dibayar.'); return txForm({ type: 'paylater', ref, n: x.n, month, arrears: it.arrears }, check); }
    if (it.group === 'tabung') return txForm({ type: 'simpan', ...b }, check);
    if (it.debt) return txForm({ type: 'hutang', debt: H.debtOf(it), ...b }, check);
    if (it.group === 'harian') return txForm({ type: 'belanja', month, ref });
    txForm({ type: 'bil', ...b, method: it.method }, check);
  }
  /* Rekod PayLater berbil yang boleh diubah dalam config.paylater. */
  const acc = (c, id) => id === 'shopee' ? c.shopee : (c.akaun || []).find(a => a.id === id);
  function setCheck(month, id, done) { const d = clone(S.checks[month] || { items: {} }); d.items[id] = { done, at: iso() }; return put('checks', month, d); }
  /* Padam bayaran dan tanda manual bil itu, supaya bil tidak kekal 'dibayar' tanpa rekod. */
  async function dropTx(t) { await del('txns', t.id); if (t.ref && (((S.checks[t.month] || {}).items || {})[t.ref] || {}).done) await setCheck(t.month, t.ref, false); }
  const pays = L => L.length ? '<ul class="rows">' + L.sort((a, b) => H.cmp(b, a)).map(t => window.HBViews.txRow(S, t)).join('') + '</ul>' : '<p class="empty">Belum ada rekod.</p>';

  /* ---------- tindakan ---------- */
  const A = {
    go: d => go(d.to), close: () => $('#sheet').close(), step: d => { m = H.addM(m, +d.d); render(); }, month: d => { m = d.m; render(); scrollTo(0, 0); },
    pick: () => sheet('Pilih bulan', fld('Bulan', inp('mm', m, 'type="month" placeholder="2027-01"')), 'Buka', v => { if (!H.isMonth(v.mm)) throw new Error('Bulan tidak sah.'); m = v.mm; render(); }),
    new: d => txForm(d.type ? { type: d.type } : {}), tx: d => { const t = S.txns[d.id]; if (t) t.type === 'laras' ? A['debt-adj'](t) : txForm(t); },
    async 'tx-del'(d) { const t = S.txns[d.id]; if (!await ask('Padam transaksi?', '<p>' + esc(H.refName(S, t)) + ', ' + f(t.type === 'laras' ? t.balance : t.amount) + ' pada ' + H.nameD(t.date) + '. Baki dan status bayaran akan dikira semula.' + (t.receipt ? ' Resit turut dipadam.' : '') + '</p>', 'Padam', 1)) return; await dropTx(t); if (t.receipt) store.removeFile(t.receipt.id).catch(() => {}); $('#sheet').close(); toast('Transaksi dipadam.'); },
    async receipt(d) { const u = await store.fileUrl(S.txns[d.id].receipt), r = S.txns[d.id].receipt; sheet('Resit', /^image\//.test(r.type) ? '<img alt="Resit" style="max-width:100%;border-radius:12px;margin-top:14px" src="' + esc(u) + '">' : '<p style="margin-top:14px"><a target="_blank" rel="noopener" href="' + esc(u) + '">Buka ' + esc(r.name) + '</a></p>'); },
    'more-tx': () => { ui.shown = (ui.shown || 60) + 60; render(); }, cf: d => { ui.cf = d.v; render(); }, rep: d => { ui.rep = d.v; render(); }, yr: d => { ui.yr = d.v; render(); },
    pay: d => payFor(d.ref, d.month, +d.n || 0), tick: async d => { const mm = form && form.check ? form.check.month : m; await setCheck(mm, d.id, true); $('#sheet').close(); toast('Ditanda. Tiada bayaran direkod.'); },

    /* Langkah pertama setiap bulan: jumlah gaji. Selepas disimpan, terus ke semakan bajet. */
    income(d) {
      if (d && d.m) { m = d.m; render(); }
      const g = H.salary(S, m), one = g.list.length === 1 ? g.list[0] : null, many = g.list.length > 1, plan = H.totals(H.budget(S, m)).total, other = g.total - (one ? one.amount : 0), prev = H.salary(S, H.addM(m, -1));
      const cur = H.today(), body = (many ? '<p style="margin-top:12px">Gaji direkod ' + g.list.length + ' kali, jumlah ' + f(g.amount) + '. Tekan rekod untuk mengubahnya, atau tambah satu lagi di bawah.</p>' + pays([...g.list]) : '') +
        fld(many ? 'Tambah gaji lain (RM)' : 'Jumlah gaji bersih (RM)', money('amount', one ? one.amount : null), prev.set ? 'Untuk rujukan, ' + H.nameM(H.addM(m, -1)) + ' ialah ' + f(prev.amount) + '.' : '') + fld('Tarikh terima', inp('date', one ? one.date : cur, 'type="date"')) + '<p id="fx" style="margin-top:14px" aria-live="polite"></p>';
      sheet((one ? 'Ubah gaji ' : 'Gaji ') + H.nameM(m), body, S.months[m] ? 'Simpan gaji' : 'Simpan dan semak bajet', async v => {
        const t = { ...(one || { id: uid('t'), at: iso(), type: 'masuk', cat: 'Gaji', month: m, desc: 'Gaji ' + H.shortM(m), method: '', notes: '' }), amount: rm(v.amount, 'Gaji'), date: v.date }, E = H.validate(S, t); if (E.length) throw new Error(E.join(' '));
        await put('txns', t.id, t); toast('Gaji ' + H.nameM(m) + ' disimpan.');
        if (!S.months[m]) { A.approve(); return false; }
      });
      const fx = () => { const a = H.parseRM($('#f-amount').value), x = a == null ? null : a + other - plan; $('#fx').innerHTML = x == null ? '' : 'Bajet ' + f(plan) + '. ' + (x < 0 ? tag('Kurang ' + f(-x), 'bad') : x ? tag('Lebihan ' + f(x), 'ok') : tag('Seimbang', 'ok')); };
      $('#f-amount').oninput = fx; fx();
    },
    /* Semak dan laras peruntukan bulan ini mengikut gaji, kemudian luluskan. */
    approve() {
      if (S.months[m]) return; if (!H.salary(S, m).set) return A.income();
      const D = H.draft(S, m), bill = i => (i.group === 'shopee' && i.amount != null) || i.group === 'ansuran';
      sheet('Luluskan bajet ' + H.nameM(m), '<div class="figs" style="grid-template-columns:repeat(2,1fr);margin-top:14px"><div><small>Pendapatan</small><b>' + f(D.income) + '</b></div><div><small>Jumlah bajet</small><b id="ap-t"></b></div></div><p id="ap-d" style="margin-top:12px" aria-live="polite"></p><p class="mute" style="margin-top:8px">Laras amaun mengikut gaji bulan ini jika perlu. Perubahan di sini untuk ' + H.nameM(m) + ' sahaja. Bil PayLater diubah dalam modul PayLater.</p><ul class="rows" style="margin-top:10px">' + D.items.map(i => '<li>' + (bill(i) ? '<div class="row"><span>' + esc(i.name) + '</span><span class="amt">' + f(i.amount) + '</span></div>' : '<label class="row ed"><span>' + esc(i.name) + (i.amount == null ? '<small>Isi amaun sebenar</small>' : '') + '</span>' + money('a-' + i.id, i.amount) + '</label>') + '</li>').join('') + '</ul>', 'Luluskan', async v => {
        const r = clone(D); delete r.draft; for (const i of r.items) if (!bill(i)) i.amount = rm(v['a-' + i.id], i.name);
        const t = H.totals(r); if (t.diff < 0 && !await ask('Luluskan dengan kekurangan?', '<p>Bajet ' + f(t.total) + ' melebihi pendapatan ' + f(t.income) + ' sebanyak <b>' + f(-t.diff) + '</b>.</p>', 'Luluskan juga')) return false;
        const nb = r.items.filter(i => i.group === 'shopee' && !bill(D.items.find(x => x.id === i.id))); if (nb.length) await conf('paylater', d => nb.forEach(i => { acc(d, i.id).bills.find(b => b.month === m).amount = i.amount; }));
        await put('months', m, { ...r, approvedAt: iso(), revisions: [] }); toast('Bajet ' + H.nameM(m) + ' diluluskan.');
      });
      const up = () => { const v = vals(), r = clone(D); r.items.forEach(i => { if (!bill(i)) i.amount = H.parseRM(v['a-' + i.id]); }); const t = H.totals(r); $('#ap-t').textContent = f(t.total); $('#ap-d').innerHTML = t.diff < 0 ? tag('Kurang ' + f(-t.diff), 'bad') : t.diff ? tag('Lebihan ' + f(t.diff) + ' belum diagihkan', 'ok') : tag('Seimbang', 'ok'); };
      $('#fb').oninput = up; up();
    },
    /* Laras semua amaun dan hari akhir dalam satu skrin, sebelum atau selepas diluluskan. */
    adjust() {
      const b = H.budget(S, m), dr = !!b.draft, inTp = i => S.config.templat.items.some(x => x.id === i.id), tet = i => i.group === 'tetap', plan = i => i.group === 'ansuran';
      const row = i => plan(i) ? '<li><div class="row"><span>' + esc(i.name) + '<small>Ubah dalam PayLater, Tetapan pelan</small></span><span class="amt">' + f(i.amount) + '</span></div></li>'
        : '<li><div class="row adj' + (tet(i) ? ' d' : '') + '"><span>' + esc(i.name) + (i.due ? '<small>Bil ini akhir ' + esc(H.nameD(i.due)) + '</small>' : '') + '</span>' + (tet(i) ? inp('d-' + i.id, i.dueDay, 'inputmode="numeric" placeholder="Hari" aria-label="Hari akhir bayaran ' + esc(i.name) + '"') : '') + inp('a-' + i.id, H.plain(i.amount), 'inputmode="decimal" placeholder="0.00" autocomplete="off" aria-label="Amaun ' + esc(i.name) + '"') + '</div></li>';
      sheet('Laras bajet ' + H.nameM(m), '<div class="live"><div><small>Bajet</small><b id="aj-t"></b></div><div id="aj-d" aria-live="polite"></div></div>' + fld('Guna untuk', sel('scope', [['satu', H.nameM(m) + ' sahaja'], ['terus', H.nameM(m) + ' dan bulan akan datang']], 'satu'), H.billAccs(S).length ? 'Bil PayLater sentiasa untuk bulan ini sahaja.' : '') +
        H.GROUPS.map(g => { const L = b.items.filter(i => i.group === g.id); return L.length ? '<div class="head" style="margin-top:20px"><h3>' + esc(H.groupName(S, g)) + '</h3>' + (g.id === 'tetap' ? '<small>Hari akhir, amaun RM</small>' : '<small>RM</small>') + '</div><ul class="rows">' + L.map(row).join('') + '</ul>' : ''; }).join(''), 'Semak perubahan', async v => {
          const C = []; for (const i of b.items) { if (plan(i)) continue; const n = {}, a = v['a-' + i.id].trim() === '' && i.amount == null ? null : rm(v['a-' + i.id], i.name); if (a !== i.amount) n.amount = a; if (tet(i)) { const d = day(v['d-' + i.id].trim()); if (d !== (i.dueDay || null)) n.dueDay = d; } if (Object.keys(n).length) C.push({ i, n }); }
          if (!C.length) throw new Error('Tiada perubahan dibuat.');
          const all = v.scope === 'terus', nx = clone(b); C.forEach(({ i, n }) => Object.assign(nx.items.find(x => x.id === i.id), n));
          const say = ({ i, n }) => i.name + ('amount' in n ? ' ' + f(i.amount) + ' menjadi ' + f(n.amount) : '') + ('dueDay' in n ? (n.dueDay ? ', akhir ' + n.dueDay + ' hb' : ', tanpa hari akhir') : '');
          if (!await ask('Sahkan ' + C.length + ' perubahan', '<ul class="rows">' + C.map(c => '<li style="padding:8px 0">' + esc(say(c)) + '</li>').join('') + '</ul><p style="margin-top:8px">Untuk ' + H.nameM(m) + (all ? ' dan bulan akan datang' : ' sahaja') + (m < H.today().slice(0, 7) ? '. Ini bulan yang sudah lepas' : '') + '.</p>' + effect(H.totals(b), H.totals(nx)), 'Sahkan')) return false;
          const isB = c => c.i.group === 'shopee', B = C.filter(isB), T = C.filter(c => !isB(c) && inTp(c.i));
          if (B.length) await conf('paylater', c => B.forEach(({ i, n }) => { const a = acc(c, i.id), e = a && a.bills.find(x => x.month === m); if (e) { e.history = [...(e.history || []), { amount: e.amount, at: iso() }]; e.amount = n.amount; } }));
          if (T.length && (all || dr)) await conf('templat', c => T.forEach(({ i, n }) => { const x = c.items.find(y => y.id === i.id), own = (x.bills || {})[m]; if (all) Object.assign(x, n); if (dr && (!all || own)) x.bills = { ...x.bills, [m]: { ...own, ...n } }; }));
          if (!dr) for (const k of all ? Object.keys(S.months).filter(k => k >= m) : [m]) { const D = C.filter(c => (k === m || !isB(c)) && S.months[k].items.some(x => x.id === c.i.id)); if (D.length) await put('months', k, H.revise(S.months[k], r => D.forEach(({ i, n }) => Object.assign(r.items.find(x => x.id === i.id), n)), D.map(say).join('; '), iso())); }
          toast('Bajet ' + H.nameM(m) + ' dilaras.');
        });
      const up = () => { const v = vals(), r = clone(b); r.items.forEach(i => { if (!plan(i)) i.amount = H.parseRM(v['a-' + i.id]); }); const t = H.totals(r); $('#aj-t').textContent = f(t.total); $('#aj-d').innerHTML = t.diff == null ? tag('Gaji belum diisi', 'warn') : t.diff < 0 ? tag('Kurang ' + f(-t.diff), 'bad') : t.diff ? tag('Lebihan ' + f(t.diff), 'ok') : tag('Seimbang', 'ok'); };
      $('#fb').oninput = up; up();
    },
    item(d) {
      const rec = H.budget(S, m), it = rec.items.find(i => i.id === d.id); if (!it) return;
      if (it.group === 'shopee') return A.bill({ acc: it.id, month: m }); if (it.group === 'ansuran') { const p = H.plans(S).find(p => 'p-' + p.id === it.id), x = p.list.find(x => x.month === m) || p.list.find(x => !x.done); return x && A.inst({ ref: it.id, n: x.n, month: m }); }
      const st = H.itemStatus(S, m, it), dr = rec.draft, tp = S.config.templat.items.find(i => i.id === it.id), H2 = H.txns(S).filter(t => t.ref === it.id), tet = it.group === 'tetap';
      sheet(it.name, '<div class="figs" style="grid-template-columns:repeat(3,1fr);margin-top:14px"><div><small>Bajet</small><b style="font-size:18px">' + f(it.amount) + '</b></div><div><small>Sebenar</small><b style="font-size:18px">' + f(st.paid) + '</b></div><div><small>Baki</small><b style="font-size:18px">' + f(st.left) + '</b></div></div>' + bar(st.pct, st.left < 0 ? 'over' : '') + '<div class="btns" style="position:static;margin-top:12px">' + btn(it.group === 'harian' ? 'Rekod belanja' : it.group === 'tabung' ? 'Rekod simpanan' : 'Rekod bayaran', 'pay', { ref: it.id, month: m }, 'go') + '</div><h3 style="margin-top:20px">Ubah perkara</h3>' +
        fld('Nama', inp('name', it.name, 'maxlength="60"')) + '<div class="two">' + fld('Amaun (RM)', money('amount', it.amount)) + (tet ? fld('Hari akhir biasa', inp('dueDay', it.dueDay, 'inputmode="numeric" placeholder="1 hingga 31"')) : '') + '</div>' + (tet ? fld('Tarikh akhir bil ' + H.nameM(m), inp('due', it.due, 'type="date"'), 'Ikut bil sebenar bulan ini. Kosongkan untuk guna hari akhir bayaran biasa.') : '') + (tet ? fld('Kaedah bayaran', sel('method', [...new Set([...METHOD, it.method || ''])].map(x => [x, x || 'Tidak dinyatakan']), it.method)) : '') + fld('Nota', inp('notes', it.notes, 'maxlength="300"')) +
        (fld('Guna untuk', sel('scope', tp ? [['satu', H.nameM(m) + ' sahaja'], ['terus', H.nameM(m) + ' dan bulan akan datang']] : [['satu', H.nameM(m) + ' sahaja']], 'satu'))) +
        '<h3 style="margin-top:22px">Sejarah</h3>' + pays(H2), 'Semak perubahan', async v => {
          const n = { name: v.name.trim(), amount: rm(v.amount, 'Amaun'), notes: v.notes.trim() }; if (!n.name) throw new Error('Nama diperlukan.'); if (tet) { n.dueDay = day(v.dueDay.trim()); n.method = v.method; if (v.due && !H.isDate(v.due)) throw new Error('Tarikh akhir tidak sah.'); }
          await change(it, n, v.scope === 'terus', !dr, tet ? v.due || null : undefined);
        }, btn('Buang', 'item-del', { id: it.id }, 'bad'));
    },
    tour(d) {
      const n = +d.n || 0, [h, pic, a, b] = TOUR[n], end = n === TOUR.length - 1;
      sheet(h, pic + '<p style="margin-top:16px;font-size:18px">' + a + '</p><p class="mute" style="margin-top:10px">' + b + '</p><div class="dots" role="img" aria-label="Langkah ' + (n + 1) + ' daripada ' + TOUR.length + '">' + TOUR.map((_, i) => '<i' + (i === n ? ' class="on"' : '') + '></i>').join('') + '</div>', end ? 'Faham, mula' : 'Seterusnya', () => { if (end) return; A.tour({ n: n + 1 }); return false; }, n ? btn('Kembali', 'tour', { n: n - 1 }) : '');
    },
    'tutor-off': async () => { await conf('profil', c => { delete c.tutor; }); toast('Disembunyikan. Tutorial ada dalam Lagi, Cara guna.'); },
    'item-new'(d) {
      sheet('Tambah perkara bajet', fld('Kumpulan', sel('group', H.GROUPS.filter(g => g.id !== 'shopee' && g.id !== 'ansuran').map(g => [g.id, g.name]), (d && d.group) || 'tetap')) + fld('Nama', inp('name', '', 'maxlength="60" autocomplete="off"')) + '<div class="two">' + fld('Amaun (RM)', money('amount')) + fld('Hari akhir bayaran', inp('dueDay', '', 'inputmode="numeric" placeholder="Pilihan"')) + '</div>' + fld('Kekerapan', sel('rec', [['1', 'Setiap bulan'], ...(S.months[m] ? [['', H.nameM(m) + ' sahaja']] : [])], '1')) + '<p class="mute" style="margin-top:12px">Ansuran PayLater ditambah dalam modul PayLater.</p>', 'Semak kesan', async v => {
        const name = v.name.trim(); if (!name) throw new Error('Nama diperlukan.'); const it = { id: uid('i'), group: v.group, name, amount: rm(v.amount, 'Amaun'), dueDay: day(v.dueDay.trim()), method: '', notes: '', recurring: !!v.rec };
        const b = H.budget(S, m), n = clone(b); n.items.push(it); if (!await ask('Tambah ' + name + '?', effect(H.totals(b), H.totals(n)), 'Tambah')) return false;
        if (v.group === 'tabung') await conf('dana', d => { d.funds.push({ id: it.id, name, purpose: '', target: null, opening: 0, notes: '' }); });
        if (v.rec) await conf('templat', d => { d.items.push(it); });
        if (S.months[m]) await put('months', m, H.revise(S.months[m], r => { r.items.push(it); }, 'Tambah ' + name + ' ' + f(it.amount), iso())); toast(name + ' ditambah.');
      });
    },
    async 'item-del'(d) {
      const b = H.budget(S, m), it = b.items.find(i => i.id === d.id), n = clone(b); n.items = n.items.filter(i => i.id !== it.id);
      if (H.itemPaid(S, m, it.id)) throw new Error('Sudah ada bayaran bulan ini, jadi ' + it.name + ' tidak boleh dibuang daripada ' + H.nameM(m) + '.');
      if (it.debt && H.debt(S, H.debtOf(it)).balance > 0) throw new Error('Hutang masih berbaki. Komitmen ini kekal sehingga hutang selesai.');
      if (!await ask('Buang ' + it.name + '?', '<p>Dibuang daripada ' + H.nameM(m) + ' dan bulan akan datang. Bulan lepas dan sejarah bayaran kekal.</p>' + effect(H.totals(b), H.totals(n)), 'Buang', 1)) return;
      await conf('templat', c => { c.items = c.items.filter(i => i.id !== it.id); });
      if (S.months[m]) await put('months', m, H.revise(S.months[m], r => { r.items = r.items.filter(i => i.id !== it.id); }, 'Buang ' + it.name + ' ' + f(it.amount), iso()));
      $('#sheet').close(); toast(it.name + ' dibuang.');
    },

    'bill-new'(d) { const a = d.acc && H.billAcc(S, d.acc), L = a ? a.bills : []; A.bill({ acc: a ? a.id : '', month: L.length ? H.addM(L[L.length - 1].month, 1) : m }); },
    bill(d) {
      const a = d.acc ? H.billAcc(S, d.acc) : null, b = a && a.bills.find(x => x.month === d.month), nw = !b, x = b || { month: d.month, due: H.addM(d.month, 1) + '-01', amount: null, pays: [] }, id = a ? a.id : H.billName(S) ? 'b-' + uid('a') : 'shopee';
      sheet(!a ? 'Tambah PayLater' : nw ? 'Tambah bil ' + a.name : 'Bil ' + a.name + ', ' + H.nameM(x.month), fld('Nama PayLater', inp('name', a ? a.name : '', 'maxlength="30" autocomplete="off" placeholder="Taip nama PayLater anda"')) + (nw ? fld('Bulan bil', inp('month', x.month, 'type="month" placeholder="2027-05"')) : b.done ? '<p style="margin-top:12px">' + tag('Dibayar', 'ok') + '</p>' : '<div class="btns" style="position:static;margin-top:14px">' + btn('Rekod bayaran', 'pay', { ref: id, month: x.month }, 'go') + '</div>') +
        fld('Amaun bil sebenar (RM)', money('amount', x.amount), 'Kosongkan jika belum diketahui.') + fld('Tarikh akhir bayaran', inp('due', x.due, 'type="date"')) + (nw ? '' : '<h3 style="margin-top:22px">Sejarah bayaran</h3>' + pays([...x.pays])), 'Simpan bil', async v => {
          const nm = v.name.trim(); if (!nm) throw new Error('Nama PayLater diperlukan.'); if (H.billAccs(S).some(y => y.id !== id && y.name.toLowerCase() === nm.toLowerCase())) throw new Error('Nama PayLater itu sudah ada. Tambah bil di bawah nama itu.');
          const mo = nw ? v.month : x.month; if (!H.isMonth(mo)) throw new Error('Bulan tidak sah.'); if (!H.isDate(v.due)) throw new Error('Tarikh akhir tidak sah.'); if (nw && a && a.bills.some(b => b.month === mo)) throw new Error('Bil bulan itu sudah ada.');
          const am = v.amount.trim() === '' ? null : rm(v.amount, 'Amaun'), rec = S.months[mo] && H.budget(S, mo), own = r => r.items.find(i => i.id === id), set = r => { const i = own(r); if (i) { i.amount = am; i.due = v.due; i.name = nm; } else r.items.push({ id, group: 'shopee', name: nm, amount: am, due: v.due }); }; let upd = false;
          if (rec && am != null) { const i = own(rec); if (!i || i.amount !== am || i.due !== v.due) { const n = clone(rec); set(n); if (!await ask('Kemas kini bajet ' + H.nameM(mo) + '?', '<p>Bil ' + esc(nm) + ' ' + (i ? f(i.amount) + ' menjadi ' : 'baharu ') + f(am) + '.</p>' + effect(H.totals(rec), H.totals(n)), 'Kemas kini')) return false; upd = true; } }
          await conf('paylater', c => {
            if (id === 'shopee') c.shopee = { ...c.shopee, bills: (c.shopee || {}).bills || [] }; else if (!acc(c, id)) c.akaun = [...(c.akaun || []), { id, bills: [] }];
            const o = acc(c, id), e = o.bills.find(b => b.month === mo); o.name = nm; if (e) { if (e.amount !== am) e.history = [...(e.history || []), { amount: e.amount, at: iso() }]; e.amount = am; e.due = v.due; } else o.bills.push({ month: mo, due: v.due, amount: am });
          });
          if (upd) await put('months', mo, H.revise(rec, set, 'Bil ' + nm + ' ' + f(am), iso())); toast('Bil ' + nm + ' disimpan.');
        }, b && !b.pays.length ? btn('Buang', 'bill-del', { acc: id, month: x.month }, 'bad') : '');
    },
    async 'bill-del'(d) {
      const a = H.billAcc(S, d.acc), b = a.bills.find(x => x.month === d.month), last = a.bills.length === 1; if (b.pays.length) throw new Error('Bil ini sudah ada bayaran.');
      if (!await ask('Buang bil ' + a.name + '?', '<p>Bil ' + H.nameM(b.month) + ', ' + f(b.amount) + '.' + (last ? ' Ini bil terakhir, jadi ' + esc(a.name) + ' turut dibuang daripada senarai PayLater.' : '') + '</p>', 'Buang', 1)) return;
      const rec = S.months[b.month]; if (rec && rec.items.some(i => i.id === a.id)) await put('months', b.month, H.revise(rec, r => { r.items = r.items.filter(i => i.id !== a.id); }, 'Buang bil ' + a.name + ' ' + f(b.amount), iso()));
      const used = H.txns(S).some(t => t.ref === a.id);
      await conf('paylater', c => { const o = acc(c, a.id); o.bills = o.bills.filter(x => x.month !== b.month); if (last && !used) { if (a.id === 'shopee') c.shopee = { bills: [] }; else c.akaun = c.akaun.filter(x => x.id !== a.id); } });
      $('#sheet').close(); toast('Bil dibuang.');
    },
    inst(d) { const p = H.plans(S).find(p => 'p-' + p.id === d.ref), x = p.list[d.n - 1]; sheet(p.name + ', ansuran ' + x.n + '/' + p.count, '<div class="figs" style="grid-template-columns:repeat(2,1fr);margin-top:14px"><div><small>' + H.nameM(x.month) + '</small><b>' + f(x.amount) + '</b></div><div><small>Baki ansuran</small><b>' + f(x.left) + '</b></div></div>' + (x.done ? '<p style="margin-top:12px">' + tag('Dibayar', 'ok') + '</p>' : '<div class="btns" style="position:static">' + btn('Rekod bayaran', 'pay', { ref: d.ref, month: d.month, n: x.n }, 'go') + '</div>') + '<h3 style="margin-top:20px">Sejarah bayaran</h3>' + pays([...x.pays])); },
    plan(d) {
      const p = d.id ? H.plans(S).find(p => p.id === d.id) : null, lock = p && p.paid > 0;
      sheet(p ? 'Tetapan ' + p.name : 'Tambah pelan ansuran', fld('Penyedia', inp('provider', p ? p.provider : '', 'maxlength="40" autocomplete="off" placeholder="Nama app atau kedai ansuran"')) + fld('Produk', inp('name', p ? p.name : '', 'maxlength="60"')) + (lock ? '<p class="mute" style="margin-top:12px">Amaun, bilangan dan bulan mula dikunci kerana sudah ada bayaran direkod.</p>' : '<div class="two">' + fld('Ansuran sebulan (RM)', money('amount', p ? p.amount : null)) + fld('Bilangan', inp('count', p ? p.count : '', 'inputmode="numeric"')) + '</div>' + fld('Bulan pertama', inp('start', p ? p.start : m, 'type="month" placeholder="2027-01"'))) + fld('Hari akhir bayaran', inp('dueDay', p ? p.dueDay : '', 'inputmode="numeric" placeholder="1 hingga 31"'), 'Semak dalam aplikasi. Kosongkan jika belum pasti.'), 'Simpan', async v => {
        const o = { provider: v.provider.trim() || 'PayLater', name: v.name.trim(), dueDay: day(v.dueDay.trim()) }; if (!o.name) throw new Error('Nama produk diperlukan.');
        if (!lock) { o.amount = rm(v.amount, 'Ansuran'); o.count = +v.count; o.start = v.start; if (!Number.isInteger(o.count) || o.count < 1 || o.count > 60) throw new Error('Bilangan ansuran mesti 1 hingga 60.'); if (!H.isMonth(o.start)) throw new Error('Bulan pertama tidak sah.'); if (!o.amount) throw new Error('Ansuran mesti lebih daripada RM0.00.'); }
        const hit = Object.keys(S.months).filter(k => k >= H.today().slice(0, 7) && (p ? S.months[k].items.some(i => i.id === 'p-' + p.id) : k >= o.start && H.diffM(o.start, k) < o.count));
        if (!lock && (!p || p.amount !== o.amount) && !await ask('Sahkan pelan', '<p>' + o.count + ' ansuran ' + f(o.amount) + ', jumlah <b>' + f(o.amount * o.count) + '</b>, ' + H.nameM(o.start) + ' hingga ' + H.nameM(H.addM(o.start, o.count - 1)) + '.</p>' + (hit.length ? '<p>Bajet yang disemak semula: ' + hit.map(H.nameM).join(', ') + '.</p>' : ''), 'Sahkan')) return false;
        const id = p ? p.id : uid('a');
        await conf('paylater', c => { c.shopee = c.shopee || { bills: [] }; c.plans = c.plans || []; const e = c.plans.find(x => x.id === id); if (e) Object.assign(e, o); else c.plans.push({ id, ...o }); });
        for (const k of hit) { const pl = H.plans(S).find(x => x.id === id), x = pl.list.find(x => x.month === k); if (x) await put('months', k, H.revise(S.months[k], r => { const i = r.items.find(i => i.id === 'p-' + id), n = { id: 'p-' + id, group: 'ansuran', name: pl.name, amount: pl.amount, due: x.due, n: x.n }; if (i) Object.assign(i, n); else r.items.push(n); }, 'Pelan ' + pl.name, iso())); } toast('Pelan disimpan.');
      });
    },

    'debt-go'(d) { ui.debt = d.debt; go('hutang'); },
    'debt-open'(d) { ui.debt = d.debt; render(); $('#hd').scrollIntoView({ block: 'start' }); },
    'debt-pay'(d) { const id = d.debt || 'utama', i = H.budget(S, m).items.find(i => H.debtOf(i) === id); i ? payFor(i.id, m) : txForm({ type: 'hutang', debt: id, amount: H.debt(S, id).regular || null }); },
    'debt-adj'(t) {
      const e = t && t.id ? t : null, id = (t && t.debt) || 'utama'; sheet(e ? 'Ubah pelarasan' : 'Laras baki ' + (H.debt(S, id).name || 'hutang'), '<p style="margin-top:12px">Baki direkod sekarang ' + f(H.debt(S, id).balance) + '. Guna pelarasan jika penyata sebenar berbeza.</p>' + fld('Baki sebenar (RM)', money('balance', e ? e.balance : null)) + fld('Tarikh', inp('date', e ? e.date : H.today(), 'type="date"')) + fld('Sebab', inp('notes', e ? e.notes : '', 'maxlength="200"')), 'Simpan', async v => {
        const x = { id: e ? e.id : uid('t'), at: e ? e.at : iso(), type: 'laras', date: v.date, month: v.date.slice(0, 7), balance: rm(v.balance, 'Baki'), notes: v.notes.trim(), desc: '', ...(id === 'utama' ? {} : { debt: id }) }, E = H.validate(S, x); if (E.length) throw new Error(E.join(' '));
        if (!await ask('Sahkan pelarasan', '<p>Baki hutang pada ' + H.nameD(x.date) + ' ditetapkan kepada <b>' + f(x.balance) + '</b>. Bayaran selepas tarikh itu ditolak daripada baki ini.</p>', 'Sahkan')) return false; await put('txns', x.id, x); toast('Baki hutang dilaras.');
      }, e ? btn('Padam', 'tx-del', { id: e.id }, 'bad') : '');
    },
    'debt-set'(q) { const first = H.debt(S), free = !first.start && !first.hist.length, id = q.debt || (free ? 'utama' : 'h-' + uid('d')), d = H.debt(S, id), none = !d.start && !d.hist.length, link = S.config.templat.items.some(i => H.debtOf(i) === id); sheet(none ? 'Tambah hutang' : 'Sasaran bayaran hutang', fld('Nama hutang', inp('name', d.name, 'maxlength="40" autocomplete="off" placeholder="Taip nama hutang anda"')) + fld(none ? 'Baki hutang sekarang (RM)' : 'Baki permulaan (RM)', money('start', none ? null : d.start)) + '<div class="two">' + fld('Bayaran biasa (RM)', money('regular', none ? null : d.regular)) + fld('Tambahan (RM)', money('extra', none ? null : d.extra)) + '</div><p class="mute" style="margin-top:12px">' + (link ? 'Ini mengubah anggaran sahaja. Amaun bajet diubah dalam Bajet bulanan.' : 'Bayaran biasa akan ditambah ke komitmen setiap bulan.') + '</p>', 'Simpan', async v => { const n = { name: v.name.trim(), start: rm(v.start, 'Baki permulaan'), regular: rm(v.regular || '0', 'Bayaran biasa'), extra: rm(v.extra || '0', 'Tambahan') }; if (!n.name) throw new Error('Nama hutang diperlukan.'); if (H.debts(S).some(y => y.id !== id && y.name.toLowerCase() === n.name.toLowerCase())) throw new Error('Nama hutang itu sudah ada.'); if (none && !n.start) throw new Error('Masukkan baki hutang sekarang.'); const it = !link && n.regular ? { id: uid('i'), group: 'tetap', name: n.name, amount: n.regular, dueDay: null, method: '', notes: '', recurring: true, debt: id === 'utama' ? true : id } : null; if (it && S.months[m]) { const b = H.budget(S, m), x = clone(b); x.items.push(it); if (!await ask('Tambah ' + n.name + ' ke bajet ' + H.nameM(m) + '?', effect(H.totals(b), H.totals(x)), 'Tambah')) return false; } if (!none && n.start !== d.start && !await ask('Ubah baki permulaan?', '<p>' + f(d.start) + ' menjadi <b>' + f(n.start) + '</b>. Semua baki dalam sejarah akan dikira semula.</p>', 'Ubah')) return false; await conf('hutang', c => { if (id === 'utama') return void Object.assign(c, n); const e = (c.lain || []).find(x => x.id === id); if (e) Object.assign(e, n); else c.lain = [...(c.lain || []), { id, ...n }]; }); ui.debt = id; if (it) { await conf('templat', c => { c.items.push(it); }); if (S.months[m]) await put('months', m, H.revise(S.months[m], r => { r.items.push(it); }, 'Tambah ' + n.name + ' ' + f(it.amount), iso())); } toast(none ? 'Hutang ditambah.' : 'Sasaran disimpan.'); }, !none && !d.hist.length ? btn('Buang', 'debt-del', { debt: id }, 'bad') : ''); },
    async 'debt-del'(q) {
      const d = H.debt(S, q.debt), mine = i => H.debtOf(i) === d.id; if (d.hist.length) throw new Error('Hutang ini sudah ada bayaran.');
      if (!await ask('Buang hutang ' + d.name + '?', '<p>Baki ' + f(d.balance) + '. Komitmen bulanannya turut dibuang daripada ' + H.nameM(m) + ' dan bulan akan datang.</p>', 'Buang', 1)) return;
      for (const k of Object.keys(S.months).filter(k => k >= m && S.months[k].items.some(mine))) await put('months', k, H.revise(S.months[k], r => { r.items = r.items.filter(i => !mine(i)); }, 'Buang hutang ' + d.name, iso()));
      await conf('templat', c => { c.items = c.items.filter(i => !mine(i)); });
      await conf('hutang', c => { if (d.id === 'utama') Object.assign(c, { name: '', start: 0, regular: 0, extra: 0 }); else c.lain = c.lain.filter(x => x.id !== d.id); }); $('#sheet').close(); toast('Hutang dibuang.');
    },
    fund(d) {
      const x = H.fund(S, d.id); sheet(x.name, '<p class="big n" style="margin-top:12px">' + f(x.balance) + '</p><p class="mute">Masuk ' + f(x.inn) + ', keluar ' + f(x.out) + (x.opening ? ', baki awal ' + f(x.opening) : '') + '</p>' + (x.target ? bar(x.pct) : '') + '<div class="btns" style="position:static;margin-top:14px">' + btn('Simpan masuk', 'fund-tx', { type: 'simpan', ref: x.id }, 'go') + btn('Keluarkan', 'fund-tx', { type: 'keluar', ref: x.id }) + btn('Pindah', 'fund-tx', { type: 'pindah', ref: x.id }) + '</div>' +
        '<div class="two">' + fld('Sasaran (RM)', money('target', x.target)) + fld('Baki awal (RM)', money('opening', x.opening || 0)) + '</div>' + fld('Tujuan', inp('purpose', x.purpose, 'maxlength="120"')) + fld('Nota', inp('notes', x.notes, 'maxlength="300"')) + '<h3 style="margin-top:22px">Sejarah</h3>' + (x.moves.length ? '<ul class="rows">' + x.moves.map(v => '<li><button type="button" class="row"' + act('tx', { id: v.t.id }) + '><span>' + esc(v.t.desc || H.TYPES[v.t.type]) + '<small>' + H.nameD(v.t.date) + '</small></span><span class="amt">' + (v.d > 0 ? '+' : '') + f(v.d) + '</span></button></li>').join('') + '</ul>' : '<p class="empty">Belum ada simpanan direkod.</p>'), 'Simpan tetapan', async v => {
          const o = { target: v.target.trim() === '' ? null : rm(v.target, 'Sasaran') || null, opening: rm(v.opening || '0', 'Baki awal'), purpose: v.purpose.trim(), notes: v.notes.trim() };
          if (o.opening !== (x.opening || 0) && !await ask('Ubah baki awal?', '<p>Baki awal ' + f(x.opening || 0) + ' menjadi <b>' + f(o.opening) + '</b>. Guna ini hanya untuk wang yang memang sudah ada sebelum app digunakan.</p>', 'Ubah')) return false;
          await conf('dana', c => Object.assign(c.funds.find(y => y.id === x.id), o)); toast('Tabung dikemas kini.');
        });
    },
    'fund-tx': d => txForm({ type: d.type, ref: d.ref }),

    ics: () => sheet('Pasang peringatan', '<p style="margin-top:12px">Simpan fail kalendar, kemudian buka dan pilih Tambah Semua dalam Kalendar iPhone. Peringatan utama berbunyi pada 30 hb setiap bulan, 9.00 pagi, tanpa tarikh tamat. Untuk Februari ia berbunyi pada hari terakhir bulan.</p><label class="ck"><input type="checkbox" name="bills" checked>Masukkan juga bil yang ada tarikh akhir</label>', 'Simpan fail kalendar', v => X.save('hadzrin-budget.ics', H.ics(S, H.today(), v.bills), 'text/calendar')),
    'csv-tx': () => { const g = ui; const q = (g.q || '').toLowerCase(); return X.save('transaksi.csv', H.csvTxns(S, H.txns(S).filter(t => (!g.fm || t.month === g.fm) && (!g.ft || t.type === g.ft) && (!q || [t.desc, t.notes, t.method, H.refName(S, t), H.TYPES[t.type], H.plain(t.amount)].join(' ').toLowerCase().includes(q))).sort(H.cmp)), 'text/csv'); },
    'csv-all': () => X.save('transaksi-semua.csv', H.csvTxns(S, H.txns(S).sort(H.cmp)), 'text/csv'), 'csv-m': () => X.save('laporan-' + m + '.csv', H.csvMonth(S, m), 'text/csv'),
    'csv-y': d => X.save('laporan-' + d.y + '.csv', H.csv([['Bulan', 'Pendapatan', 'Bajet', 'Belanja', 'Simpanan', 'Hutang', 'PayLater', 'Baki tunai'], ...H.annual(S, d.y).filter(r => r.has).map(r => [r.month, ...[r.income, r.plan, r.spent, r.saved, r.debt, r.paylater, r.cash].map(H.plain)])]), 'text/csv'),
    'pdf-m': async () => X.save('laporan-' + m + '.pdf', await X.monthPdf(S, m)), 'pdf-y': async d => X.save('laporan-' + d.y + '.pdf', await X.yearPdf(S, d.y)), print: () => window.print(),
    backup: () => X.save('hadzrin-budget-sandaran-' + H.today() + '.json', JSON.stringify({ app: 'hadzrin-budget', version: 1, exportedAt: iso(), data: S }, null, 1), 'application/json'),
    'app-name'() { sheet('Nama app', fld('Tajuk app', inp('name', H.title(S), 'maxlength="24" autocomplete="off" placeholder="Budget Saya"'), 'Kosongkan untuk guna nama asal.'), 'Simpan', async v => { const n = v.name.trim().replace(/\s+/g, ' '); await conf('profil', c => { if (n) c.appName = n; else delete c.appName; }); toast('Nama app disimpan.'); }); },
    /* Pengguna baharu: nama ditanya dahulu, sebelum apa-apa rekod dibuat. */
    who(done) {
      const nm = () => vals().name.trim().replace(/\s+/g, ' '), ti = () => nm() ? nm() + ' Budget' : 'Budget Saya';
      sheet('Siapa nama anda?', '<p class="mute" style="margin-top:12px">Nama ini akan dipaparkan di atas app. Boleh ditukar bila-bila masa dalam Tetapan.</p>' + fld('Nama', inp('name', '', 'maxlength="16" autocomplete="given-name" placeholder="Taip nama anda"')) + '<div class="demo who" aria-hidden="true">' + LOGO + '<b id="wh">Budget Saya</b></div>', 'Teruskan', async () => { if (!nm()) throw new Error('Masukkan nama dahulu.'); return done(ti()); });
      $('#f-name').oninput = () => { $('#wh').textContent = ti(); };
    },
    restore: () => sheet('Pulihkan daripada fail', fld('Fail sandaran (.json)', '<input type="file" name="file" accept=".json,application/json">') + '<p class="mute" style="margin-top:12px">Rekod semasa akan diganti sepenuhnya. Muat turun sandaran dahulu jika perlu.</p>', 'Semak fail', async v => {
      if (!v.file) throw new Error('Pilih fail dahulu.'); let o; try { o = JSON.parse(await v.file.text()); } catch (e) { throw new Error('Fail bukan JSON yang sah.'); } const bad = H.checkBackup(o); if (bad) throw new Error(bad);
      const c = k => Object.keys(o.data[k]).length; if (!await ask('Ganti semua rekod?', '<p>Fail ini mengandungi ' + c('months') + ' bulan bajet dan ' + c('txns') + ' transaksi. Rekod semasa (' + Object.keys(S.months).length + ' bulan, ' + Object.keys(S.txns).length + ' transaksi) akan diganti.</p>', 'Ganti rekod', S.config.templat)) return false;
      /* Tulis yang baharu dahulu, baru buang yang tiada dalam fail. */
      for (const k of window.HBStore.COLS) for (const [id, d] of Object.entries(o.data[k])) await put(k, id, d); for (const k of window.HBStore.COLS) for (const id of Object.keys(S[k])) if (!(id in o.data[k])) await del(k, id); toast('Rekod dipulihkan.');
    }),
    blank: () => A.who(async name => { await put('config', 'profil', { tutor: true, appName: name }); await put('config', 'paylater', { shopee: { bills: [] }, plans: [] }); await put('config', 'hutang', { name: '', start: 0, regular: 0, extra: 0 }); await put('config', 'dana', { funds: [] }); await put('config', 'sasaran', { goals: [] }); await put('config', 'templat', { items: [] }); go('utama'); A.tour({}); return false; })
  };
  async function change(it, n, all, inMonth, due) {
    const b = H.budget(S, m), nx = clone(b); Object.assign(nx.items.find(i => i.id === it.id), n);
    if (n.amount !== it.amount && !await ask('Sahkan perubahan bajet', '<p>' + esc(n.name) + ': ' + f(it.amount) + ' menjadi <b>' + f(n.amount) + '</b>' + (m < H.today().slice(0, 7) && inMonth ? ' bagi bulan lepas, ' + H.nameM(m) : '') + '.</p>' + effect(H.totals(b), H.totals(nx)), 'Sahkan')) throw new Error('Perubahan dibatalkan. Bajet tidak berubah.');
    const own = due === undefined ? n : { ...n, due };
    if (all || !inMonth) await conf('templat', c => {
      const x = c.items.find(i => i.id === it.id); if (all) Object.assign(x, n); if (inMonth) return;
      x.bills = { ...x.bills }; delete x.bills[m]; if (!all || due) x.bills[m] = all ? { amount: n.amount, due } : own; if (!Object.keys(x.bills).length) delete x.bills;
    });
    if (inMonth) {
      const ks = all ? Object.keys(S.months).filter(k => k >= m && S.months[k].items.some(i => i.id === it.id)) : [m];
      for (const k of ks) { const n2 = k === m ? own : n; await put('months', k, n.amount !== it.amount ? H.revise(S.months[k], r => Object.assign(r.items.find(i => i.id === it.id), n2), n.name + ' ' + f(it.amount) + ' menjadi ' + f(n.amount), iso()) : (() => { const r = clone(S.months[k]); Object.assign(r.items.find(i => i.id === it.id), n2); return r; })()); }
    }
    if (it.group === 'tabung' && n.name !== it.name) await conf('dana', c => { const x = c.funds.find(x => x.id === it.id); if (x) x.name = n.name; }); toast('Bajet dikemas kini.');
  }

  /* ---------- acara ---------- */
  document.addEventListener('click', async e => {
    const b = e.target.closest('[data-act]'); if (!b) return; const { act: a, ...d } = b.dataset;
    try { await A[a](d); } catch (x) { const er = $('#sheet[open] .err'); if (er) { er.textContent = x.message; er.scrollIntoView({ block: 'nearest' }); } else toast(x.message || 'Ada ralat. Cuba lagi.'); }
  });
  document.addEventListener('change', async e => {
    const c = e.target.dataset.check, u = e.target.dataset.ui;
    if (u && u !== 'q') { ui[u] = e.target.value; ui.shown = 60; render(); }
    if (!c) return;
    const on = e.target.checked, i = H.checklist(S, m).items.find(i => i.id === c);
    try {
      if (on && i.item && i.amount && i.paid < i.amount) { e.target.checked = false; return payFor(i.item.id, m, 0, { id: c, month: m, label: i.item.name }); }
      if (!on && i.paid) {
        e.target.checked = true; const L = H.txns(S).filter(t => t.month === m && t.ref === c && H.OUT.includes(t.type));
        if (!await ask('Tukar kepada belum dibayar?', '<p>Rekod bayaran ' + esc(i.label) + ' ' + f(H.sum(L, t => t.amount)) + ' akan dipadam dan baki dikira semula.</p>', 'Padam rekod', 1)) return;
        for (const t of L) { await dropTx(t); if (t.receipt) store.removeFile(t.receipt.id).catch(() => {}); } return toast(i.label + ' belum dibayar.');
      }
      await setCheck(m, c, on);
    } catch (x) { toast(x.message); render(); }
  });
  document.addEventListener('input', e => { if (e.target.dataset.ui === 'q') { ui.q = e.target.value; ui.shown = 60; render(); } });
  /* Dari Home Screen, bingkai app boleh terkeluar di bawah skrin. Ukur bahagian terlindung dan naikkan menu. */
  if (window.parent !== window && window.IntersectionObserver) {
    const solo = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
    new IntersectionObserver(E => {
      const e = E[E.length - 1]; if (!e.isIntersecting || /INPUT|TEXTAREA|SELECT/.test((document.activeElement || {}).tagName)) return;
      const hid = Math.max(0, Math.min(160, Math.round(e.boundingClientRect.bottom - e.intersectionRect.bottom)));
      document.documentElement.style.setProperty('--lift', (hid > 1 ? hid + (solo ? 20 : 0) : !solo ? 0 : innerHeight >= screen.height - 20 ? 60 : 34) + 'px');
    }, { threshold: Array.from({ length: 101 }, (_, i) => i / 100) }).observe($('#see'));
  }
  addEventListener('hashchange', () => go(location.hash.slice(1), true));
  let w = innerWidth; addEventListener('resize', () => { if (innerWidth !== w) { w = innerWidth; if (ready()) charts(S, H.today()); } });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !$('#sheet').open) render(); });

  /* ---------- mula ---------- */
  let asked = false; /* pengguna yang bermula sebelum nama ditanya: tanya sekali setiap kali dibuka */
  function start(d) {
    if (d && d.m) { m = d.m; Object.assign(ui, d.ui); } route = V[location.hash.slice(1)] ? location.hash.slice(1) : 'utama'; render();
    let back = d && d.form;
    store.start((c, o, fresh) => { S[c] = o; if (fresh) live.add(c); render(); if (!asked && ready()) { asked = true; if (H.needName(S) && !$('#sheet').open) A.who(async n => { await conf('profil', c => { c.appName = n; }); toast('Selamat datang!'); }); } if (back && ready()) { const b = back; back = null; txForm(b.v, b.check); } }, e => { fatal = 'Sambungan ke rekod terputus. Buka semula halaman ini. (' + (e.code || e.message) + ')'; render(); }, () => { slow = true; render(); })
      .catch(e => { fatal = e.message || 'Storan tidak tersedia.'; render(); });
  }
  const hot = window.claude && window.claude.hot;
  if (hot && hot.snapshot) hot.snapshot(() => { let fm = null; if (form && $('#sheet').open) { const x = vals(); delete x.file; fm = { v: { ...form.v, ...x }, check: form.check }; } return { m, ui, form: fm }; });
  hot && hot.ready ? hot.ready(start) : start(hot && hot.data);
  if (!window.claude) {
    const l = document.createElement('link'); l.rel = 'manifest'; l.href = 'manifest.webmanifest'; document.head.append(l);
    if ('serviceWorker' in navigator && location.protocol !== 'file:') {
      const sw = navigator.serviceWorker, had = !!sw.controller;
      /* Versi baharu: muat semula sendiri, tetapi tunggu jika borang sedang dibuka. */
      sw.addEventListener('controllerchange', () => { if (had) setInterval(() => { if (!document.querySelector('dialog[open]')) location.reload(); }, 700); });
      sw.register('sw.js', { updateViaCache: 'none' }).then(r => document.addEventListener('visibilitychange', () => { if (!document.hidden) r.update().catch(() => {}); })).catch(() => {});
    }
  }
})();
