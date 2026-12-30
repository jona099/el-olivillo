-- Tareas con repetición, registro de cada vez que se hacen y más detalle en las labores.

alter table public.labores
  add column apero text check (apero in ('arado', 'rotavator', 'fumigadora', 'desbrozadora', 'otro')),
  add column duracion_min integer check (duracion_min between 1 and 100000),
  add column coste numeric(10, 2) check (coste >= 0);

create table public.tareas (
  id uuid primary key,
  parcela_id uuid not null references public.parcelas (id),
  titulo text not null check (length(trim(titulo)) between 1 and 200),
  -- Si tiene tipo, al completarla se apunta una labor de ese tipo.
  tipo text
    check (tipo in ('riego', 'abono', 'tratamiento', 'cosecha', 'gasto', 'tractor', 'otra')),
  zona_id uuid,
  -- Próxima vez que toca.
  fecha date not null,
  -- Primera vez: de aquí se cuentan las repeticiones, para no perder el día 31 al pasar por febrero.
  inicio date not null,
  repetir_cada integer check (repetir_cada between 1 and 1000),
  repetir_unidad text check (repetir_unidad in ('dias', 'semanas', 'meses', 'anos')),
  repetir_desde text not null default 'prevista' check (repetir_desde in ('prevista', 'hecha')),
  nota text not null default '' check (length(nota) <= 5000),
  -- Solo en las que no se repiten.
  hecha_en date,
  creado_por uuid references public.perfiles (id) on delete set null,
  creado_en timestamptz not null default now(),
  modificado_en timestamptz not null default now(),
  borrado_en timestamptz,
  check ((repetir_cada is null) = (repetir_unidad is null)),
  unique (id, parcela_id),
  foreign key (zona_id, parcela_id) references public.zonas (id, parcela_id)
);

create table public.tareas_hechas (
  id uuid primary key,
  parcela_id uuid not null references public.parcelas (id),
  tarea_id uuid not null,
  prevista date not null,
  fecha date not null,
  labor_id uuid,
  creado_por uuid references public.perfiles (id) on delete set null,
  creado_en timestamptz not null default now(),
  modificado_en timestamptz not null default now(),
  borrado_en timestamptz,
  foreign key (tarea_id, parcela_id) references public.tareas (id, parcela_id),
  foreign key (labor_id, parcela_id) references public.labores (id, parcela_id)
);
create index tareas_hechas_tarea on public.tareas_hechas (tarea_id);

-- Mismas reglas que el resto de tablas sincronizadas.
do $$
declare
  t text;
begin
  foreach t in array array['tareas', 'tareas_hechas'] loop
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
