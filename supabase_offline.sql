-- Ejecutar una vez en Supabase > SQL Editor
alter table public.conteos add column if not exists cliente_id text unique;

create table if not exists public.movimientos (
  id bigint generated always as identity primary key,
  cliente_id text unique not null,
  tipo text not null check (tipo in ('entrada','salida')),
  codigo text not null,
  descripcion text,
  unidad text,
  cantidad numeric not null check (cantidad > 0),
  ubicacion text,
  nota text,
  registrado_en timestamptz not null default now(),
  registrado_por text default (auth.jwt() ->> 'email')
);
alter table public.movimientos enable row level security;
create policy "mov_insertar" on public.movimientos for insert to authenticated with check (true);
create policy "mov_leer" on public.movimientos for select to authenticated using (true);
grant select, insert on public.movimientos to authenticated;
