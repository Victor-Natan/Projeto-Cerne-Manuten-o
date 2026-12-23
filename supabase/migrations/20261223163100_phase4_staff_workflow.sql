create or replace function public.mark_on_site(p_request_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  updated_id uuid;
begin
  if auth.uid() is null then
    raise exception 'authentication required';
  end if;

  update public.requests r
  set
    status = 'on_site',
    on_site_at = now()
  where r.id = p_request_id
    and r.assigned_to = auth.uid()
    and r.status = 'accepted'
    and exists (
      select 1
      from public.profiles p
      where p.id = auth.uid()
        and p.active = true
    )
  returning r.id into updated_id;

  return updated_id;
end;
$$;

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
    on_site_at = null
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

create or replace function public.complete_request(
  p_request_id uuid,
  p_result_description text,
  p_result_photo_path text
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  completed_id uuid;
begin
  if auth.uid() is null then
    raise exception 'authentication required';
  end if;

  if p_result_description is null or btrim(p_result_description) = ''
    or length(btrim(p_result_description)) > 2000 then
    raise exception 'result description is required and must be at most 2000 characters';
  end if;

  if p_result_photo_path is null or p_result_photo_path !~ (
    '^resultados/' || p_request_id::text
      || '/[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.jpg$'
  ) then
    raise exception 'result photo must be stored in this request''s results folder';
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
    and exists (
      select 1
      from public.profiles p
      where p.id = auth.uid()
        and p.active = true
    )
  returning r.id into completed_id;

  return completed_id;
end;
$$;

revoke all on function public.mark_on_site(uuid) from public;
grant execute on function public.mark_on_site(uuid) to authenticated;
revoke all on function public.release_request(uuid) from public;
grant execute on function public.release_request(uuid) to authenticated;
revoke all on function public.complete_request(uuid, text, text) from public;
grant execute on function public.complete_request(uuid, text, text) to authenticated;
