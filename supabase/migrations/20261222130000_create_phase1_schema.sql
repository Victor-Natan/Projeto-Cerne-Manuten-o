create extension if not exists pgcrypto;

create table public.units (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  active boolean not null default true,
  unique (name)
);

create table public.locations (
  id uuid primary key default gen_random_uuid(),
  unit_id uuid not null references public.units(id) on delete restrict,
  name text not null,
  qr_token text not null unique default encode(gen_random_bytes(24), 'hex'),
  active boolean not null default true
);

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null,
  role text not null check (role in ('cleaning', 'maintenance', 'supervisor')),
  active boolean not null default true
);

create table public.requests (
  id uuid primary key default gen_random_uuid(),
  location_id uuid not null references public.locations(id) on delete restrict,
  category text not null check (category in ('cleaning', 'maintenance')),
  description text not null,
  photo_path text not null,
  status text not null default 'pending'
    check (status in ('pending', 'accepted', 'on_site', 'completed', 'cancelled')),
  tracking_token text not null unique default encode(gen_random_bytes(24), 'hex'),
  assigned_to uuid references public.profiles(id),
  result_description text,
  result_photo_path text,
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  on_site_at timestamptz,
  completed_at timestamptz,
  cancelled_at timestamptz,
  constraint completed_request_requires_result
    check (
      status <> 'completed'
      or (result_description is not null and btrim(result_description) <> ''
        and result_photo_path is not null and btrim(result_photo_path) <> '')
    )
);

create index requests_status_category_idx
  on public.requests(status, category);
create index requests_location_id_idx
  on public.requests(location_id);
create index requests_assigned_to_idx
  on public.requests(assigned_to);

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  endpoint text not null,
  keys jsonb not null,
  unique (endpoint)
);

create table public.settings (
  key text primary key,
  value text not null
);

insert into public.settings (key, value)
values ('request_accept_alert_minutes', '15');

insert into storage.buckets (id, name, public)
values ('request-photos', 'request-photos', false)
on conflict (id) do update set public = excluded.public;

create or replace function public.current_profile_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select role
  from public.profiles
  where id = auth.uid() and active = true
$$;

create or replace function public.accept_request(p_request_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  accepted_id uuid;
  actor_role text;
begin
  if auth.uid() is null then
    raise exception 'authentication required';
  end if;

  select role into actor_role
  from public.profiles
  where id = auth.uid() and active = true;

  if actor_role is null then
    raise exception 'active profile required';
  end if;

  update public.requests r
  set
    status = 'accepted',
    assigned_to = auth.uid(),
    accepted_at = now()
  where r.id = p_request_id
    and r.status = 'pending'
    and (
      actor_role = 'supervisor'
      or actor_role = r.category
    )
  returning r.id into accepted_id;

  return accepted_id;
end;
$$;

create or replace function public.complete_request(
  p_request_id uuid,
  p_result_description text,
  p_result_photo_path text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  completed_id uuid;
begin
  if auth.uid() is null then
    raise exception 'authentication required';
  end if;

  if p_result_description is null or btrim(p_result_description) = '' then
    raise exception 'result description is required';
  end if;

  if p_result_photo_path is null or btrim(p_result_photo_path) = '' then
    raise exception 'result photo is required';
  end if;

  update public.requests r
  set
    status = 'completed',
    result_description = btrim(p_result_description),
    result_photo_path = p_result_photo_path,
    completed_at = now()
  where r.id = p_request_id
    and r.assigned_to = auth.uid()
    and r.status in ('accepted', 'on_site')
  returning r.id into completed_id;

  return completed_id;
end;
$$;

revoke all on function public.accept_request(uuid) from public;
grant execute on function public.accept_request(uuid) to authenticated;
revoke all on function public.complete_request(uuid, text, text) from public;
grant execute on function public.complete_request(uuid, text, text) to authenticated;

alter table public.units enable row level security;
alter table public.locations enable row level security;
alter table public.profiles enable row level security;
alter table public.requests enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.settings enable row level security;

create policy "Authenticated users can view units"
  on public.units for select
  to authenticated
  using (true);

create policy "Authenticated users can view locations"
  on public.locations for select
  to authenticated
  using (true);

create policy "Users can view their own profile"
  on public.profiles for select
  to authenticated
  using (
    id = auth.uid()
    or public.current_profile_role() = 'supervisor'
  );

create policy "Supervisors can insert profiles"
  on public.profiles for insert
  to authenticated
  with check (public.current_profile_role() = 'supervisor');

create policy "Supervisors can update profiles"
  on public.profiles for update
  to authenticated
  using (public.current_profile_role() = 'supervisor')
  with check (public.current_profile_role() = 'supervisor');

create policy "Staff and supervisors can view eligible requests"
  on public.requests for select
  to authenticated
  using (
    public.current_profile_role() = 'supervisor'
    or (
      public.current_profile_role() = category
      and (status = 'pending' or assigned_to = auth.uid())
    )
  );

create policy "Users can view their own push subscriptions"
  on public.push_subscriptions for select
  to authenticated
  using (
    profile_id = auth.uid()
    or public.current_profile_role() = 'supervisor'
  );

create policy "Users can manage their own push subscriptions"
  on public.push_subscriptions for all
  to authenticated
  using (profile_id = auth.uid())
  with check (profile_id = auth.uid());

create policy "Supervisors can read settings"
  on public.settings for select
  to authenticated
  using (public.current_profile_role() = 'supervisor');

create policy "Supervisors can manage settings"
  on public.settings for all
  to authenticated
  using (public.current_profile_role() = 'supervisor')
  with check (public.current_profile_role() = 'supervisor');

alter publication supabase_realtime add table public.requests;
