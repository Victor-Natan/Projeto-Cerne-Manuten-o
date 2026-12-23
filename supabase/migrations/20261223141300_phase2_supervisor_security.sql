drop policy if exists "Authenticated users can view units" on public.units;
create policy "Active users can view units"
  on public.units for select
  to authenticated
  using (public.current_profile_role() is not null);

create policy "Supervisors can insert units"
  on public.units for insert
  to authenticated
  with check (public.current_profile_role() = 'supervisor');

create policy "Supervisors can update units"
  on public.units for update
  to authenticated
  using (public.current_profile_role() = 'supervisor')
  with check (public.current_profile_role() = 'supervisor');

drop policy if exists "Authenticated users can view locations" on public.locations;
create policy "Supervisors can view locations"
  on public.locations for select
  to authenticated
  using (public.current_profile_role() = 'supervisor');

create policy "Supervisors can insert locations"
  on public.locations for insert
  to authenticated
  with check (public.current_profile_role() = 'supervisor');

create policy "Supervisors can update locations"
  on public.locations for update
  to authenticated
  using (public.current_profile_role() = 'supervisor')
  with check (public.current_profile_role() = 'supervisor');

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
