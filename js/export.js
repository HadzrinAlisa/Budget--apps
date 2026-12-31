/* Eksport: fail (muat turun) dan laporan PDF. */
(function () {
  'use strict';
  const H = window.HB;
  let dl; const ready = window.claude && window.claude.use ? window.claude.use('downloads').then(d => { dl = d; }) : Promise.resolve();
  let name = '';
  async function save(filename, data, type) {
    if (window.claude && window.claude.use) {
      if (!dl) await ready;
      if (!dl) throw new Error('Muat turun tidak tersedia dalam paparan ini.');
      try { await dl.save({ filename, data }); return true; } catch (e) {
        if (e.code === 'declined') return false;
        throw new Error(e.code === 'host_unavailable' ? 'Aplikasi Claude ini tidak boleh simpan fail. Buka halaman ini dalam Safari.' : 'Fail tidak dapat disimpan: ' + e.message);
      }
    }
    /* App Home Screen iPhone: menu Kongsi boleh simpan ke Files atau iCloud Drive. */
    if (navigator.standalone && navigator.canShare) {
      const file = new File([data], filename, { type: type || data.type || 'application/pdf' });
      if (navigator.canShare({ files: [file] })) try { await navigator.share({ files: [file] }); return true; } catch (e) { if (e.name === 'AbortError') return false; }
    }
    const a = document.createElement('a'); a.href = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type })); a.download = filename; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000); return true;
  }
  let lib; const load = () => lib || (lib = new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'js/vendor/jspdf.umd.min.js'; s.onload = ok; s.onerror = () => { lib = null; no(new Error('Modul PDF gagal dimuatkan.')); }; document.head.append(s); }));
  const t = s => String(s).replace(/\u2212/g, '-').replace(/[^\x20-\x7e\u00a0-\u00ff]/g, '');
  async function doc(title, sub) {
    await load();
    const d = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4' }), W = 210, M = 16; let y = 18;
    const need = h => { if (y + h > 280) { d.addPage(); y = 18; } };
    const P = {
      head(s) { need(20); y += 5; d.setFont('helvetica', 'bold').setFontSize(12).setTextColor(18, 93, 92).text(t(s), M, y); y += 3; d.setDrawColor(200).line(M, y, W - M, y); y += 5; },
      row(cells, xs, bold) { need(7); d.setFont('helvetica', bold ? 'bold' : 'normal').setFontSize(9.5).setTextColor(25); cells.forEach((c, i) => d.text(t(c), xs[i], y, { align: i ? 'right' : 'left' })); y += 6; },
      note(s) { d.setFont('helvetica', 'normal').setFontSize(8.5).setTextColor(100); const L = d.splitTextToSize(t(s), W - 2 * M); need(L.length * 4 + 2); d.text(L, M, y); y += L.length * 4 + 2; },
      bar(label, pct, val) { need(8); d.setFont('helvetica', 'normal').setFontSize(9).setTextColor(25).text(t(label), M, y); d.setFillColor(236, 239, 237).rect(75, y - 3, 75, 3.6, 'F'); const w = 75 * Math.max(0, Math.min(1, pct / 100)); if (w) d.setFillColor(18, 93, 92).rect(75, y - 3, w, 3.6, 'F'); d.text(t(val), W - M, y, { align: 'right' }); y += 7; },
      out() { const n = d.getNumberOfPages(); for (let i = 1; i <= n; i++) { d.setPage(i).setFont('helvetica', 'normal').setFontSize(8).setTextColor(130).text(t(name) + '. Plan Smart. Spend Wisely. Build Freedom.', M, 290).text(i + '/' + n, W - M, 290, { align: 'right' }); } return d.output('blob'); }
    };
    d.setFont('helvetica', 'bold').setFontSize(18).setTextColor(20).text(t(title), M, y); y += 6;
    d.setFont('helvetica', 'normal').setFontSize(10).setTextColor(90).text(t(sub), M, y); y += 4;
    return P;
  }
  async function monthPdf(S, m) { name = H.title(S);
    const s = H.summary(S, m), P = await doc('Laporan ' + H.nameM(m), s.rec.draft ? 'Bajet cadangan, belum diluluskan' : 'Bajet diluluskan'), f = H.fmt, X = [16, 194], X4 = [16, 122, 158, 194];
    P.head('Ringkasan');
    [['Gaji', s.salary.amount], ['Jumlah pendapatan', s.incomeActual], ['Jumlah bajet', s.total], ['Perbelanjaan sebenar', s.spent], ['Simpanan masuk', s.saved], ['Pengeluaran tabung', s.drawn], ['Prinsipal hutang dibayar', s.debtPaid]].forEach(r => P.row([r[0], f(r[1])], X));
    P.row(['Baki tunai', f(s.cash)], X, true); P.row(['Baki bajet', f(s.left)], X, true);
    P.head('Bajet lawan sebenar'); s.groups.filter(g => g.items.length).forEach(g => P.bar(g.name, g.pct, f(g.used) + ' / ' + f(g.plan)));
    s.groups.filter(g => g.items.length).forEach(g => { P.head(g.name); P.row(['Perkara', 'Bajet', 'Sebenar', 'Baki'], X4, true); g.items.forEach(i => { const st = H.itemStatus(S, m, i); P.row([i.name, f(i.amount), f(st.paid), f(st.left)], X4); }); P.row(['Jumlah', f(g.plan), f(g.used), f(g.plan - g.used)], X4, true); });
    const d = H.debt(S);
    P.head('Kedudukan semasa'); P.row(['Baki hutang ' + (d.name || ''), f(d.balance)], X); P.row(['Baki PayLater diketahui', f(H.shopee(S).left + H.sum(H.plans(S), p => p.left))], X); H.funds(S).forEach(x => P.row([x.name, f(x.balance)], X));
    P.note('Bajet ialah rancangan. Sebenar dikira hanya daripada transaksi yang direkod. Kedudukan semasa ialah baki pada tarikh laporan dijana, ' + H.nameD(H.today()) + '.');
    return P.out();
  }
  async function yearPdf(S, y) { name = H.title(S);
    const A = H.annual(S, y), P = await doc('Laporan tahun ' + y, 'Jumlah daripada transaksi yang direkod'), f = H.fmt, X = [16, 62, 95, 128, 161, 194];
    P.head('Mengikut bulan'); P.row(['Bulan', 'Masuk', 'Bajet', 'Belanja', 'Simpanan', 'Baki tunai'], X, true);
    A.forEach(r => P.row([H.shortM(r.month)].concat(r.has ? [r.income, r.plan, r.spent, r.saved, r.cash].map(f) : ['', '', '', '', ''].map(() => '-')), X));
    P.row(['Jumlah', ...['income', 'plan', 'spent', 'saved', 'cash'].map(k => f(H.sum(A, r => r[k])))], X, true);
    P.head('Hutang dan PayLater'); P.row(['Prinsipal hutang dibayar', f(H.sum(A, r => r.debt))], [16, 194]); P.row(['Bayaran PayLater', f(H.sum(A, r => r.paylater))], [16, 194]);
    return P.out();
  }
  window.HBExport = { save, monthPdf, yearPdf };
})();
