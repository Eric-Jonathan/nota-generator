/* =========================================================
   Generator Faktur — app.js
   Halaman 1: input (composer paten + list card scrollable)
   Halaman 2: preview + simpan (PDF / PNG / JPG)
   ========================================================= */
(() => {
  'use strict';

  const STORAGE_KEY = 'faktur-generator-v1';
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

  /* ---------- Helpers ---------- */
  const toNum = (v) => {
    if (typeof v === 'number') return v;
    const n = parseFloat(String(v ?? '').replace(',', '.').replace(/[^\d.-]/g, ''));
    return isNaN(n) ? 0 : n;
  };
  const digitsOnly = (v) => toNum(String(v ?? '').replace(/[^\d]/g, ''));
  const rupiah = (n) => 'Rp' + Math.round(n).toLocaleString('en-US');   // sama seperti desain: Rp72,000
  const groupDigits = (n) => (n ? Math.round(n).toLocaleString('en-US') : '');
  const pad2 = (n) => String(n).padStart(2, '0');
  const todayISO = () => {
    const d = new Date();
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  };
  const fmtDate = (iso) => {
    if (!iso) return '';
    const [y, m, d] = iso.split('-');
    return `${d}/${m}/${y}`;
  };
  const fmtQty = (q) => {
    const n = toNum(q);
    return Number.isInteger(n) ? String(n) : String(n).replace('.', ',');
  };
  const safeFileName = (s) => (s || 'faktur').replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, '_');
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- State ---------- */
  const defaults = () => {
    const t = todayISO();
    return {
      title: 'FAKTUR',
      customer: '',
      invoiceNo: `INV/${t.slice(0, 4)}/${t.slice(5, 7)}/001`,
      date: t,
      due: 'Saat diterima',
      bank: 'BCA',
      account: '8220626637',
      accountName: 'Inge Meilana',
      phone: '085232121007',
      paid: 0,
      logo: null,            // null = pakai logo default
      items: [],             // default kosong
    };
  };

  let state = load();

  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        // Yang dipakai ulang hanya info toko/bank/logo. Data per-faktur selalu mulai baru.
        const d = defaults();
        const { customer, invoiceNo, date, due, title, paid, items, ...shop } = JSON.parse(raw);
        return { ...d, ...shop };
      }
    } catch (e) { /* abaikan */ }
    return defaults();
  }
  let saveTimer;
  function save() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }
      catch (e) {
        // kemungkinan logo terlalu besar: simpan tanpa logo
        try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...state, logo: null })); } catch (_) {}
      }
    }, 250);
  }

  /* ---------- Calculations ---------- */
  const amountOf = (it) => toNum(it.price) * toNum(it.qty);
  const subtotal = () => state.items.reduce((s, it) => s + amountOf(it), 0);

  /* ---------- Render: preview faktur ---------- */
  function renderPreview() {
    const logo = state.logo || window.DEFAULT_LOGO || '';
    $('#invLogo').src = logo;
    $('#logoThumb').src = logo;

    $('#invTitle').textContent = state.title || 'FAKTUR';
    $('#invCustomer').textContent = state.customer;
    $('#invNo').textContent = state.invoiceNo;
    $('#invDate').textContent = fmtDate(state.date);
    $('#invDue').textContent = state.due;
    $('#invBank').textContent = state.bank;
    $('#invAccount').textContent = state.account;
    $('#invAccountName').textContent = state.accountName;
    $('#invPhone').textContent = state.phone;

    $('#invRows').innerHTML = state.items.map((it, i) => `
      <tr>
        <td class="num">${pad2(i + 1)}</td>
        <td class="desc"><div class="item">${esc(it.name) || '&nbsp;'}</div><div class="sub">${esc(it.note) || '-'}</div></td>
        <td class="price">${rupiah(toNum(it.price))}</td>
        <td class="qty">${fmtQty(it.qty)}${it.unit ? ' ' + esc(it.unit) : ''}</td>
        <td class="amt">${rupiah(amountOf(it))}</td>
      </tr>`).join('');

    const sub = subtotal();
    const paid = toNum(state.paid);
    $('#invSubtotal').textContent = rupiah(sub);
    $('#invPaid').textContent = rupiah(paid);
    $('#invTotal').textContent = rupiah(sub);
    $('#invRemaining').textContent = rupiah(sub - paid);

    $('#formTotal').textContent = rupiah(sub);
    $('#itemCount').textContent = state.items.length;

    fitPreview();
  }

  /* ---------- Field biasa (Kepada + sheet Detail) ---------- */
  function fillFields() {
    $$('[data-field]').forEach((el) => {
      const k = el.dataset.field;
      el.value = el.classList.contains('money') ? groupDigits(state[k]) : (state[k] ?? '');
    });
  }
  $$('[data-field]').forEach((el) => {
    el.addEventListener('input', () => {
      const k = el.dataset.field;
      state[k] = el.classList.contains('money') ? digitsOnly(el.value) : el.value;
      renderPreview(); save();
    });
  });
  // format ribuan saat keluar dari input uang
  document.addEventListener('focusout', (e) => {
    if (e.target.classList?.contains('money')) e.target.value = groupDigits(digitsOnly(e.target.value));
  });

  /* ---------- List card ---------- */
  const listEl = $('#itemList');
  const emptyEl = $('#emptyState');

  function renderItems(newIdx = -1) {
    emptyEl.hidden = state.items.length > 0;
    listEl.innerHTML = state.items.map((it, i) => `
      <div class="item-card${i === newIdx ? ' is-new' : ''}${i === editIdx ? ' is-editing' : ''}" data-index="${i}">
        <span class="item-no">${pad2(i + 1)}</span>
        <div class="item-main">
          <div class="item-name">${esc(it.name)}</div>
          ${it.note ? `<div class="item-note">${esc(it.note)}</div>` : ''}
          <div class="item-calc">${fmtQty(it.qty)}${it.unit ? ' ' + esc(it.unit) : ''} × ${rupiah(toNum(it.price))}</div>
        </div>
        <div class="item-right">
          <div class="item-amount">${rupiah(amountOf(it))}</div>
          <div class="item-actions">
            <button type="button" class="btn-icon" data-act="edit" aria-label="Ubah item ${pad2(i + 1)}"><i class="bi bi-pencil"></i></button>
            <button type="button" class="btn-icon danger" data-act="del" aria-label="Hapus item ${pad2(i + 1)}"><i class="bi bi-trash3"></i></button>
          </div>
        </div>
      </div>`).join('');
  }

  let lastDeleted = null;
  listEl.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-act]');
    if (!btn) return;
    const i = +btn.closest('.item-card').dataset.index;
    if (btn.dataset.act === 'edit') return startEdit(i);
    if (btn.dataset.act === 'del') {
      cancelEdit();
      lastDeleted = { item: state.items[i], index: i };
      state.items.splice(i, 1);
      renderItems(); renderPreview(); save();
      toast('Item dihapus', () => {
        state.items.splice(lastDeleted.index, 0, lastDeleted.item);
        renderItems(); renderPreview(); save();
      });
    }
  });

  /* ---------- Composer (input paten) ---------- */
  const form = $('#composer');
  const inName = $('#inName'), inNote = $('#inNote'), inPrice = $('#inPrice'), inQty = $('#inQty'), inUnit = $('#inUnit');
  const btnAdd = $('#btnAdd');
  let editIdx = -1;
  inUnit.value = 'Buah';

  // harga: format ribuan langsung saat mengetik
  inPrice.addEventListener('input', () => { inPrice.value = groupDigits(digitsOnly(inPrice.value)); });

  // Enter pada kolom non-terakhir = pindah kolom; Enter di kolom terakhir = Tambah
  const order = [inName, inNote, inPrice, inQty, inUnit];
  form.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.isComposing) return;
    const i = order.indexOf(e.target);
    if (i > -1 && i < order.length - 1) { e.preventDefault(); order[i + 1].focus(); }
  });

  function resetComposer() {
    inName.value = ''; inNote.value = ''; inPrice.value = ''; inQty.value = '';
    if (!inUnit.value) inUnit.value = 'Buah';
  }
  function startEdit(i) {
    const it = state.items[i];
    editIdx = i;
    inName.value = it.name; inNote.value = it.note;
    inPrice.value = groupDigits(it.price);
    inQty.value = fmtQty(it.qty); inUnit.value = it.unit;
    $('#editNo').textContent = pad2(i + 1);
    $('#editBar').hidden = false;
    $('span', btnAdd).textContent = 'Simpan perubahan';
    $('i', btnAdd).className = 'bi bi-check-lg me-1';
    renderItems();
    inName.focus();
  }
  function cancelEdit() {
    if (editIdx < 0) return;
    editIdx = -1;
    $('#editBar').hidden = true;
    $('span', btnAdd).textContent = 'Tambah';
    $('i', btnAdd).className = 'bi bi-plus-lg me-1';
    resetComposer();
    renderItems();
  }
  $('#btnCancelEdit').addEventListener('click', cancelEdit);

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = inName.value.trim();
    if (!name) {
      inName.classList.add('is-invalid');
      inName.focus();
      toast('Isi nama barang dulu');
      return;
    }
    const item = {
      name,
      note: inNote.value.trim(),
      price: digitsOnly(inPrice.value),
      qty: inQty.value.trim() === '' ? 1 : toNum(inQty.value),
      unit: inUnit.value.trim(),
    };
    let newIdx = -1;
    if (editIdx >= 0) {
      state.items[editIdx] = item;
      editIdx = -1;
      $('#editBar').hidden = true;
      $('span', btnAdd).textContent = 'Tambah';
      $('i', btnAdd).className = 'bi bi-plus-lg me-1';
    } else {
      state.items.push(item);
      newIdx = state.items.length - 1;
    }
    resetComposer();
    renderItems(newIdx); renderPreview(); save();
    inName.focus();                          // lanjut input barang berikutnya (halaman ikut scroll ke input)
  });
  inName.addEventListener('input', () => inName.classList.remove('is-invalid'));

  /* ---------- Logo ---------- */
  $('#logoInput').addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => { state.logo = reader.result; renderPreview(); save(); };
    reader.readAsDataURL(file);
    e.target.value = '';
  });
  $('#btnLogoReset').addEventListener('click', () => { state.logo = null; renderPreview(); save(); });

  /* ---------- Reset faktur ---------- */

  $('#btnReset').addEventListener('click', () => {
    if (!confirm('Reset faktur? Item & nama pelanggan akan dikosongkan. Info toko & bank tetap.')) return;
    state = {
      ...state,
      customer: '',
      invoiceNo: defaults().invoiceNo,
      date: todayISO(),
      paid: 0,
      items: [],
    };
    editIdx = -1;
    $('#editBar').hidden = true;
    $('span', btnAdd).textContent = 'Tambah';
    $('i', btnAdd).className = 'bi bi-plus-lg me-1';
    resetComposer();
    fillFields(); renderItems(); renderPreview(); save();
    go('');                                  // kembali ke halaman 1 untuk pelanggan baru
    toast('Faktur direset');
    refreshNumber();
  });

  /* ---------- Navigasi 2 halaman (pakai hash supaya tombol Back HP jalan) ---------- */
  const DB = window.DB || { enabled: false };
  const views = {
    '': $('#viewDetail'), '#items': $('#viewItems'), '#preview': $('#viewPreview'),
    '#history': $('#viewHistory'), '#login': $('#viewLogin'),
  };
  const scrollPos = {};
  let current = '';
  let inApp = false;                                    // true setelah pindah halaman lewat tombol

  function route() {
    let want = location.hash in views ? location.hash : '';
    if (DB.enabled && !DB.session) want = '#login';          // wajib login dulu
    else if (want === '#login') want = '';
    if (want === '#preview' && !state.items.length) want = '#items';
    if (want === '#history') renderHistory();
    scrollPos[current] = window.scrollY;
    current = want;
    Object.entries(views).forEach(([k, el]) => { el.hidden = k !== want; });
    document.body.classList.toggle('preview-mode', want === '#preview');
    if (want === '#preview') {
      zoom = 1;
      window.scrollTo(0, 0);
      $('.preview-body').scrollTo(0, 0);
      renderPreview();
    } else {
      window.scrollTo(0, scrollPos[want] || 0);
    }
  }
  window.addEventListener('hashchange', route);
  const go = (h) => { inApp = true; location.hash = h; };
  const back = (h) => { if (inApp) history.back(); else location.replace(h || '#'); };

  $('#btnNext').addEventListener('click', () => go('items'));
  $('#btnBackDetail').addEventListener('click', () => back(''));
  $('#btnGenerate').addEventListener('click', async () => {
    if (!state.items.length) { toast('Tambah minimal 1 item dulu'); inName.focus(); return; }
    if (DB.enabled && !state.invoiceNo.trim()) { toast('Isi No. Faktur dulu di halaman 1'); return; }
    const btn = $('#btnGenerate');
    btn.disabled = true;
    await saveToDb();                                    // simpan riwayat (gagal pun tetap lanjut ke preview)
    btn.disabled = false;
    go('preview');
  });
  $('#btnBack').addEventListener('click', () => back('#items'));
  $$('[data-home]').forEach((b) => b.addEventListener('click', () => go('')));

  /* ---------- Database: riwayat faktur ---------- */
  const errMsg = (e) => (e && e.message) || 'tidak diketahui';

  // nomor faktur berikutnya (INV/tahun/bulan/NNN) — hanya kalau faktur masih kosong
  async function refreshNumber() {
    if (!DB.enabled || !DB.session || state.items.length) return;
    try {
      const t = todayISO();
      state.invoiceNo = await DB.nextNumber(`INV/${t.slice(0, 4)}/${t.slice(5, 7)}/`);
      fillFields(); renderPreview();
    } catch (e) { console.warn('nomor faktur:', e); }
  }

  async function saveToDb() {
    if (!DB.enabled) return;
    try {
      await DB.save({
        invoiceNo: state.invoiceNo, customer: state.customer, date: state.date,
        paid: toNum(state.paid), total: subtotal(), items: state.items,
      });
      toast('Tersimpan di riwayat');
    } catch (e) {
      console.error(e);
      toast('Gagal simpan riwayat: ' + errMsg(e));
    }
  }

  const histList = $('#histList');
  async function renderHistory() {
    histList.innerHTML = '<div class="text-center text-secondary py-4"><div class="spinner-border spinner-border-sm"></div></div>';
    $('#histEmpty').hidden = true;
    try {
      const rows = await DB.list();
      $('#histEmpty').hidden = rows.length > 0;
      histList.innerHTML = rows.map((r) => `
        <div class="hist-card" data-id="${esc(r.id)}">
          <div class="hist-top">
            <span class="hist-no">${esc(r.invoice_no)}</span>
            <span class="hist-total">${rupiah(toNum(r.total))}</span>
          </div>
          <div class="hist-meta">${esc(r.customer) || '<i>tanpa nama</i>'} · ${fmtDate(r.invoice_date)} · ${(r.items || []).length} item</div>
          <div class="hist-actions">
            <button type="button" class="btn btn-sm text-danger" data-hact="del"><i class="bi bi-trash3 me-1"></i>Hapus</button>
            <button type="button" class="btn btn-sm" data-hact="open"><i class="bi bi-box-arrow-up-right me-1"></i>Buka</button>
          </div>
        </div>`).join('');
      histList._rows = rows;
    } catch (e) {
      histList.innerHTML = `<div class="text-danger small">Gagal memuat riwayat: ${esc(errMsg(e))}</div>`;
    }
  }
  histList.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-hact]');
    if (!btn) return;
    const id = btn.closest('.hist-card').dataset.id;
    const row = (histList._rows || []).find((r) => r.id === id);
    if (!row) return;
    if (btn.dataset.hact === 'open') {
      state = { ...state, customer: row.customer, invoiceNo: row.invoice_no, date: row.invoice_date,
        paid: toNum(row.paid), items: row.items || [] };
      editIdx = -1;
      fillFields(); renderItems(); renderPreview();
      go('');                                // mulai dari header (halaman 1)
    } else if (confirm(`Hapus faktur ${row.invoice_no} dari riwayat?`)) {
      try { await DB.remove(id); toast('Faktur dihapus'); renderHistory(); }
      catch (err) { toast('Gagal hapus: ' + errMsg(err)); }
    }
  });
  $('#btnHistory').addEventListener('click', () => go('history'));
  $('#btnHistBack').addEventListener('click', () => back(''));
  $('#btnLogout').addEventListener('click', () => { if (confirm('Keluar dari akun?')) DB.signOut(); });

  // login
  $('#loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const err = $('#loginErr'), btn = $('#btnLogin');
    err.hidden = true; btn.disabled = true;
    try { await DB.signIn($('#loginEmail').value.trim(), $('#loginPass').value); $('#loginPass').value = ''; }
    catch (ex) { err.textContent = /invalid/i.test(errMsg(ex)) ? 'Email atau password salah.' : 'Gagal masuk: ' + errMsg(ex); err.hidden = false; }
    btn.disabled = false;
  });
  if (DB.enabled) {
    $('#btnHistory').hidden = false;
    DB.onAuth(() => { route(); refreshNumber(); });
  }

  /* ---------- Preview scaling ---------- */
  const wrap = $('#previewWrap');
  const scaler = $('#scaler');
  const invoice = $('#invoice');
  const PREVIEW_PAD = 12;

  const sizer = $('#sizer');
  const body = $('.preview-body');
  let zoom = 1;                                          // 1 = pas lebar layar
  const ZMIN = 1, ZMAX = 4;
  let fitScale = 1;

  function applyScale() {
    const s = fitScale * zoom;
    scaler.style.transform = `scale(${s})`;
    sizer.style.width = 794 * s + 'px';
    sizer.style.height = invoice.offsetHeight * s + 'px';
    $('#zoomVal').textContent = Math.round(zoom * 100) + '%';
    $('#zoomOut').disabled = zoom <= ZMIN + 0.001;
    $('#zoomIn').disabled = zoom >= ZMAX - 0.001;
  }
  function fitPreview() {
    if (!body.clientWidth) return;                       // halaman preview sedang tersembunyi
    fitScale = Math.min(1, (body.clientWidth - PREVIEW_PAD * 2) / 794);
    applyScale();
  }
  // zoom dengan menjaga titik (mx,my) di layar tetap di tempatnya
  function setZoom(z, mx = body.clientWidth / 2, my = body.clientHeight / 2) {
    z = Math.max(ZMIN, Math.min(ZMAX, z));
    if (z === zoom) return;
    const old = fitScale * zoom;
    const cx = (body.scrollLeft + mx - sizer.offsetLeft) / old;
    const cy = (body.scrollTop + my - sizer.offsetTop) / old;
    zoom = z;
    applyScale();
    body.scrollLeft = cx * fitScale * zoom + sizer.offsetLeft - mx;
    body.scrollTop = cy * fitScale * zoom + sizer.offsetTop - my;
  }
  $('#zoomIn').addEventListener('click', () => setZoom(zoom * 1.4));
  $('#zoomOut').addEventListener('click', () => setZoom(zoom / 1.4));
  $('#zoomVal').addEventListener('click', () => setZoom(1));
  // cubit dua jari
  let pinch = null;
  const dist = (t) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
  body.addEventListener('touchstart', (e) => {
    if (e.touches.length === 2) pinch = { d: dist(e.touches), z: zoom };
  }, { passive: true });
  body.addEventListener('touchmove', (e) => {
    if (!pinch || e.touches.length !== 2) return;
    e.preventDefault();
    const r = body.getBoundingClientRect();
    const mx = (e.touches[0].clientX + e.touches[1].clientX) / 2 - r.left;
    const my = (e.touches[0].clientY + e.touches[1].clientY) / 2 - r.top;
    setZoom(pinch.z * dist(e.touches) / pinch.d, mx, my);
  }, { passive: false });
  body.addEventListener('touchend', (e) => { if (e.touches.length < 2) pinch = null; });

  new ResizeObserver(fitPreview).observe(body);
  new ResizeObserver(applyScale).observe(invoice);

  /* ---------- Export ---------- */
  const busy = $('#busy');

  async function capture(scale = 3) {
    if (!window.html2canvas) throw new Error('html2canvas gagal dimuat (cek koneksi internet).');
    if (document.fonts?.ready) await document.fonts.ready;
    return html2canvas(invoice, {
      scale,
      useCORS: true,
      backgroundColor: '#fafafb',
      windowWidth: 1400,
      onclone: (doc) => {
        doc.body.classList.add('exporting-doc');
        doc.getElementById('sizer').style.cssText = 'width:794px;height:auto;margin:0';
        doc.getElementById('scaler').style.cssText = 'transform:none;position:static;width:794px';
        doc.getElementById('invoice').classList.add('exporting');
      },
    });
  }

  function download(dataUrl, filename) {
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  async function run(fn) {
    busy.classList.add('show');
    try { await fn(); }
    catch (err) { console.error(err); toast('Gagal: ' + err.message); }
    finally { busy.classList.remove('show'); }
  }

  const baseName = () => safeFileName(`Faktur-${state.invoiceNo}${state.customer ? '-' + state.customer : ''}`);

  $('#btnPng').addEventListener('click', () => run(async () => {
    const c = await capture(3);
    download(c.toDataURL('image/png'), baseName() + '.png');
    toast('PNG berhasil disimpan');
    go('');                                  // selesai → kembali ke halaman awal
  }));

  $('#btnJpg').addEventListener('click', () => run(async () => {
    const c = await capture(3);
    download(c.toDataURL('image/jpeg', 0.95), baseName() + '.jpg');
    toast('JPG berhasil disimpan');
    go('');                                  // selesai → kembali ke halaman awal
  }));

  $('#btnPdf').addEventListener('click', () => run(async () => {
    if (!window.jspdf) throw new Error('jsPDF gagal dimuat (cek koneksi internet).');
    const c = await capture(3);
    const { jsPDF } = window.jspdf;
    const w = 210;                                   // lebar A4 (mm)
    const h = (c.height * w) / c.width;              // tinggi sesuai isi
    // Muat di 1 halaman A4; kalau item sangat banyak, halaman memanjang otomatis
    const pdf = new jsPDF({ orientation: 'p', unit: 'mm', format: h <= 297.5 ? 'a4' : [w, h], compress: true });
    pdf.addImage(c.toDataURL('image/jpeg', 0.95), 'JPEG', 0, 0, w, h);
    pdf.save(baseName() + '.pdf');
    toast('PDF berhasil disimpan');
    go('');                                  // selesai → kembali ke halaman awal
  }));

  /* ---------- Toast (opsional tombol Urungkan) ---------- */
  let toastObj, undoFn = null;
  const undoBtn = $('#toastUndo');
  undoBtn.addEventListener('click', () => { const f = undoFn; undoFn = null; toastObj?.hide(); f?.(); });
  function toast(msg, undo) {
    $('#toastMsg').textContent = msg;
    undoFn = undo || null;
    undoBtn.hidden = !undo;
    toastObj ??= window.bootstrap ? bootstrap.Toast.getOrCreateInstance($('#toast'), { delay: 3500 }) : null;
    toastObj?.show();
  }

  /* ---------- Init ---------- */
  fillFields();
  renderItems();
  renderPreview();
  if (DB.enabled) DB.ready.then(() => { route(); refreshNumber(); });
  else route();
  document.fonts?.ready.then(fitPreview);
})();
