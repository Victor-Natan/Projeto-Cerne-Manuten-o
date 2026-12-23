alter table public.requests
  add column pending_since timestamptz not null default now(),
  add column supervisor_alerted_at timestamptz;

create index requests_pending_alert_scan_idx
  on public.requests(pending_since)
  where status = 'pending' and supervisor_alerted_at is null;

create or replace function public.release_request(p_request_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  released_id uuid;
begin
  if auth.uid() is null then
    raise exception 'authentication required';
  end if;

  update public.requests r
  set
    status = 'pending',
    assigned_to = null,
    accepted_at = null,
    on_site_at = null,
    pending_since = now(),
    supervisor_alerted_at = null
  where r.id = p_request_id
    and r.assigned_to = auth.uid()
    and r.status in ('accepted', 'on_site')
    and exists (
      select 1
      from public.profiles p
      where p.id = auth.uid()
        and p.active = true
    )
  returning r.id into released_id;

  return released_id;
end;
$$;

create or replace function public.claim_overdue_request_alerts()
returns table(request_id uuid)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  alert_minutes integer;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'service role required';
  end if;

  select value::integer into alert_minutes
  from public.settings
  where key = 'request_accept_alert_minutes';

  if alert_minutes is null or alert_minutes < 1 or alert_minutes > 1440 then
    raise exception 'request accept alert setting is invalid';
  end if;

  return query
  with overdue as (
    select r.id
    from public.requests r
    where r.status = 'pending'
      and r.supervisor_alerted_at is null
      and r.pending_since <= now() - make_interval(mins => alert_minutes)
    order by r.pending_since, r.id
    for update skip locked
    limit 100
  )
  update public.requests r
  set supervisor_alerted_at = now()
  from overdue
  where r.id = overdue.id
    and r.status = 'pending'
    and r.supervisor_alerted_at is null
  returning r.id;
end;
$$;

revoke all on function public.claim_overdue_request_alerts() from public, anon, authenticated;
grant execute on function public.claim_overdue_request_alerts() to service_role;
