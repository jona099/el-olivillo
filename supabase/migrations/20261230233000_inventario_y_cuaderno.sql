-- Inventario, maquinaria, cuaderno de campo y poda.

create table public.articulos (
  id uuid primary key,
  parcela_id uuid not null references public.parcelas (id),
  nombre text not null check (length(trim(nombre)) between 1 and 200),
  tipo text not null check (tipo in ('herramienta', 'fitosanitario', 'abono', 'gasoil', 'repuesto', 'otro')),
  unidad text not null default 'ud' check (unidad in ('ud', 'kg', 'l')),
  -- Por debajo de esto, avisa de que queda poco.
  minimo numeric(12, 3) check (minimo >= 0),
  caducidad date,
  ubicacion text not null default '' check (length(ubicacion) <= 200),
  -- Solo en fitosanitarios.
  n_registro text not null default '' check (length(n_registro) <= 50),
  materia_activa text not null default '' check (length(materia_activa) <= 200),
  plazo_dias integer check (plazo_dias between 0 and 1000),
  nota text not null default '' check (length(nota) <= 5000),
  creado_por uuid references public.perfiles (id) on delete set null,
  creado_en timestamptz not null default now(),
  modificado_en timestamptz not null default now(),
  borrado_en timestamptz,
  unique (id, parcela_id)
);

create table public.maquinas (
  id uuid primary key,
  parcela_id uuid not null references public.parcelas (id),
  nombre text not null check (length(trim(nombre)) between 1 and 200),
  tipo text not null check (tipo in ('tractor', 'apero', 'fumigadora', 'bomba', 'motosierra', 'otra')),
  matricula text not null default '' check (length(matricula) <= 50),
  -- Las que marcaba al darla de alta; las de después se suman desde las labores.
  horas_iniciales numeric(10, 1) not null default 0 check (horas_iniciales >= 0),
  nota text not null default '' check (length(nota) <= 5000),
  creado_por uuid references public.perfiles (id) on delete set null,
  creado_en timestamptz not null default now(),
  modificado_en timestamptz not null default now(),
  borrado_en timestamptz,
  unique (id, parcela_id)
);

alter table public.labores add column maquina_id uuid;
alter table public.labores add foreign key (maquina_id, parcela_id)
  references public.maquinas (id, parcela_id);

create table public.mantenimientos (
  id uuid primary key,
  parcela_id uuid not null references public.parcelas (id),
  maquina_id uuid not null,
  nombre text not null check (length(trim(nombre)) between 1 and 200),
  cada_meses integer check (cada_meses between 1 and 240),
  cada_horas numeric(8, 1) check (cada_horas > 0),
  ultima_fecha date not null,
  ultimas_horas numeric(10, 1) not null default 0 check (ultimas_horas >= 0),
  nota text not null default '' check (length(nota) <= 5000),
  creado_por uuid references public.perfiles (id) on delete set null,
  creado_en timestamptz not null default now(),
  modificado_en timestamptz not null default now(),
  borrado_en timestamptz,
  check (cada_meses is not null or cada_horas is not null),
  foreign key (maquina_id, parcela_id) references public.maquinas (id, parcela_id)
);

create table public.tratamientos (
  id uuid primary key,
  parcela_id uuid not null references public.parcelas (id),
  fecha date not null,
  hora public.hora,
  zona_id uuid,
  superficie_ha numeric(10, 4) not null check (superficie_ha > 0),
  cultivo text not null check (length(trim(cultivo)) between 1 and 100),
  -- Códigos que piden los registros oficiales electrónicos.
  codigo_eppo text not null default '' check (length(codigo_eppo) <= 20),
  bbch text not null default '' check (length(bbch) <= 20),
  plaga text not null check (length(trim(plaga)) between 1 and 200),
  articulo_id uuid,
  producto text not null check (length(trim(producto)) between 1 and 200),
  n_registro text not null default '' check (length(n_registro) <= 50),
  dosis numeric(12, 4) not null check (dosis > 0),
  dosis_unidad text not null check (dosis_unidad in ('l/ha', 'kg/ha', 'ml/l', 'g/l', '%')),
  -- En la unidad del artículo: es lo que se descuenta del inventario.
  cantidad numeric(12, 3) check (cantidad > 0),
  caldo_l numeric(10, 1) check (caldo_l > 0),
  aplicador text not null check (length(trim(aplicador)) between 1 and 200),
  carne text not null default '' check (length(carne) <= 50),
  equipo text not null default '' check (length(equipo) <= 200),
  plazo_dias integer check (plazo_dias between 0 and 1000),
  -- Se rellena días después, por eso es lo único que se puede cambiar tras confirmar.
  eficacia text check (eficacia in ('buena', 'regular', 'mala')),
  nota text not null default '' check (length(nota) <= 5000),
  confirmado_en timestamptz,
  rectifica_id uuid,
  motivo text not null default '' check (length(motivo) <= 1000),
  -- Rectificación que solo deja sin efecto el anterior.
  anula boolean not null default false,
  creado_por uuid references public.perfiles (id) on delete set null,
  creado_en timestamptz not null default now(),
  modificado_en timestamptz not null default now(),
  borrado_en timestamptz,
  unique (id, parcela_id),
  check (rectifica_id is null or length(trim(motivo)) > 0),
  check (not anula or rectifica_id is not null),
  check (confirmado_en is null or borrado_en is null),
  foreign key (zona_id, parcela_id) references public.zonas (id, parcela_id),
  foreign key (articulo_id, parcela_id) references public.articulos (id, parcela_id),
  foreign key (rectifica_id, parcela_id) references public.tratamientos (id, parcela_id)
);

create function privado.proteger_tratamiento()
returns trigger language plpgsql set search_path = ''
as $$
declare
  libres text[] := array['eficacia', 'modificado_en', 'creado_en', 'creado_por'];
begin
  if old.confirmado_en is not null and to_jsonb(new) - libres <> to_jsonb(old) - libres then
    raise exception 'Un tratamiento confirmado no se cambia: hay que rectificarlo' using errcode = '23514';
  end if;
  return new;
end
$$;
create trigger proteger before update on public.tratamientos
  for each row execute function privado.proteger_tratamiento();

create table public.stock_movimientos (
  id uuid primary key,
  parcela_id uuid not null references public.parcelas (id),
  articulo_id uuid not null,
  fecha date not null,
  -- Negativa cuando sale.
  cantidad numeric(12, 3) not null check (cantidad <> 0),
  motivo text not null default '' check (length(motivo) <= 500),
  tratamiento_id uuid,
  creado_por uuid references public.perfiles (id) on delete set null,
  creado_en timestamptz not null default now(),
  modificado_en timestamptz not null default now(),
  borrado_en timestamptz,
  foreign key (articulo_id, parcela_id) references public.articulos (id, parcela_id),
  foreign key (tratamiento_id, parcela_id) references public.tratamientos (id, parcela_id)
);

create table public.podas (
  id uuid primary key,
  parcela_id uuid not null references public.parcelas (id),
  zona_id uuid,
  nombre text not null check (length(trim(nombre)) between 1 and 200),
  -- Si acaba antes de empezar, pasa por fin de año.
  mes_inicio integer not null check (mes_inicio between 1 and 12),
  mes_fin integer not null check (mes_fin between 1 and 12),
  evita_heladas boolean not null default true,
  nota text not null default '' check (length(nota) <= 5000),
  creado_por uuid references public.perfiles (id) on delete set null,
  creado_en timestamptz not null default now(),
  modificado_en timestamptz not null default now(),
  borrado_en timestamptz,
  foreign key (zona_id, parcela_id) references public.zonas (id, parcela_id)
);

do $$
declare
  t text;
begin
  foreach t in array array['articulos', 'maquinas', 'mantenimientos', 'tratamientos',
    'stock_movimientos', 'podas'] loop
    call privado.preparar_tabla(t);
  end loop;
end
$$;

-- Avisos de la mañana: además de las tareas, los riegos de hoy y los mantenimientos vencidos por fecha.
create function privado.pendiente_de_hoy(parcela uuid, hoy date)
returns jsonb language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('titulo', x.titulo, 'fecha', x.fecha)
    order by x.fecha, x.titulo), '[]')
  from (
    select a.titulo, a.fecha from public.tareas a
    where a.parcela_id = parcela and a.borrado_en is null and a.hecha_en is null and a.fecha <= hoy
    union all
    select 'Regar ' || coalesce(z.nombre, 'la finca') || ' (' || (
        select string_agg((t ->> 'desde') || ' a ' || (t ->> 'hasta'), ', ' order by t ->> 'desde')
        from jsonb_array_elements(r.tramos) t) || ')', hoy
    from public.riegos_programados r
    left join public.zonas z on z.id = r.zona_id
    where r.parcela_id = parcela and r.borrado_en is null and r.activo
      and extract(isodow from hoy)::integer = any (r.dias)
      and hoy >= coalesce(r.desde, hoy) and hoy <= coalesce(r.hasta, hoy)
    union all
    select m.nombre || ' de ' || q.nombre, (m.ultima_fecha + make_interval(months => m.cada_meses))::date
    from public.mantenimientos m
    join public.maquinas q on q.id = m.maquina_id and q.borrado_en is null
    where m.parcela_id = parcela and m.borrado_en is null and m.cada_meses is not null
      and (m.ultima_fecha + make_interval(months => m.cada_meses))::date <= hoy
  ) x
$$;
revoke all on function privado.pendiente_de_hoy(uuid, date) from public, anon, authenticated;

-- Igual que antes, salvo de dónde salen las tareas.
create or replace function public.avisos_por_enviar(turno uuid)
returns jsonb language plpgsql security definer set search_path = ''
as $$
declare
  t privado.avisos_turnos;
  ahora timestamp := now() at time zone 'Europe/Madrid';
begin
  update privado.avisos_turnos set usado_en = now()
  where id = turno and usado_en is null and creado_en > now() - interval '5 minutes'
  returning * into t;
  if t.id is null then
    return null;
  end if;
  return jsonb_build_object(
    'prueba', t.usuario_id is not null,
    'hoy', ahora::date,
    'hora', extract(hour from ahora),
    'destinos', (
      select coalesce(jsonb_agg(d), '[]') from (
        select
          m.usuario_id,
          m.parcela_id,
          p.nombre,
          (select to_jsonb(c) from public.avisos_config c
            where c.parcela_id = p.id and c.borrado_en is null) as config,
          (select coalesce(jsonb_agg(r.geometria), '[]') from public.recintos r
            where r.parcela_id = p.id and r.borrado_en is null) as recintos,
          privado.pendiente_de_hoy(p.id, ahora::date) as tareas,
          (select jsonb_agg(jsonb_build_object('id', s.id, 'endpoint', s.endpoint,
              'p256dh', s.p256dh, 'auth', s.auth)) from public.push_suscripciones s
            where s.usuario_id = m.usuario_id) as suscripciones,
          (select coalesce(jsonb_agg(n.clave), '[]') from privado.notificaciones n
            where n.usuario_id = m.usuario_id and n.parcela_id = p.id) as enviados
        from public.miembros m
        join public.parcelas p on p.id = m.parcela_id
        where (t.usuario_id is null or m.usuario_id = t.usuario_id)
          and exists (select from public.push_suscripciones s where s.usuario_id = m.usuario_id)
      ) d
    )
  );
end
$$;
