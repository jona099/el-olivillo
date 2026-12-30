-- Umbrales del tiempo, móviles que reciben avisos y su envío programado.

do $$
begin
  if exists (select from pg_available_extensions where name = 'pg_net') then
    create extension if not exists pg_net;
  end if;
  if exists (select from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
  end if;
end
$$;

-- Una fila por parcela. Un umbral vacío significa que de eso no se avisa.
create table public.avisos_config (
  id uuid primary key,
  parcela_id uuid not null unique references public.parcelas (id),
  helada_c numeric(4, 1) check (helada_c between -30 and 15),
  lluvia_mm numeric(5, 1) check (lluvia_mm between 0.1 and 500),
  viento_kmh numeric(4, 0) check (viento_kmh between 1 and 250),
  tareas boolean not null default true,
  creado_por uuid references public.perfiles (id) on delete set null,
  creado_en timestamptz not null default now(),
  modificado_en timestamptz not null default now(),
  borrado_en timestamptz,
  -- Así dos móviles sin cobertura no crean dos configuraciones distintas.
  check (id = parcela_id)
);
create index avisos_config_sincronizacion on public.avisos_config (parcela_id, modificado_en, id);
create trigger sellar before insert or update on public.avisos_config
  for each row execute function privado.sellar_registro();
create trigger historial after update on public.avisos_config
  for each row execute function privado.guardar_historial();

create table public.push_suscripciones (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null default auth.uid() references public.perfiles (id) on delete cascade,
  -- Solo servicios de avisos conocidos: el servidor envía peticiones a esta dirección.
  endpoint text not null unique check (
    length(endpoint) <= 2000
    and endpoint ~ '^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9.-]+\.notify\.windows\.com)/'
  ),
  p256dh text not null check (length(p256dh) <= 200),
  auth text not null check (length(auth) <= 100),
  creado_en timestamptz not null default now()
);
create index push_suscripciones_usuario on public.push_suscripciones (usuario_id);

-- Lo ya enviado, para no repetir el mismo aviso.
create table privado.notificaciones (
  usuario_id uuid not null references public.perfiles (id) on delete cascade,
  parcela_id uuid not null references public.parcelas (id) on delete cascade,
  clave text not null,
  enviado_en timestamptz not null default now(),
  primary key (usuario_id, parcela_id, clave)
);

-- Pase de un solo uso: la función de envío es pública y así solo obedece a esta base de datos.
create table privado.avisos_turnos (
  id uuid primary key default gen_random_uuid(),
  -- Con usuario es un aviso de prueba para él.
  usuario_id uuid references public.perfiles (id) on delete cascade,
  creado_en timestamptz not null default now(),
  usado_en timestamptz
);

alter table public.avisos_config enable row level security;
alter table public.push_suscripciones enable row level security;
alter table privado.notificaciones enable row level security;
alter table privado.avisos_turnos enable row level security;
revoke all on public.avisos_config, public.push_suscripciones from anon, authenticated;
grant select, insert, update on public.avisos_config to authenticated;
grant select, insert, update, delete on public.push_suscripciones to authenticated;
grant all on public.avisos_config, public.push_suscripciones to service_role;

create policy ver on public.avisos_config for select to authenticated
  using (parcela_id in (select privado.mis_parcelas()));
create policy crear on public.avisos_config for insert to authenticated
  with check (parcela_id in (select privado.mis_parcelas(true)));
create policy editar on public.avisos_config for update to authenticated
  using (parcela_id in (select privado.mis_parcelas(true)))
  with check (parcela_id in (select privado.mis_parcelas(true)));
create policy propias on public.push_suscripciones for all to authenticated
  using (usuario_id = (select auth.uid()))
  with check (usuario_id = (select auth.uid()));

-- Envío ------------------------------------------------------------------------

create function privado.lanzar_avisos(destinatario uuid default null)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  turno uuid;
begin
  delete from privado.avisos_turnos where creado_en < now() - interval '1 day';
  insert into privado.avisos_turnos (usuario_id) values (destinatario) returning id into turno;
  perform net.http_post(
    url := 'https://tikyqrxhjyzalzaxjgbg.supabase.co/functions/v1/avisos',
    body := jsonb_build_object('turno', turno),
    headers := '{"content-type": "application/json"}'::jsonb,
    timeout_milliseconds := 30000
  );
end
$$;

create function public.probar_aviso()
returns void language plpgsql security definer set search_path = ''
as $$
declare
  yo uuid := auth.uid();
begin
  if not exists (select from public.push_suscripciones where usuario_id = yo) then
    raise exception 'Este usuario no tiene los avisos activados' using errcode = 'P0001';
  end if;
  if exists (
    select from privado.avisos_turnos
    where usuario_id = yo and creado_en > now() - interval '10 seconds'
  ) then
    raise exception 'Espera unos segundos antes de probar otra vez' using errcode = 'P0001';
  end if;
  perform privado.lanzar_avisos(yo);
end
$$;

-- Gasta el turno y devuelve todo lo necesario para decidir qué enviar.
create function public.avisos_por_enviar(turno uuid)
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
          (select coalesce(jsonb_agg(jsonb_build_object('titulo', a.titulo, 'fecha', a.fecha)
              order by a.fecha, a.titulo), '[]') from public.tareas a
            where a.parcela_id = p.id and a.borrado_en is null and a.hecha_en is null
              and a.fecha <= ahora::date) as tareas,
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

create function public.anotar_avisos(enviados jsonb, caducadas uuid[])
returns void language sql security definer set search_path = ''
as $$
  delete from privado.notificaciones where enviado_en < now() - interval '30 days';
  insert into privado.notificaciones (usuario_id, parcela_id, clave)
  select e.usuario_id, e.parcela_id, e.clave
  from jsonb_to_recordset(enviados) as e (usuario_id uuid, parcela_id uuid, clave text)
  on conflict do nothing;
  delete from public.push_suscripciones where id = any (caducadas);
$$;

revoke all on function privado.lanzar_avisos(uuid) from public, anon, authenticated;
revoke all on function public.probar_aviso() from public, anon;
revoke all on function public.avisos_por_enviar(uuid) from public, anon, authenticated;
revoke all on function public.anotar_avisos(jsonb, uuid[]) from public, anon, authenticated;
grant execute on function public.probar_aviso() to authenticated;
grant execute on function public.avisos_por_enviar(uuid) to service_role;
grant execute on function public.anotar_avisos(jsonb, uuid[]) to service_role;

-- A las 8 y a las 20 h de aquí. Las dos horas siguientes son reintentos: lo enviado no se repite.
select cron.schedule('avisos', '0 * * * *', $$
  select privado.lanzar_avisos()
  where extract(hour from now() at time zone 'Europe/Madrid') in (8, 9, 10, 20, 21, 22)
$$);
