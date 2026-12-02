-- Jalankan sekali di Supabase: SQL Editor > New query > paste > Run

create table if not exists public.invoices (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  invoice_no   text not null,
  customer     text not null default '',
  invoice_date date not null default current_date,
  paid         numeric not null default 0,
  total        numeric not null default 0,
  items        jsonb not null default '[]'::jsonb,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (user_id, invoice_no)
);

-- Izin dasar untuk user yang sudah login (project Supabase baru tidak memberi ini otomatis).
-- Tanpa ini muncul error "permission denied for table invoices". anon sengaja tidak diberi izin.
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.invoices to authenticated;

-- Hanya pemilik baris yang boleh baca/tulis (data faktur tidak terbuka untuk umum)
alter table public.invoices enable row level security;

drop policy if exists "own invoices" on public.invoices;
create policy "own invoices" on public.invoices
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
