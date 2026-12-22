-- 27zero Connect · esquema inicial (Supabase / Postgres)
-- Ejecutar una vez en Supabase › SQL Editor. Todo el acceso va por el servidor
-- (clave service_role); el navegador nunca habla directo con la base.

create extension if not exists pgcrypto;

-- Clientes de la agencia (equivale a config_clientes, sin IDs de cuentas: esos
-- salen de las conexiones OAuth).
create table if not exists clientes (
  id          text primary key,                 -- ej. 'doctums'
  nombre      text not null,
  activo      boolean not null default true,
  marca       jsonb not null default '{}'::jsonb, -- {principal, acento, secundario, fuente, logo}
  blog_ruta   text not null default '/blog/',
  creado      timestamptz not null default now()
);

-- Usuarios del portal (equivale a la pestaña usuarios). Inician sesión con Google.
create table if not exists usuarios (
  email     text primary key,                  -- en minúsculas
  nombre    text not null default '',
  rol       text not null default 'cliente' check (rol in ('admin', 'cliente')),
  clientes  text[] not null default '{}',      -- vacío para admin = todos
  acceso    text not null default 'completo' check (acceso in ('completo', 'scorecard')),
  activo    boolean not null default true,
  creado    timestamptz not null default now()
);

-- Una conexión = un cliente autorizó una plataforma con OAuth y eligió una cuenta.
-- Los tokens se guardan cifrados (AES-256-GCM) con la clave TOKEN_KEY del servidor.
create table if not exists conexiones (
  id              uuid primary key default gen_random_uuid(),
  cliente_id      text not null references clientes(id) on delete cascade,
  plataforma      text not null check (plataforma in ('hubspot', 'google', 'linkedin', 'linkedin_ads')),
  cuentas         jsonb not null default '[]'::jsonb,  -- cuentas elegidas: [{tipo, id, nombre}]
  disponibles     jsonb not null default '[]'::jsonb,  -- cuentas que el token puede ver (para elegir)
  access_token    text,                              -- cifrado
  refresh_token   text,                              -- cifrado
  expira          timestamptz,
  scopes          text not null default '',
  conectado_por   text not null default '',
  estado          text not null default 'pendiente' check (estado in ('pendiente', 'activa', 'error', 'revocada')),
  error           text not null default '',
  ultimo_sync     timestamptz,
  creado          timestamptz not null default now(),
  unique (cliente_id, plataforma)
);

-- Estado temporal del flujo OAuth (anti-CSRF): se crea al pulsar "Conectar" y se borra en el callback.
create table if not exists oauth_estados (
  estado      text primary key,
  cliente_id  text not null references clientes(id) on delete cascade,
  plataforma  text not null,
  email       text not null,
  verificador text,                     -- PKCE (si la plataforma lo usa)
  creado      timestamptz not null default now()
);

-- Datos crudos por fuente y día. "datos" guarda la fila tal como la produce el extractor
-- (mismas columnas que las pestañas raw_* del piloto en Sheets).
create table if not exists filas_fuente (
  id          bigserial primary key,
  cliente_id  text not null references clientes(id) on delete cascade,
  fuente      text not null,           -- ga4 | ga4_paginas | google_ads | linkedin_ads | linkedin_org | hubspot
  fecha       date not null,
  datos       jsonb not null,
  actualizado timestamptz not null default now()
);
create index if not exists filas_fuente_busqueda on filas_fuente (cliente_id, fuente, fecha);
create index if not exists filas_fuente_fecha on filas_fuente (cliente_id, fecha);

-- Análisis escrito por periodo (equivale a la pestaña narrativas).
create table if not exists narrativas (
  clave       text not null,
  seccion     text not null,
  clientes    text not null default '',
  desde       text not null default '',
  hasta       text not null default '',
  texto       text not null,
  autor       text not null default '',
  actualizado timestamptz not null default now(),
  primary key (clave, seccion)
);

-- Competencia de LinkedIn (se llena con la lectura quincenal, igual que en el piloto).
create table if not exists linkedin_competidores (
  mes          text not null,
  cliente_id   text not null references clientes(id) on delete cascade,
  competidor   text not null,
  datos        jsonb not null,
  primary key (mes, cliente_id, competidor)
);

-- Registro de sincronizaciones (equivale a la pestaña log).
create table if not exists registro (
  id        bigserial primary key,
  momento   timestamptz not null default now(),
  fuente    text not null,
  cliente_id text not null default '',
  estado    text not null,
  filas     integer not null default 0,
  mensaje   text not null default ''
);

-- Seguridad: con RLS activo y sin políticas, solo la clave service_role (servidor) puede leer/escribir.
alter table clientes enable row level security;
alter table usuarios enable row level security;
alter table conexiones enable row level security;
alter table oauth_estados enable row level security;
alter table filas_fuente enable row level security;
alter table narrativas enable row level security;
alter table linkedin_competidores enable row level security;
alter table registro enable row level security;

-- Reemplaza en una sola transacción las filas de una ventana (lo que en Sheets hacía escribirVentana_).
create or replace function reemplazar_ventana(p_cliente text, p_fuente text, p_desde date, p_hasta date, p_filas jsonb)
returns integer language plpgsql security definer as $$
declare n integer;
begin
  delete from filas_fuente where cliente_id = p_cliente and fuente = p_fuente and fecha between p_desde and p_hasta;
  insert into filas_fuente (cliente_id, fuente, fecha, datos)
    select p_cliente, p_fuente, (f->>'fecha')::date, f from jsonb_array_elements(p_filas) f;
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function reemplazar_ventana(text, text, date, date, jsonb) from public, anon, authenticated;

-- Datos iniciales: los dos clientes y los administradores actuales.
insert into clientes (id, nombre, marca, blog_ruta) values
  ('27zero', '27zero', '{"principal":"#3E128C","acento":"#E8772A","secundario":"#6A2BD9","fuente":"Lora","logo":"/marcas/27zero.png"}', '/edtech-mentor/'),
  ('doctums', 'Doctums', '{"principal":"#1E1E1E","acento":"#F5C33F","secundario":"#05B6CB","fuente":"Georgia","logo":"/marcas/doctums.png"}', '/blog/')
on conflict (id) do nothing;

insert into usuarios (email, nombre, rol, acceso) values ('junior@27zero.agency', 'Junior', 'admin', 'completo')
on conflict (email) do nothing;

-- Devuelve en un solo valor todas las filas de unos clientes (evita el límite de 1.000 filas por consulta).
create or replace function filas_de_clientes(p_clientes text[])
returns jsonb language sql stable security definer as $$
  select coalesce(jsonb_agg(jsonb_build_object('f', fuente, 'c', cliente_id, 'd', datos)), '[]'::jsonb)
  from filas_fuente where cliente_id = any(p_clientes);
$$;
create or replace function rango_de_clientes(p_clientes text[])
returns jsonb language sql stable security definer as $$
  select jsonb_build_object('min', coalesce(min(fecha)::text, ''), 'max', coalesce(max(fecha)::text, ''))
  from filas_fuente where cliente_id = any(p_clientes);
$$;
revoke all on function filas_de_clientes(text[]) from public, anon, authenticated;
revoke all on function rango_de_clientes(text[]) from public, anon, authenticated;
