-- Agua, cuentas, cosecha y lluvia.

-- Lo que toda tabla sincronizada necesita: sello, historial y permisos por parcela.
create procedure privado.preparar_tabla(t text)
language plpgsql set search_path = ''
as $$
begin
  execute format('create index %I on public.%I (parcela_id, modificado_en, id)', t || '_sincronizacion', t);
  execute format('create trigger sellar before insert or update on public.%I
    for each row execute function privado.sellar_registro()', t);
  execute format('create trigger historial after update on public.%I
    for each row execute function privado.guardar_historial()', t);
  execute format('alter table public.%I enable row level security', t);
  execute format('revoke all on public.%I from anon, authenticated', t);
  execute format('grant select, insert, update on public.%I to authenticated', t);
  execute format('grant all on public.%I to service_role', t);
  execute format('create policy ver on public.%I for select to authenticated
    using (parcela_id in (select privado.mis_parcelas()))', t);
  execute format('create policy crear on public.%I for insert to authenticated
    with check (parcela_id in (select privado.mis_parcelas(true)))', t);
  execute format('create policy editar on public.%I for update to authenticated
    using (parcela_id in (select privado.mis_parcelas(true)))
    with check (parcela_id in (select privado.mis_parcelas(true)))', t);
end
$$;
revoke all on procedure privado.preparar_tabla(text) from public, anon, authenticated;

-- "HH:MM", como lo escribe el móvil.
create domain public.hora as text check (value ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$');

alter table public.labores
  add column hora public.hora,
  add column agua_m3 numeric(10, 3) check (agua_m3 >= 0);

-- Una fila por parcela, con su mismo id.
create table public.ajustes (
  id uuid primary key,
  parcela_id uuid not null unique references public.parcelas (id),
  -- Lo que la bomba gasta de la red, no la potencia que da en el eje.
  bomba_kw numeric(6, 3) not null default 0.98 check (bomba_kw between 0.01 and 100),
  caudal_m3h numeric(8, 3) check (caudal_m3h > 0),
  -- Con tantos anillos a la vista, el pozo está bajo.
  anillos_aviso numeric(4, 1) check (anillos_aviso between 0 and 100),
  campana_mes integer not null default 10 check (campana_mes between 1 and 12),
  creado_por uuid references public.perfiles (id) on delete set null,
  creado_en timestamptz not null default now(),
  modificado_en timestamptz not null default now(),
  borrado_en timestamptz,
  check (id = parcela_id)
);

create table public.pozo_lecturas (
  id uuid primary key,
  parcela_id uuid not null references public.parcelas (id),
  fecha date not null,
  -- Anillos de cemento a la vista: cuantos más se ven, menos agua hay.
  anillos numeric(4, 1) not null check (anillos between 0 and 100),
  nota text not null default '' check (length(nota) <= 5000),
  creado_por uuid references public.perfiles (id) on delete set null,
  creado_en timestamptz not null default now(),
  modificado_en timestamptz not null default now(),
  borrado_en timestamptz
);

create table public.contador_lecturas (
  id uuid primary key,
  parcela_id uuid not null references public.parcelas (id),
  fecha date not null,
  lectura_m3 numeric(12, 3) not null check (lectura_m3 >= 0),
  nota text not null default '' check (length(nota) <= 5000),
  creado_por uuid references public.perfiles (id) on delete set null,
  creado_en timestamptz not null default now(),
  modificado_en timestamptz not null default now(),
  borrado_en timestamptz
);

create function privado.tramos_validos(tramos jsonb)
returns boolean language sql immutable set search_path = ''
as $$
  select case when jsonb_typeof(tramos) = 'array' then
    jsonb_array_length(tramos) between 1 and 12
    and not exists (
      select from jsonb_array_elements(tramos) x
      where jsonb_typeof(x) <> 'object'
        or coalesce(x ->> 'desde', '') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
        or coalesce(x ->> 'hasta', '') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
        or x ->> 'desde' = x ->> 'hasta')
  else false end
$$;
grant execute on function privado.tramos_validos(jsonb) to authenticated, service_role;

create table public.riegos_programados (
  id uuid primary key,
  parcela_id uuid not null references public.parcelas (id),
  zona_id uuid,
  -- 1 es lunes y 7, domingo.
  dias integer[] not null check (dias <@ array[1, 2, 3, 4, 5, 6, 7] and cardinality(dias) between 1 and 7),
  -- [{"desde": "22:00", "hasta": "01:00"}]: si acaba antes de empezar, pasa al día siguiente.
  tramos jsonb not null check (privado.tramos_validos(tramos)),
  desde date,
  hasta date,
  activo boolean not null default true,
  nota text not null default '' check (length(nota) <= 5000),
  creado_por uuid references public.perfiles (id) on delete set null,
  creado_en timestamptz not null default now(),
  modificado_en timestamptz not null default now(),
  borrado_en timestamptz,
  foreign key (zona_id, parcela_id) references public.zonas (id, parcela_id)
);

create table public.movimientos (
  id uuid primary key,
  parcela_id uuid not null references public.parcelas (id),
  tipo text not null check (tipo in ('gasto', 'ingreso')),
  fecha date not null,
  importe numeric(12, 2) not null check (importe > 0),
  categoria text not null check (categoria in ('gasoil', 'abono', 'fitosanitarios', 'agua', 'luz',
    'maquinaria', 'jornales', 'plantas', 'impuestos', 'venta', 'subvencion', 'otra')),
  zona_id uuid,
  concepto text not null default '' check (length(concepto) <= 500),
  creado_por uuid references public.perfiles (id) on delete set null,
  creado_en timestamptz not null default now(),
  modificado_en timestamptz not null default now(),
  borrado_en timestamptz,
  foreign key (zona_id, parcela_id) references public.zonas (id, parcela_id)
);

create table public.cosechas (
  id uuid primary key,
  parcela_id uuid not null references public.parcelas (id),
  fecha date not null,
  zona_id uuid,
  producto text not null check (length(trim(producto)) between 1 and 100),
  kilos numeric(12, 2) not null check (kilos > 0),
  -- Rendimiento graso de la aceituna.
  rendimiento numeric(5, 2) check (rendimiento between 0 and 100),
  destino text not null default '' check (length(destino) <= 200),
  -- Lo cobrado por ella; sale en las cuentas.
  importe numeric(12, 2) check (importe >= 0),
  nota text not null default '' check (length(nota) <= 5000),
  creado_por uuid references public.perfiles (id) on delete set null,
  creado_en timestamptz not null default now(),
  modificado_en timestamptz not null default now(),
  borrado_en timestamptz,
  foreign key (zona_id, parcela_id) references public.zonas (id, parcela_id)
);

create table public.lluvia (
  id uuid primary key,
  parcela_id uuid not null references public.parcelas (id),
  fecha date not null,
  mm numeric(6, 1) not null check (mm between 0 and 1000),
  nota text not null default '' check (length(nota) <= 5000),
  creado_por uuid references public.perfiles (id) on delete set null,
  creado_en timestamptz not null default now(),
  modificado_en timestamptz not null default now(),
  borrado_en timestamptz
);

do $$
declare
  t text;
begin
  foreach t in array array['ajustes', 'pozo_lecturas', 'contador_lecturas', 'riegos_programados',
    'movimientos', 'cosechas', 'lluvia'] loop
    call privado.preparar_tabla(t);
  end loop;
end
$$;
