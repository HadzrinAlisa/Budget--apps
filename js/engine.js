/* Hadzrin Budget: enjin kewangan. Fungsi tulen sahaja: tiada DOM, tiada storan.
   Semua amaun disimpan sebagai integer SEN supaya tiada ralat titik perpuluhan.
   S = { config:{profil,templat,paylater,hutang,dana,sasaran}, months:{}, checks:{}, txns:{} } */
(function (root) {
  'use strict';
  const TZ = 'Asia/Kuala_Lumpur';
  const BULAN = ['Januari', 'Februari', 'Mac', 'April', 'Mei', 'Jun', 'Julai', 'Ogos', 'September', 'Oktober', 'November', 'Disember'];
  const BLN = ['Jan', 'Feb', 'Mac', 'Apr', 'Mei', 'Jun', 'Jul', 'Ogo', 'Sep', 'Okt', 'Nov', 'Dis'];
  const GROUPS = [
    { id: 'tetap', name: 'Komitmen tetap' },
    { id: 'harian', name: 'Perbelanjaan harian' },
    { id: 'shopee', name: 'Bil PayLater' },
    { id: 'ansuran', name: 'Ansuran PayLater' },
    { id: 'tabung', name: 'Tabung & simpanan' }
  ];
  const TYPES = {
    masuk: 'Pendapatan', belanja: 'Perbelanjaan', bil: 'Bayaran bil', paylater: 'Bayaran PayLater',
    hutang: 'Bayaran hutang', simpan: 'Simpanan masuk', keluar: 'Pengeluaran tabung',
    pindah: 'Pindahan dalaman', laras: 'Pelarasan hutang'
  };
  const OUT = ['belanja', 'bil', 'paylater', 'hutang'];

  /* Tajuk app: nama pilihan pengguna. Hanya konfigurasi asal (ada profil.income) kekal dengan nama asal. */
  const title = S => { const p = (S.config || {}).profil || {}; return p.appName || (p.income ? 'Hadzrin Budget' : 'Budget Saya'); };
  const needName = S => { const c = S.config || {}, p = c.profil || {}; return !!c.templat && !p.appName && !p.income; };

  /* ---------- wang & tarikh ---------- */
  const sum = (a, f) => a.reduce((t, x) => t + (f ? f(x) : x), 0);
  function fmt(sen) {
    if (sen == null) return 'Belum diketahui';
    const n = Math.abs(sen), s = Math.floor(n / 100).toString().replace(/\B(?=(\d{3})+$)/g, ',');
    return (sen < 0 ? '\u2212' : '') + 'RM' + s + '.' + String(n % 100).padStart(2, '0');
  }
  const plain = sen => sen == null ? '' : (sen < 0 ? '-' : '') + Math.floor(Math.abs(sen) / 100) + '.' + String(Math.abs(sen) % 100).padStart(2, '0');
  function parseRM(v) {
    const s = String(v == null ? '' : v).replace(/rm/i, '').replace(/[\s,]/g, '');
    if (!/^\d{1,9}(\.\d{0,2})?$/.test(s)) return null;
    const [a, b = ''] = s.split('.');
    return parseInt(a, 10) * 100 + parseInt((b + '00').slice(0, 2), 10);
  }
  const today = d => new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d || new Date());
  const isMonth = m => /^\d{4}-(0[1-9]|1[0-2])$/.test(m);
  const dim = m => { const [y, k] = m.split('-').map(Number); return new Date(Date.UTC(y, k, 0)).getUTCDate(); };
  const isDate = d => /^\d{4}-\d{2}-\d{2}$/.test(d) && isMonth(d.slice(0, 7)) && +d.slice(8) >= 1 && +d.slice(8) <= dim(d.slice(0, 7));
  function addM(m, k) { const [y, n] = m.split('-').map(Number), t = y * 12 + n - 1 + k; return Math.floor(t / 12) + '-' + String(t % 12 + 1).padStart(2, '0'); }
  const diffM = (a, b) => { const f = m => { const [y, n] = m.split('-').map(Number); return y * 12 + n; }; return f(b) - f(a); };
  const nameM = m => BULAN[+m.slice(5) - 1] + ' ' + m.slice(0, 4);
  const shortM = m => BLN[+m.slice(5) - 1] + ' ' + m.slice(0, 4);
  const nameD = d => d ? +d.slice(8) + ' ' + shortM(d.slice(0, 7)) : 'Belum ditetapkan';
  const days = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 864e5);
  const onDay = (m, day) => m + '-' + String(Math.min(day, dim(m))).padStart(2, '0');
  const dueOf = (it, m) => it.due || (it.dueDay ? onDay(m, it.dueDay) : null);
  /* Hari kewangan: 30 hb, atau hari terakhir jika bulan itu tiada 30 hb. */
  const moneyDay = m => onDay(m, 30);

  /* ---------- asas ---------- */
  const txns = S => Object.values(S.txns || {});
  const cash = t => !t.source || t.source === 'tunai';
  /* Gaji berubah setiap bulan: tiada gaji tetap dan tiada nilai dibawa dari bulan lain.
     Pendapatan bajet = semua transaksi 'masuk' bulan itu; `set` hanya bila gaji sudah direkod. */
  function salary(S, m) {
    const L = txns(S).filter(t => t.type === 'masuk' && t.month === m), g = L.filter(t => t.cat === 'Gaji').sort(cmp);
    return { list: g, set: g.length > 0, amount: sum(g, t => t.amount), total: sum(L, t => t.amount) };
  }
  const itemPaid = (S, m, id) => sum(txns(S).filter(t => t.month === m && t.ref === id && cash(t) && (OUT.includes(t.type) || t.type === 'simpan')), t => t.amount);

  /* ---------- PayLater ---------- */
  /* Nama PayLater berbil diisi oleh pengguna. Rekod lama (sebelum nama boleh diisi) semuanya bil Shopee. */
  const billName = S => { const s = (S.config.paylater || {}).shopee || {}; return s.name || ((s.bills || []).length ? 'Shopee SPayLater' : ''); };
  /* Semua PayLater berbil. Yang pertama disimpan dalam paylater.shopee (rekod lama), yang lain dalam paylater.akaun. */
  function billAccs(S) {
    const c = S.config.paylater || {}, n = billName(S);
    return [...(n ? [{ ...c.shopee, id: 'shopee', name: n }] : []), ...(c.akaun || [])].map(a => {
      const bills = [...(a.bills || [])].sort((x, y) => x.month < y.month ? -1 : 1).map(b => {
        const pays = txns(S).filter(t => t.type === 'paylater' && t.ref === a.id && t.month === b.month), paid = sum(pays, t => t.amount);
        return { ...b, pays, paid, left: b.amount == null ? null : Math.max(0, b.amount - paid), done: b.amount != null && paid >= b.amount };
      });
      return { ...a, bills, left: sum(bills, b => b.left || 0), open: bills.filter(b => !b.done).length };
    });
  }
  const billAcc = (S, id) => billAccs(S).find(a => a.id === id);
  const payLaterLeft = S => sum(billAccs(S), a => a.left) + sum(plans(S), p => p.left);
  const groupName = (S, g) => { const v = g.id === 'shopee' ? billAccs(S).map(a => a.name) : g.id === 'ansuran' ? [...new Set(((S.config.paylater || {}).plans || []).map(p => p.provider))] : []; return v.length === 1 ? v[0] : g.name; };
  function plan(S, p) {
    const list = Array.from({ length: p.count }, (_, i) => {
      const month = addM(p.start, i), pays = txns(S).filter(t => t.type === 'paylater' && t.ref === 'p-' + p.id && t.n === i + 1);
      const paid = sum(pays, t => t.amount);
      return { n: i + 1, month, due: p.dueDay ? onDay(month, p.dueDay) : null, amount: p.amount, paid, pays, left: Math.max(0, p.amount - paid), done: paid >= p.amount };
    });
    const total = p.amount * p.count, left = sum(list, x => x.left), done = list.filter(x => x.done).length;
    return { ...p, list, total, left, paid: total - left, done, end: addM(p.start, p.count - 1), complete: done === p.count };
  }
  const plans = S => ((S.config.paylater || {}).plans || []).map(p => plan(S, p));

  /* ---------- bajet ---------- */
  function draft(S, m) {
    const items = ((S.config.templat || {}).items || []).filter(i => i.recurring !== false && (!i.from || i.from <= m) && (!i.until || m <= i.until)).map(i => { const { bills, ...x } = i; return { ...x, ...((bills || {})[m] || {}) }; }); /* bills[m]: amaun/tarikh sebenar untuk satu bulan */
    for (const a of billAccs(S)) { const b = a.bills.find(x => x.month === m); if (b) items.push({ id: a.id, group: 'shopee', name: a.name, amount: b.amount, due: b.due }); }
    for (const p of plans(S)) {
      const k = diffM(p.start, m), base = { id: 'p-' + p.id, group: 'ansuran', name: p.name };
      if (k < 0 || p.complete) continue;
      if (k < p.count) { if (!p.list[k].done) items.push({ ...base, amount: p.amount, due: p.list[k].due, n: k + 1 }); }
      else items.push({ ...base, name: p.name + ' (tunggakan)', amount: p.left, due: null, arrears: true });
    }
    const g = salary(S, m); return { month: m, income: g.set ? g.total : null, items, draft: true };
  }
  const budget = (S, m) => { const r = (S.months || {})[m]; if (!r) return draft(S, m); const g = salary(S, m); return g.set ? { ...r, income: g.total } : r; };
  function totals(rec) {
    const by = {}; GROUPS.forEach(g => by[g.id] = 0);
    rec.items.forEach(i => by[i.group] += i.amount || 0);
    const total = sum(Object.values(by));
    return { by, total, income: rec.income, diff: rec.income == null ? null : rec.income - total, unknown: rec.items.filter(i => i.amount == null).length };
  }
  const itemStatus = (S, m, it) => {
    const paid = itemPaid(S, m, it.id), a = it.amount || 0;
    return { paid, left: a - paid, pct: a ? Math.round(paid / a * 100) : 0, state: a > 0 && paid >= a ? 'dibayar' : paid > 0 ? 'separa' : 'belum' };
  };
  /* Bajet yang disemak semula: rekod lama kekal dalam `revisions`. */
  function revise(rec, change, note, at) {
    const before = totals(rec), next = JSON.parse(JSON.stringify(rec));
    change(next);
    const after = totals(next);
    next.revisions = [...(rec.revisions || []), { at, note, from: before.total, to: after.total, incomeFrom: rec.income, incomeTo: next.income }];
    return next;
  }

  /* ---------- tabung ---------- */
  function fund(S, id) {
    const f = ((S.config.dana || {}).funds || []).find(x => x.id === id) || { id, name: id };
    const moves = [];
    for (const t of txns(S)) {
      if (t.type === 'simpan' && t.ref === id) moves.push({ t, d: t.amount });
      else if (t.type === 'keluar' && t.ref === id) moves.push({ t, d: -t.amount });
      else if (t.type === 'pindah' && t.ref === id) moves.push({ t, d: -t.amount });
      else if (t.type === 'pindah' && t.to === id) moves.push({ t, d: t.amount });
      else if (OUT.includes(t.type) && t.source === id) moves.push({ t, d: -t.amount });
    }
    moves.sort((a, b) => cmp(b.t, a.t));
    const balance = (f.opening || 0) + sum(moves, x => x.d);
    return {
      ...f, moves, balance, inn: sum(moves.filter(x => x.d > 0), x => x.d), out: -sum(moves.filter(x => x.d < 0), x => x.d),
      pct: f.target ? Math.max(0, Math.min(100, Math.round(balance / f.target * 100))) : null
    };
  }
  const funds = S => ((S.config.dana || {}).funds || []).map(f => fund(S, f.id));

  /* ---------- hutang ---------- */
  const cmp = (a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : (a.at || '') < (b.at || '') ? -1 : 1;
  const principal = t => t.principal == null ? t.amount : t.principal;
  /* Hutang pertama ('utama') disimpan terus dalam config.hutang (rekod lama), yang lain dalam hutang.lain. Transaksi tanpa `debt` milik hutang utama. */
  const debtOf = i => i.debt === true ? 'utama' : i.debt || null;
  function debt(S, id = 'utama') {
    const { lain, ...first } = S.config.hutang || {}, h = { name: '', start: 0, regular: 0, extra: 0, ...(id === 'utama' ? first : (lain || []).find(x => x.id === id)), id };
    const ev = txns(S).filter(t => (t.type === 'hutang' || t.type === 'laras') && (t.debt || 'utama') === id).sort(cmp);
    let bal = h.start, repaid = 0, total = 0; const hist = [], byMonth = {};
    for (const t of ev) {
      const before = bal;
      if (t.type === 'laras') bal = t.balance;
      else { bal = Math.max(0, bal - principal(t)); repaid += principal(t); total += t.amount; }
      hist.push({ t, before, after: bal });
      const k = t.date.slice(0, 7);
      byMonth[k] = byMonth[k] || { repaid: 0 };
      byMonth[k].bal = bal; if (t.type === 'hutang') byMonth[k].repaid += principal(t);
    }
    return { ...h, balance: bal, repaid, total, fees: total - repaid, hist: hist.reverse(), byMonth, pct: h.start ? Math.max(0, Math.min(100, Math.round((h.start - bal) / h.start * 1000) / 10)) : 0 };
  }
  const debts = S => ['utama', ...((S.config.hutang || {}).lain || []).map(x => x.id)].map(id => debt(S, id)).filter(d => d.start || d.hist.length);
  function debtSum(S) { const L = debts(S), start = sum(L, d => d.start), balance = sum(L, d => d.balance); return { list: L, start, balance, repaid: sum(L, d => d.repaid), pct: start ? Math.max(0, Math.min(100, Math.round((start - balance) / start * 1000) / 10)) : 0 }; }
  /* Anggaran: tiada faedah/caj, bayaran sama setiap bulan bermula bulan `from`. */
  function project(balance, pay, from) {
    if (balance <= 0) return { months: 0, end: null };
    if (!(pay > 0)) return { months: null, end: null };
    const months = Math.ceil(balance / pay);
    return { months, end: addM(from, months - 1) };
  }
  const projectFrom = (S, now, id = 'utama') => { const m = now.slice(0, 7); return txns(S).some(t => t.type === 'hutang' && !t.extra && (t.debt || 'utama') === id && t.month === m) ? addM(m, 1) : m; };

  /* ---------- ringkasan ---------- */
  function summary(S, m) {
    const rec = budget(S, m), T = totals(rec), L = txns(S).filter(t => t.month === m);
    const of = (...k) => L.filter(t => k.includes(t.type));
    const income = sum(of('masuk'), t => t.amount), out = L.filter(t => OUT.includes(t.type));
    const outCash = sum(out.filter(cash), t => t.amount), outFund = sum(out.filter(t => !cash(t)), t => t.amount);
    const saved = sum(of('simpan'), t => t.amount), drawn = sum(of('keluar'), t => t.amount);
    const groups = GROUPS.map(g => {
      const items = rec.items.filter(i => i.group === g.id), used = sum(items, i => itemPaid(S, m, i.id));
      return { ...g, name: groupName(S, g), items, plan: T.by[g.id], used, pct: T.by[g.id] ? Math.round(used / T.by[g.id] * 100) : 0 };
    });
    const inPlan = sum(groups, g => g.used);
    return {
      month: m, rec, ...T, groups, salary: salary(S, m), incomeActual: income, spent: outCash + outFund, outCash, outFund, saved, drawn,
      debtPaid: sum(of('hutang'), principal), used: outCash + saved, unplanned: outCash + saved - inPlan,
      left: T.total - outCash - saved, cash: income + drawn - outCash - saved
    };
  }
  /* Aliran tunai sebulan. Masuk tolak bil, belanja dan simpanan sentiasa sama dengan baki tunai. */
  function flow(S, m) {
    const s = summary(S, m), out = txns(S).filter(t => t.month === m && OUT.includes(t.type) && cash(t)), daily = sum(out.filter(t => t.type === 'belanja'), t => t.amount);
    return { in: s.incomeActual + s.drawn, drawn: s.drawn, bills: s.outCash - daily, daily, saved: s.saved, left: s.cash };
  }
  function annual(S, y) {
    return Array.from({ length: 12 }, (_, i) => {
      const m = y + '-' + String(i + 1).padStart(2, '0'), has = !!(S.months || {})[m] || txns(S).some(t => t.month === m), s = summary(S, m);
      const of = k => sum(txns(S).filter(t => t.month === m && t.type === k), t => t.amount);
      return { month: m, has, approved: !!(S.months || {})[m], income: s.incomeActual, plan: (S.months || {})[m] ? s.total : 0, spent: s.spent, saved: s.saved, drawn: s.drawn, debt: s.debtPaid, paylater: of('paylater'), cash: s.cash };
    });
  }
  const years = (S, now) => [...new Set([now.slice(0, 4), ...Object.keys(S.months || {}).map(m => m.slice(0, 4)), ...txns(S).map(t => t.month.slice(0, 4))])].sort();

  /* ---------- senarai semak ---------- */
  /* Senarai bil bulan itu sahaja. Dibayar = bayaran penuh direkod, atau ditanda sendiri tanpa rekod. */
  function checklist(S, m) {
    const state = ((S.checks || {})[m] || {}).items || {};
    const items = budget(S, m).items.filter(i => ['tetap', 'shopee', 'ansuran'].includes(i.group) && i.amount !== 0).map(i => {
      const paid = itemPaid(S, m, i.id), rec = i.amount != null && paid >= i.amount, tick = !!(state[i.id] || {}).done;
      const last = txns(S).filter(t => t.month === m && t.ref === i.id && OUT.includes(t.type)).sort(cmp).pop();
      return { id: i.id, label: i.name, amount: i.amount, item: i, paid, rec, tick, done: rec || tick, on: last ? last.date : null, due: dueOf(i, m) };
    });
    const total = items.length, done = items.filter(i => i.done).length, sum$ = sum(items, i => i.amount || 0), paid$ = sum(items, i => i.done ? Math.max(i.paid, i.amount || 0) : i.paid);
    return { items, total, done, pct: total ? Math.round(done / total * 100) : 0, sum: sum$, paid: paid$, left: sum(items, i => i.done ? 0 : Math.max(0, (i.amount || 0) - i.paid)) };
  }

  /* ---------- bayaran akan datang & amaran ---------- */
  function upcoming(S, now) {
    const out = [], cur = now.slice(0, 7), put = (name, amount, due, extra) => out.push({ name, amount, due, days: days(now, due), ...extra });
    for (const a of billAccs(S)) for (const b of a.bills) if (!b.done && b.amount !== 0 && b.due) put(a.name + ', bil ' + shortM(b.month), b.left, b.due, { ref: a.id, month: b.month });
    for (const p of plans(S)) for (const x of p.list) if (!x.done && x.due) put(p.name + ' ' + x.n + '/' + p.count, x.left, x.due, { ref: 'p-' + p.id, month: x.month, n: x.n });
    const ms = new Set([...Object.keys(S.months || {}), cur, addM(cur, 1)]);
    for (const m of ms) for (const i of budget(S, m).items) {
      if (i.group !== 'tetap' || !i.amount) continue;
      const due = dueOf(i, m), st = itemStatus(S, m, i);
      if (due && st.state !== 'dibayar' && ((S.months || {})[m] || due >= now)) put(i.name, st.left, due, { ref: i.id, month: m });
    }
    return out.sort((a, b) => a.due < b.due ? -1 : a.due > b.due ? 1 : 0);
  }
  function alerts(S, m, now) {
    const A = [], add = (level, title, why, go) => A.push({ level, title, why, go }), s = summary(S, m), n = nameM(m);
    if (s.rec.draft) add('info', 'Bajet ' + n + ' belum diluluskan', 'Angka bulan ini masih cadangan. Semak dan luluskan supaya ia disimpan sebagai rekod.', 'bajet');
    if (!s.salary.set) add('warn', 'Gaji ' + n + ' belum dimasukkan', 'Gaji berubah setiap bulan, jadi masukkan jumlahnya dahulu supaya bajet boleh dikira.', 'utama');
    else if (s.diff < 0) add('bad', 'Bajet melebihi pendapatan sebanyak ' + fmt(-s.diff), 'Jumlah bajet ' + fmt(s.total) + ' lawan pendapatan ' + fmt(s.income) + '.', 'bajet');
    else if (s.diff > 0) add('ok', 'Ada lebihan ' + fmt(s.diff) + ' belum diagihkan', 'Pendapatan ' + fmt(s.income) + ' tolak bajet ' + fmt(s.total) + '.', 'bajet');
    else if (s.total) add('ok', 'Bajet seimbang', 'Setiap ringgit daripada ' + fmt(s.income) + ' sudah ada tugas.', 'bajet');
    if (s.unknown) add('warn', s.unknown + ' amaun belum diketahui', 'Isi amaun sebenar supaya jumlah bajet tepat.', 'paylater');
    for (const i of s.groups.find(g => g.id === 'harian').items) {
      const st = itemStatus(S, m, i);
      if (st.paid > i.amount) add('bad', i.name + ' melebihi bajet ' + fmt(st.paid - i.amount), 'Sudah belanja ' + fmt(st.paid) + ' daripada ' + fmt(i.amount) + '.', 'transaksi');
      else if (st.pct >= 80) add('warn', i.name + ' sudah ' + st.pct + '% digunakan', 'Tinggal ' + fmt(st.left) + ' untuk ' + n + '.', 'transaksi');
    }
    if (s.incomeActual > 0 && s.outCash + s.saved > s.incomeActual + s.drawn) add('bad', 'Wang keluar melebihi wang masuk', 'Kurang ' + fmt(-s.cash) + ' dalam rekod ' + n + '.', 'transaksi');
    const U = upcoming(S, now), late = U.filter(u => u.days < 0), soon = U.filter(u => u.days >= 0 && u.days <= 7);
    if (late.length) add('bad', late.length + ' bayaran lepas tarikh dan belum disahkan', late.map(u => u.name + ' (' + nameD(u.due) + ')').join(', ') + '. Jika sudah dibayar, rekodkan bayaran.', 'utama');
    if (soon.length) add('warn', soon.length + ' bayaran dalam 7 hari', soon.map(u => u.name + ' ' + fmt(u.amount) + ' (' + nameD(u.due) + ')').join(', ') + '.', 'utama');
    const nb = billAccs(S).filter(a => !a.bills.some(b => b.month === m)).map(a => a.name); if (nb.length) add('info', 'Tiada bil ' + nb.join(', ') + ' direkod untuk ' + n, 'Semak aplikasinya. Jika ada bil, tambah amaun sebenar di PayLater.', 'paylater');
    const c = checklist(S, now.slice(0, 7));
    if (now >= moneyDay(now.slice(0, 7)) && c.done < c.total) add('info', 'Hari kewangan: masa urus duit', c.done + ' daripada ' + c.total + ' bil ' + nameM(now.slice(0, 7)) + ' sudah dibayar. Tinggal ' + fmt(c.left) + '.', 'semak');
    const o = { bad: 0, warn: 1, info: 2, ok: 3 };
    return A.sort((a, b) => o[a.level] - o[b.level]);
  }

  /* ---------- pengesahan ---------- */
  function validate(S, t) {
    const E = [];
    if (!TYPES[t.type]) E.push('Pilih jenis transaksi.');
    if (!isDate(t.date || '')) E.push('Tarikh tidak sah.');
    if (!isMonth(t.month || '')) E.push('Bulan bajet tidak sah.');
    if (t.type === 'laras') { if (!Number.isInteger(t.balance) || t.balance < 0) E.push('Masukkan baki hutang yang sah.'); return E; }
    if (!Number.isInteger(t.amount) || t.amount <= 0) E.push('Amaun mesti lebih daripada RM0.00.');
    if (['bil', 'paylater', 'simpan', 'keluar', 'pindah', 'belanja'].includes(t.type) && !t.ref) E.push('Pilih kategori.');
    if (t.type === 'pindah' && (!t.to || t.to === t.ref)) E.push('Pilih dua tabung yang berbeza.');
    if (t.type === 'hutang') {
      if (!Number.isInteger(principal(t)) || principal(t) < 0 || principal(t) > t.amount) E.push('Bahagian prinsipal mesti antara RM0.00 dan jumlah bayaran.');
      else { const rest = { ...S, txns: { ...S.txns } }; delete rest.txns[t.id]; const b = debt(rest, t.debt).balance; if (principal(t) > b) E.push('Prinsipal melebihi baki hutang ' + fmt(b) + '.'); }
    }
    const from = t.type === 'keluar' || t.type === 'pindah' ? t.ref : OUT.includes(t.type) && !cash(t) ? t.source : null;
    if (from && t.amount > 0) {
      const rest = { ...S, txns: { ...S.txns } }; delete rest.txns[t.id];
      const f = fund(rest, from); if (t.amount > f.balance) E.push('Baki ' + f.name + ' hanya ' + fmt(f.balance) + '.');
    }
    return E;
  }
  const dupes = (S, t) => txns(S).filter(x => x.id !== t.id && x.type === t.type && x.date === t.date && x.amount === t.amount && (x.ref || '') === (t.ref || '') && (x.n || 0) === (t.n || 0) && (x.debt || '') === (t.debt || ''));
  function checkBackup(o) {
    if (!o || typeof o !== 'object' || o.app !== 'hadzrin-budget') return 'Fail ini bukan sandaran app ini.';
    if (o.version !== 1) return 'Versi sandaran tidak disokong.';
    const d = o.data; if (!d || !['config', 'months', 'checks', 'txns'].every(k => d[k] && typeof d[k] === 'object' && !Array.isArray(d[k]))) return 'Struktur sandaran tidak lengkap.';
    if (!d.config.templat || !Array.isArray(d.config.templat.items) ) return 'Konfigurasi bajet tiada dalam sandaran.';
    if (d.config.templat.items.some(i => !i.id || !GROUPS.some(g => g.id === i.group) || !(i.amount == null || Number.isInteger(i.amount)))) return 'Ada item bajet yang rosak.';
    for (const k of Object.keys(d.months)) if (!isMonth(k) || !Array.isArray(d.months[k].items) || !Number.isInteger(d.months[k].income)) return 'Rekod bulan ' + k + ' rosak.';
    for (const [k, t] of Object.entries(d.txns)) if (t.id !== k || !TYPES[t.type] || !isDate(t.date || '') || !isMonth(t.month || '') || !Number.isInteger(t.type === 'laras' ? t.balance : t.amount)) return 'Transaksi ' + k + ' rosak.';
    return null;
  }

  /* ---------- label, CSV, kalendar ---------- */
  function refName(S, t) {
    if (t.type === 'masuk') return t.cat || 'Lain-lain';
    const of = ['laras', 'hutang'].includes(t.type) && debts(S).length > 1 ? ', ' + debt(S, t.debt).name : '';
    if (t.type === 'laras') return 'Baki hutang' + of;
    if (t.type === 'hutang') return (t.extra ? 'Bayaran tambahan' : 'Bayaran bulanan') + of;
    if (t.type === 'pindah') return fund(S, t.ref).name + ' ke ' + fund(S, t.to).name;
    const ac = t.type === 'paylater' && billAcc(S, t.ref); if (ac) return ac.name + ', bil ' + shortM(t.month);
    const p = plans(S).find(p => 'p-' + p.id === t.ref); if (p) return p.name + ' ' + t.n + '/' + p.count;
    if (t.ref === 'lain') return 'Lain-lain (luar bajet)';
    const find = L => (L || []).find(i => i.id === t.ref);
    const hit = find(((S.months || {})[t.month] || {}).items) || find((S.config.templat || {}).items) || find((S.config.dana || {}).funds);
    return hit ? hit.name : t.label || t.ref || '';
  }
  const cell = v => { let s = String(v == null ? '' : v); if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = "'" + s; return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const csv = rows => '\ufeff' + rows.map(r => r.map(cell).join(',')).join('\r\n');
  function csvTxns(S, list) {
    return csv([['Tarikh', 'Bulan bajet', 'Jenis', 'Kategori', 'Keterangan', 'Amaun (RM)', 'Prinsipal (RM)', 'Sumber', 'Kaedah', 'Nota'],
      ...list.map(t => [t.date, t.month, TYPES[t.type], refName(S, t), t.desc, plain(t.type === 'laras' ? t.balance : t.amount), t.type === 'hutang' ? plain(principal(t)) : '', OUT.includes(t.type) ? (cash(t) ? 'Tunai/akaun' : fund(S, t.source).name) : '', t.method, t.notes])]);
  }
  function csvMonth(S, m) {
    const s = summary(S, m);
    return csv([[title(S), nameM(m), s.rec.draft ? 'Cadangan, belum diluluskan' : 'Diluluskan'], [], ['Kumpulan', 'Perkara', 'Bajet (RM)', 'Sebenar (RM)', 'Baki (RM)'],
      ...s.groups.flatMap(g => g.items.map(i => { const st = itemStatus(S, m, i); return [g.name, i.name, plain(i.amount), plain(st.paid), plain(st.left)]; })),
      [], ['Gaji', '', '', plain(s.salary.amount)], ['Jumlah bajet', '', plain(s.total)], ['Pendapatan sebenar', '', '', plain(s.incomeActual)], ['Perbelanjaan sebenar', '', '', plain(s.spent)],
      ['Simpanan masuk', '', '', plain(s.saved)], ['Pengeluaran tabung', '', '', plain(s.drawn)], ['Prinsipal hutang dibayar', '', '', plain(s.debtPaid)], ['Baki tunai', '', '', plain(s.cash)]]);
  }
  /* 30 hb setiap bulan, 9 pagi. Februari tiada 30 hb, jadi ia peristiwa tahunan pada hari terakhir Februari. */
  function ics(S, now, withBills) {
    const e = s => String(s).replace(/\\/g, '\\\\').replace(/([,;])/g, '\\$1').replace(/\n/g, '\\n'), dt = d => d.replace(/-/g, '') + 'T090000';
    const fold = l => { const o = []; let c = '', b = 0; for (const ch of l) { const n = new TextEncoder().encode(ch).length; if (b + n > 73) { o.push(c); c = ' '; b = 1; } c += ch; b += n; } o.push(c); return o.join('\r\n'); };
    const stamp = now.replace(/-/g, '') + 'T000000Z', L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Budget Saya//MS', 'CALSCALE:GREGORIAN', 'BEGIN:VTIMEZONE', 'TZID:' + TZ, 'BEGIN:STANDARD', 'DTSTART:19820101T000000', 'TZOFFSETFROM:+0800', 'TZOFFSETTO:+0800', 'TZNAME:MYT', 'END:STANDARD', 'END:VTIMEZONE'];
    const ev = (uid, d, title, body, rule, trig) => L.push('BEGIN:VEVENT', 'UID:' + uid + '@hadzrin-budget', 'DTSTAMP:' + stamp, 'DTSTART;TZID=' + TZ + ':' + dt(d), 'DURATION:PT30M', ...(rule ? ['RRULE:' + rule] : []), 'SUMMARY:' + e(title), 'DESCRIPTION:' + e(body), 'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + e(title), 'TRIGGER:' + trig, 'END:VALARM', 'END:VEVENT');
    let a = now.slice(0, 7); while (dim(a) < 30 || moneyDay(a) < now) a = addM(a, 1);
    let f = now.slice(0, 4) + '-02'; if (moneyDay(f) < now) f = addM(f, 12);
    const T = 'Hari Kewangan: Masa Urus Duit!', B = 'Buka ' + title(S) + ', masukkan jumlah gaji bulan ini, kemudian bayar dan tanda bil.';
    ev('hari-kewangan', moneyDay(a), T, B, 'FREQ=MONTHLY;BYMONTHDAY=30', 'PT0M');
    ev('hari-kewangan-feb', moneyDay(f), T, B, 'FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=-1', 'PT0M');
    if (withBills) {
      const cur = now.slice(0, 7), seen = {};
      upcoming(S, now).filter(u => u.days >= 0).forEach(u => { seen[u.ref + u.month] = 1; ev(u.ref + '-' + u.month, u.due, 'Bayar ' + u.name + ' ' + fmt(u.amount), 'Amaun mengikut rekod pada ' + nameD(now) + '. Semak amaun sebenar sebelum bayar.', null, '-P1D'); });
      for (let k = 0; k < 12; k++) for (const i of budget(S, addM(cur, k)).items) {
        const m = addM(cur, k), d = dueOf(i, m);
        if (i.group === 'tetap' && d && d >= now && !seen[i.id + m] && itemStatus(S, m, i).state !== 'dibayar') ev(i.id + '-' + m, d, 'Bayar ' + i.name + ' ' + fmt(i.amount), 'Peringatan bil ' + title(S) + '.', null, '-P1D');
      }
    }
    L.push('END:VCALENDAR');
    return L.map(fold).join('\r\n') + '\r\n';
  }

  const HB = { title, needName, flow, billName, groupName, TZ, GROUPS, TYPES, OUT, sum, fmt, plain, parseRM, today, isMonth, isDate, dim, addM, diffM, nameM, shortM, nameD, days, dueOf, moneyDay, txns, cash, cmp, salary, itemPaid, itemStatus, billAccs, billAcc, payLaterLeft, debtOf, debts, debtSum, plan, plans, draft, budget, totals, revise, fund, funds, debt, principal, project, projectFrom, summary, annual, years, checklist, upcoming, alerts, validate, dupes, checkBackup, refName, csvTxns, csvMonth, csv, ics };
  root.HB = HB;
  if (typeof module !== 'undefined' && module.exports) module.exports = HB;
})(typeof window !== 'undefined' ? window : globalThis);
