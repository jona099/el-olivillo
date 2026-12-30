-- Base: perfiles, parcela, miembros, labores, fotos e historial.
-- Todo acceso pasa por RLS: solo los miembros de una parcela ven sus datos.

create schema if not exists privado;
revoke all on schema privado from public, anon;
grant usage on schema privado to authenticated, service_role;

-- Tablas ---------------------------------------------------------------------

create table public.perfiles (
  id uuid primary key references auth.users (id) on delete cascade,
  nombre text not null
);

create table public.parcelas (
  id uuid primary key default gen_random_uuid(),
  nombre text not null check (length(trim(nombre)) between 1 and 100),
  creado_en timestamptz not null default now()
);

create table public.miembros (
  parcela_id uuid not null references public.parcelas (id) on delete cascade,
  usuario_id uuid not null references public.perfiles (id) on delete cascade,
  rol text not null check (rol in ('propietario', 'colaborador', 'lectura')),
  primary key (parcela_id, usuario_id)
);
create index miembros_usuario on public.miembros (usuario_id);

create table public.labores (
  id uuid primary key,
  parcela_id uuid not null references public.parcelas (id),
  tipo text not null
    check (tipo in ('riego', 'abono', 'tratamiento', 'cosecha', 'gasto', 'tractor', 'otra')),
  fecha date not null,
  nota text not null default '' check (length(nota) <= 5000),
  creado_por uuid references public.perfiles (id) on delete set null,
  creado_en timestamptz not null default now(),
  modificado_en timestamptz not null default now(),
  borrado_en timestamptz,
  unique (id, parcela_id)
);
create index labores_sincronizacion on public.labores (parcela_id, modificado_en, id);

-- El archivo está en el bucket "fotos", en la ruta {parcela_id}/{id}.jpg
create table public.fotos (
  id uuid primary key,
  parcela_id uuid not null references public.parcelas (id),
  labor_id uuid not null,
  creado_por uuid references public.perfiles (id) on delete set null,
  creado_en timestamptz not null default now(),
  modificado_en timestamptz not null default now(),
  borrado_en timestamptz,
  foreign key (labor_id, parcela_id) references public.labores (id, parcela_id)
);
create index fotos_sincronizacion on public.fotos (parcela_id, modificado_en, id);
create index fotos_labor on public.fotos (labor_id);

create table public.historial (
  id bigint generated always as identity primary key,
  parcela_id uuid not null references public.parcelas (id) on delete cascade,
  tabla text not null,
  registro_id uuid not null,
  usuario_id uuid,
  reemplazado_en timestamptz not null default now(),
  anterior jsonb not null
);
create index historial_registro on public.historial (tabla, registro_id);
create index historial_parcela on public.historial (parcela_id);

-- Funciones ------------------------------------------------------------------

-- Parcelas del usuario. "security definer" evita que las reglas de miembros se llamen a sí mismas.
create function privado.mis_parcelas(solo_edicion boolean default false)
returns setof uuid
language sql stable security definer set search_path = ''
as $$
  select parcela_id from public.miembros
  where usuario_id = (select auth.uid())
    and (not solo_edicion or rol in ('propietario', 'colaborador'))
$$;

-- El servidor pone autor y fechas; el móvil no puede falsearlos.
create function privado.sellar_registro()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.creado_por := auth.uid();
    new.creado_en := clock_timestamp();
  else
    if new.parcela_id <> old.parcela_id then
      raise exception 'Un registro no puede cambiar de parcela' using errcode = '23514';
    end if;
    new.creado_por := old.creado_por;
    new.creado_en := old.creado_en;
  end if;
  new.modificado_en := clock_timestamp();
  return new;
end
$$;

create function privado.guardar_historial()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.historial (parcela_id, tabla, registro_id, usuario_id, anterior)
  values (old.parcela_id, tg_table_name, old.id, auth.uid(), to_jsonb(old));
  return null;
end
$$;

create function privado.crear_perfil()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.perfiles (id, nombre)
  values (new.id, coalesce(nullif(trim(new.raw_user_meta_data ->> 'nombre'), ''), 'Sin nombre'));
  return new;
end
$$;

revoke all on all functions in schema privado from public, anon;
grant execute on function privado.mis_parcelas(boolean) to authenticated;

create trigger sellar before insert or update on public.labores
  for each row execute function privado.sellar_registro();
create trigger sellar before insert or update on public.fotos
  for each row execute function privado.sellar_registro();
create trigger historial after update on public.labores
  for each row execute function privado.guardar_historial();
create trigger historial after update on public.fotos
  for each row execute function privado.guardar_historial();
create trigger crear_perfil after insert on auth.users
  for each row execute function privado.crear_perfil();

-- Usuarios que ya existían antes de esta migración.
insert into public.perfiles (id, nombre)
select id, coalesce(nullif(trim(raw_user_meta_data ->> 'nombre'), ''), 'Sin nombre')
from auth.users;

-- Permisos -------------------------------------------------------------------

alter table public.perfiles enable row level security;
alter table public.parcelas enable row level security;
alter table public.miembros enable row level security;
alter table public.labores enable row level security;
alter table public.fotos enable row level security;
alter table public.historial enable row level security;

revoke all on public.perfiles, public.parcelas, public.miembros,
  public.labores, public.fotos, public.historial from anon, authenticated;
grant select on public.perfiles, public.parcelas, public.miembros, public.historial
  to authenticated;
-- Sin DELETE: los borrados se marcan con borrado_en para que lleguen a los demás móviles.
grant select, insert, update on public.labores, public.fotos to authenticated;
grant all on public.perfiles, public.parcelas, public.miembros,
  public.labores, public.fotos, public.historial to service_role;

create policy ver on public.perfiles for select to authenticated
  using (
    id = (select auth.uid())
    or id in (
      select usuario_id from public.miembros
      where parcela_id in (select privado.mis_parcelas())
    )
  );
-- Parcelas y miembros se gestionan con el script crear-parcela, no desde la app.
create policy ver on public.parcelas for select to authenticated
  using (id in (select privado.mis_parcelas()));
create policy ver on public.miembros for select to authenticated
  using (parcela_id in (select privado.mis_parcelas()));
create policy ver on public.historial for select to authenticated
  using (parcela_id in (select privado.mis_parcelas()));

create policy ver on public.labores for select to authenticated
  using (parcela_id in (select privado.mis_parcelas()));
create policy crear on public.labores for insert to authenticated
  with check (parcela_id in (select privado.mis_parcelas(true)));
create policy editar on public.labores for update to authenticated
  using (parcela_id in (select privado.mis_parcelas(true)))
  with check (parcela_id in (select privado.mis_parcelas(true)));

create policy ver on public.fotos for select to authenticated
  using (parcela_id in (select privado.mis_parcelas()));
create policy crear on public.fotos for insert to authenticated
  with check (parcela_id in (select privado.mis_parcelas(true)));
create policy editar on public.fotos for update to authenticated
  using (parcela_id in (select privado.mis_parcelas(true)))
  with check (parcela_id in (select privado.mis_parcelas(true)));

-- Archivos de las fotos --------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fotos', 'fotos', false, 3145728, array['image/jpeg']);

create policy fotos_ver on storage.objects for select to authenticated
  using (
    bucket_id = 'fotos'
    and (storage.foldername(name))[1] in (select p::text from privado.mis_parcelas() p)
  );
create policy fotos_subir on storage.objects for insert to authenticated
  with check (
    bucket_id = 'fotos'
    and (storage.foldername(name))[1] in (select p::text from privado.mis_parcelas(true) p)
  );
