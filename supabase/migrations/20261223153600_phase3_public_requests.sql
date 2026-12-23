insert into public.settings (key, value)
values
  ('request_rate_limit_count', '5'),
  ('request_rate_limit_window_seconds', '600')
on conflict (key) do nothing;

create table public.request_submission_attempts (
  id bigint generated always as identity primary key,
  location_id uuid not null references public.locations(id) on delete cascade,
  ip_hash text not null check (ip_hash ~ '^[0-9a-f]{64}$'),
  attempted_at timestamptz not null default now()
);

create index request_submission_attempts_location_ip_time_idx
  on public.request_submission_attempts(location_id, ip_hash, attempted_at desc);
create index request_submission_attempts_time_idx
  on public.request_submission_attempts(attempted_at);

alter table public.request_submission_attempts enable row level security;
revoke all on public.request_submission_attempts from public, anon, authenticated;

create or replace function public.consume_request_submission_attempt(
  p_location_id uuid,
  p_ip_hash text
)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  attempt_limit integer;
  window_seconds integer;
  attempt_count integer;
begin
  if p_ip_hash is null or p_ip_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'invalid request rate limit key';
  end if;

  select value::integer into attempt_limit
  from public.settings
  where key = 'request_rate_limit_count';

  select value::integer into window_seconds
  from public.settings
  where key = 'request_rate_limit_window_seconds';

  if attempt_limit is null or attempt_limit < 1 or attempt_limit > 100
    or window_seconds is null or window_seconds < 60 or window_seconds > 86400 then
    raise exception 'request rate limit settings are invalid';
  end if;

  if not exists (
    select 1
    from public.locations l
    join public.units u on u.id = l.unit_id
    where l.id = p_location_id
      and l.active = true
      and u.active = true
  ) then
    return 'inactive';
  end if;

  perform pg_advisory_xact_lock(
    hashtextextended(p_location_id::text || ':' || p_ip_hash, 0)
  );

  delete from public.request_submission_attempts
  where attempted_at < now() - interval '24 hours';

  select count(*) into attempt_count
  from public.request_submission_attempts
  where location_id = p_location_id
    and ip_hash = p_ip_hash
    and attempted_at >= now() - make_interval(secs => window_seconds);

  insert into public.request_submission_attempts (location_id, ip_hash)
  values (p_location_id, p_ip_hash);

  if attempt_count >= attempt_limit then
    return 'limited';
  end if;

  return 'allowed';
end;
$$;

revoke all on function public.consume_request_submission_attempt(uuid, text)
  from public, anon, authenticated;
grant execute on function public.consume_request_submission_attempt(uuid, text)
  to service_role;

create or replace function public.submit_public_request(
  p_qr_token text,
  p_category text,
  p_description text,
  p_photo_path text
)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  location_id uuid;
  tracking_token text;
begin
  if p_qr_token is null or p_qr_token !~ '^[0-9a-f]{48}$' then
    return null;
  end if;

  if p_category not in ('cleaning', 'maintenance') then
    raise exception 'invalid request category';
  end if;

  if p_description is null or btrim(p_description) = ''
    or length(btrim(p_description)) > 2000 then
    raise exception 'invalid request description';
  end if;

  select l.id into location_id
  from public.locations l
  join public.units u on u.id = l.unit_id
  where l.qr_token = p_qr_token
    and l.active = true
    and u.active = true
  for key share of l, u;

  if location_id is null then
    return null;
  end if;

  if p_photo_path !~ (
    '^' || location_id::text
      || '/[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.jpg$'
  ) then
    raise exception 'invalid request photo path';
  end if;

  insert into public.requests (location_id, category, description, photo_path)
  values (location_id, p_category, btrim(p_description), p_photo_path)
  returning requests.tracking_token into tracking_token;

  return tracking_token;
end;
$$;

revoke all on function public.submit_public_request(text, text, text, text)
  from public, anon, authenticated;
grant execute on function public.submit_public_request(text, text, text, text)
  to service_role;
