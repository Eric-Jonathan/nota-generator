/* =========================================================
   db.js — akses Supabase (login + riwayat faktur)
   Kalau key belum diisi / library gagal dimuat → DB.enabled = false
   dan aplikasi jalan seperti biasa tanpa riwayat.
   ========================================================= */
(() => {
  'use strict';
  const cfg = window.APP_CONFIG || {};
  const ready = cfg.SUPABASE_URL && cfg.SUPABASE_KEY && !/^ISI_/.test(cfg.SUPABASE_KEY) && window.supabase;
  if (!ready) { window.DB = { enabled: false }; return; }

  const sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_KEY);
  let session = null;
  const listeners = [];

  const ready_ = sb.auth.getSession().then(({ data }) => { session = data.session; }).catch(() => {});
  sb.auth.onAuthStateChange((_evt, s) => { session = s; listeners.forEach((fn) => fn(s)); });

  const check = ({ data, error }) => { if (error) throw error; return data; };

  window.DB = {
    enabled: true,
    ready: ready_,
    get session() { return session; },
    onAuth: (fn) => listeners.push(fn),

    async signIn(email, password) {
      const { error } = await sb.auth.signInWithPassword({ email, password });
      if (error) throw error;
    },
    signOut: () => sb.auth.signOut(),

    // prefix mis. "INV/2026/12/" → "INV/2026/12/003" (nomor terbesar bulan itu + 1)
    async nextNumber(prefix) {
      const rows = check(await sb.from('invoices').select('invoice_no').like('invoice_no', prefix + '%'));
      const max = rows.reduce((m, r) => Math.max(m, parseInt(r.invoice_no.slice(prefix.length), 10) || 0), 0);
      return prefix + String(max + 1).padStart(3, '0');
    },

    // nomor sama = diperbarui, bukan duplikat
    async save(inv) {
      check(await sb.from('invoices').upsert({
        invoice_no: inv.invoiceNo,
        customer: inv.customer,
        invoice_date: inv.date,
        paid: inv.paid,
        total: inv.total,
        items: inv.items,
        updated_at: new Date().toISOString(),
      }, { onConflict: 'user_id,invoice_no' }));
    },

    async list() {
      return check(await sb.from('invoices').select('*').order('updated_at', { ascending: false }).limit(200));
    },
    async remove(id) {
      check(await sb.from('invoices').delete().eq('id', id));
    },
  };
})();
