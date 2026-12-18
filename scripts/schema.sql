-- ============================================================
-- SUBSCRIPTIONS SELLER - Schema Supabase
-- Ejecutar en una base de datos nueva: Supabase Dashboard > SQL Editor
-- ============================================================

-- 1. Servicios de streaming
create table public.services (
  id         uuid primary key default gen_random_uuid(),
  name       text not null unique,
  created_at timestamptz default now()
);

-- 2. Proveedores de cuentas
create table public.providers (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  phone      text,
  email      text,
  created_at timestamptz default now()
);

-- 3. Cuentas del proveedor (credenciales sensibles)
create table public.accounts (
  id             uuid primary key default gen_random_uuid(),
  service_id     uuid not null references public.services(id) on delete cascade,
  provider_id    uuid references public.providers(id) on delete set null,
  email          text not null,
  password       text not null,
  email_key      text,
  price_provider numeric(8,2),
  creation_date  date,
  cut_date       date,
  is_bad         boolean not null default false,
  created_at     timestamptz default now()
);

-- 4. Perfiles/suscripciones por cliente
create table public.subscriptions (
  id                 uuid primary key default gen_random_uuid(),
  account_id         uuid not null references public.accounts(id) on delete cascade,
  profile_number     smallint,
  pin                text,
  client_name        text,
  phone              text,
  price_client       numeric(8,2),
  start_date         date,
  renewal_date       date,
  metadata           jsonb,
  locked_until       timestamptz,
  locked_by_user_id  uuid,
  created_at         timestamptz default now()
);
-- Reserva temporal de un perfil mientras un usuario lo selecciona en NuevaSubscripcionModal
-- (ver src/app/api/subscriptions/lock/route.ts). locked_until expira a los 5 minutos.

-- 5. Perfil de usuario con rol (extiende auth.users)
create table public.user_profiles (
  id                   uuid primary key references auth.users(id) on delete cascade,
  role                 text not null default 'vendedor' check (role in ('admin', 'vendedor', 'mantenimiento')),
  full_name            text,
  disabled_at          timestamptz,
  must_change_password boolean not null default false
);

-- 6. Columnas dinámicas por servicio
CREATE TABLE public.service_columns (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  service_id uuid NOT NULL REFERENCES public.services(id) ON DELETE CASCADE,
  key        text NOT NULL,
  label      text NOT NULL,
  type       text NOT NULL DEFAULT 'text' CHECK (type IN ('text', 'number', 'date')),
  position   integer NOT NULL DEFAULT 0,
  UNIQUE (service_id, key)
);

-- 7. Registro de cambios en suscripciones
CREATE TABLE public.subscription_change_log (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subscription_id    uuid REFERENCES public.subscriptions(id) ON DELETE SET NULL,
  service_name       text NOT NULL,
  changed_by_user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  changed_by_name    text NOT NULL,
  field_label        text NOT NULL,
  old_value          text,
  new_value          text,
  change_type        text NOT NULL DEFAULT 'update' CHECK (change_type IN ('create', 'update', 'delete')),
  account_email      text,
  client_phone       text,
  profile_number     integer,
  changed_at         timestamptz NOT NULL DEFAULT now()
);

-- 8. Registro de actividad de usuarios
CREATE TABLE public.activity_log (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  connected_at     timestamptz NOT NULL DEFAULT now(),
  last_seen        timestamptz NOT NULL DEFAULT now(),
  disconnected_at  timestamptz
);

-- ============================================================
-- VISTA APLANADA para la grilla (evita JOINs en el frontend)
-- ============================================================
create or replace view public.subscriptions_view as
select
  s.id,
  s.account_id,
  srv.name                                      as service_name,
  a.provider_id,
  p.name                                        as provider_name,
  a.price_provider,
  a.creation_date,
  a.cut_date,
  (a.cut_date - current_date)::int              as days_until_cut,
  a.email_key,
  a.email,
  a.password,
  a.is_bad,
  s.client_name,
  s.phone,
  s.profile_number,
  s.pin,
  s.price_client,
  s.start_date,
  s.renewal_date,
  (s.renewal_date - current_date)::int          as days_remaining,
  s.metadata
from public.subscriptions s
join public.accounts a   on a.id = s.account_id
join public.services srv on srv.id = a.service_id
left join public.providers p on p.id = a.provider_id;

-- ============================================================
-- REALTIME (habilitar postgres_changes para estas tablas)
-- ============================================================
ALTER PUBLICATION supabase_realtime ADD TABLE public.subscriptions;
ALTER PUBLICATION supabase_realtime ADD TABLE public.accounts;

-- ============================================================
-- RLS (Row Level Security)
-- ============================================================
ALTER TABLE public.services                ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.accounts                ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscriptions           ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_profiles           ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.service_columns         ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscription_change_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_log            ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.providers               ENABLE ROW LEVEL SECURITY;

-- Cualquier usuario autenticado puede leer
create policy "Usuarios autenticados pueden leer servicios"
  on public.services for select
  using (auth.role() = 'authenticated');

create policy "Usuarios autenticados pueden leer suscripciones"
  on public.subscriptions for select
  using (auth.role() = 'authenticated');

-- Cualquier usuario autenticado puede leer cuentas (necesario para subscriptions_view)
-- El write sigue restringido a admin mediante la policy de modificación
create policy "Usuarios autenticados pueden leer cuentas"
  on public.accounts for select
  using (auth.role() = 'authenticated');

-- Solo admin puede insertar/editar/eliminar en todas las tablas
create policy "Solo admin puede modificar servicios"
  on public.services for all
  using (
    exists (
      select 1 from public.user_profiles
      where id = auth.uid() and role = 'admin'
    )
  );

create policy "Admin o mantenimiento puede modificar cuentas"
  on public.accounts for all
  using (
    exists (
      select 1 from public.user_profiles
      where id = auth.uid() and role in ('admin', 'mantenimiento')
    )
  );

create policy "Solo admin puede modificar suscripciones"
  on public.subscriptions for all
  using (
    exists (
      select 1 from public.user_profiles
      where id = auth.uid() and role = 'admin'
    )
  );

-- Vendedor puede editar campos no sensibles de subscriptions
create policy "Vendedor puede actualizar cliente y telefono"
  on public.subscriptions for update
  using (auth.role() = 'authenticated')
  with check (auth.role() = 'authenticated');

-- Función auxiliar para verificar admin sin recursión en RLS
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_profiles WHERE id = auth.uid() AND role = 'admin')
$$;

-- Cada usuario puede leer su propio perfil; admin puede leer todos
CREATE POLICY "Usuario o admin puede leer perfil"
  ON public.user_profiles FOR SELECT
  USING (id = auth.uid() OR public.is_admin());

-- providers: lectura para todos, escritura para admin y mantenimiento
CREATE POLICY "Autenticados pueden leer proveedores"
  ON public.providers FOR SELECT USING (auth.role() = 'authenticated');

CREATE POLICY "Admin o mantenimiento puede modificar proveedores"
  ON public.providers FOR ALL
  USING (EXISTS (SELECT 1 FROM public.user_profiles WHERE id = auth.uid() AND role IN ('admin', 'mantenimiento')));

-- service_columns: lectura para todos, escritura solo admin
CREATE POLICY "Usuarios autenticados pueden leer columnas"
  ON public.service_columns FOR SELECT USING (auth.role() = 'authenticated');

CREATE POLICY "Solo admin puede modificar columnas"
  ON public.service_columns FOR ALL
  USING (EXISTS (SELECT 1 FROM public.user_profiles WHERE id = auth.uid() AND role = 'admin'));

-- subscription_change_log: cada usuario ve solo sus cambios; admin ve todos. Inserción para autenticados, borrado solo admin
CREATE POLICY "Usuarios autenticados pueden leer cambios"
  ON public.subscription_change_log FOR SELECT
  USING (changed_by_user_id = auth.uid() OR public.is_admin());

CREATE POLICY "Usuarios autenticados pueden insertar cambios"
  ON public.subscription_change_log FOR INSERT WITH CHECK (auth.role() = 'authenticated');

CREATE POLICY "Solo admin puede borrar cambios"
  ON public.subscription_change_log FOR DELETE
  USING (EXISTS (SELECT 1 FROM public.user_profiles WHERE id = auth.uid() AND role = 'admin'));

-- activity_log: cada usuario maneja sus propios registros; admin lee todos
CREATE POLICY "Usuarios autenticados pueden insertar log"
  ON public.activity_log FOR INSERT
  WITH CHECK (auth.role() = 'authenticated');

CREATE POLICY "Usuarios autenticados pueden actualizar log"
  ON public.activity_log FOR UPDATE
  USING (auth.role() = 'authenticated');

CREATE POLICY "Admin puede leer y borrar todos los logs"
  ON public.activity_log FOR ALL
  USING (public.is_admin());

CREATE POLICY "Usuarios pueden ver sus propios logs"
  ON public.activity_log FOR SELECT
  USING (user_id = auth.uid());

-- ============================================================
-- FUNCIÓN: crear perfil automáticamente al registrar usuario
-- ============================================================
create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.user_profiles (id, role, full_name)
  values (new.id, 'vendedor', new.raw_user_meta_data->>'full_name');
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- ============================================================
-- DATOS INICIALES: servicios de streaming
-- ============================================================
insert into public.services (name) values
  ('Netflix'),
  ('Disney'),
  ('Max'),
  ('AmazonPrime'),
  ('Vix+'),
  ('Paramount'),
  ('Crunchyroll'),
  ('VikiPlus'),
  ('Plex');
