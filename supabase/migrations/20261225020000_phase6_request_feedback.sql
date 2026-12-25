create table public.request_feedback (
  request_id uuid primary key references public.requests(id) on delete cascade,
  rating numeric not null
    check (
      rating >= 0
      and rating <= 5
      and rating * 10 = trunc(rating * 10)
    ),
  reason text not null
    check (char_length(btrim(reason)) between 1 and 1000),
  created_at timestamptz not null default now()
);

alter table public.request_feedback enable row level security;

revoke all on public.request_feedback from public, anon, authenticated;
grant select on public.request_feedback to authenticated;

create policy "Active supervisors can view request feedback"
  on public.request_feedback for select
  to authenticated
  using (public.current_profile_role() = 'supervisor');

create or replace function public.submit_request_feedback(
  p_tracking_token text,
  p_rating numeric,
  p_reason text
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  target_request_id uuid;
begin
  if coalesce(auth.role(), '') <> 'service_role' then
    raise exception 'service role required';
  end if;

  if p_tracking_token is null or p_tracking_token !~ '^[0-9a-f]{48}$' then
    raise exception 'invalid tracking token';
  end if;

  if p_rating is null or p_rating < 0 or p_rating > 5
    or p_rating * 10 <> trunc(p_rating * 10) then
    raise exception 'rating must be between 0 and 5 with at most one decimal place';
  end if;

  if p_reason is null or char_length(btrim(p_reason)) not between 1 and 1000 then
    raise exception 'feedback reason is required and must be at most 1000 characters';
  end if;

  select r.id into target_request_id
  from public.requests r
  where r.tracking_token = p_tracking_token
    and r.status = 'completed';

  if target_request_id is null then
    return null;
  end if;

  insert into public.request_feedback (request_id, rating, reason)
  values (target_request_id, p_rating, btrim(p_reason));

  return target_request_id;
end;
$$;

revoke all on function public.submit_request_feedback(text, numeric, text)
  from public, anon, authenticated;
grant execute on function public.submit_request_feedback(text, numeric, text)
  to service_role;
