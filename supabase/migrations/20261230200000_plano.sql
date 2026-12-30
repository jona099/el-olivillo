-- Plano: recintos (contorno de la finca) y zonas, y a qué zona pertenece cada labor.

-- Sin referencia: el perímetro real, dibujado a mano. Con referencia: una parcela del Catastro.
create table public.recintos (
  id uuid primary key,
  parcela_id uuid not null references public.parcelas (id),
  referencia text check (referencia ~ '^[0-9A-Z]{14}$'),
  superficie_m2 numeric not null check (superficie_m2 > 0),
  geometria jsonb not null
    check (geometria ->> 'type' in ('Polygon', 'MultiPolygon') and length(geometria::text) < 200000),
  creado_por uuid references public.perfiles (id) on delete set null,
  creado_en timestamptz not null default now(),
  modificado_en timestamptz not null default now(),
  borrado_en timestamptz
);

create table public.zonas (
  id uuid primary key,
  parcela_id uuid not null references public.parcelas (id),
  nombre text not null check (length(trim(nombre)) between 1 and 100),
  tipo text not null
    check (tipo in ('olivar', 'frutales', 'nogales', 'huerta', 'vina', 'cereal', 'seto', 'caseta', 'otra')),
  superficie_m2 numeric not null check (superficie_m2 > 0),
  geometria jsonb not null
    check (geometria ->> 'type' in ('Polygon', 'MultiPolygon') and length(geometria::text) < 200000),
  cultivo text not null default '' check (length(cultivo) <= 100),
  variedad text not null default '' check (length(variedad) <= 100),
  arboles integer check (arboles between 0 and 1000000),
  marco text not null default '' check (length(marco) <= 50),
  ano_plantacion integer check (ano_plantacion between 1000 and 2200),
  nota text not null default '' check (length(nota) <= 5000),
  creado_por uuid references public.perfiles (id) on delete set null,
  creado_en timestamptz not null default now(),
  modificado_en timestamptz not null default now(),
  borrado_en timestamptz,
  unique (id, parcela_id)
);

alter table public.labores add column zona_id uuid;
alter table public.labores add foreign key (zona_id, parcela_id)
  references public.zonas (id, parcela_id);
create index labores_zona on public.labores (zona_id);

-- Mismas reglas que labores y fotos.
do $$
declare
  t text;
begin
  foreach t in array array['recintos', 'zonas'] loop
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
  end loop;
end
$$;
