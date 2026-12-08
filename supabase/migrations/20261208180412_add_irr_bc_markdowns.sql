create table public.team_irr_bc_markdowns (
  id uuid primary key default gen_random_uuid(),
  team_key text not null references public.teams(team_key) on delete cascade,
  created_by uuid not null references auth.users(id) on delete cascade,
  review_type text not null check (review_type in ('IRR', 'BC AI')),
  review_date date not null check (isfinite(review_date)),
  description text not null check (char_length(btrim(description)) between 1 and 4000),
  qa_auditor text not null check (char_length(btrim(qa_auditor)) between 1 and 120),
  score_pct numeric not null check (score_pct between 0 and 100),
  stage text check (stage is null or char_length(btrim(stage)) between 1 and 80),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default clock_timestamp()
);

create index team_irr_bc_markdowns_team_date_idx
  on public.team_irr_bc_markdowns (team_key, review_date desc, created_at desc, id);
create index team_irr_bc_markdowns_created_by_idx
  on public.team_irr_bc_markdowns (created_by);

alter table public.team_irr_bc_markdowns enable row level security;
revoke all on public.team_irr_bc_markdowns from public, anon, authenticated;

grant select, delete on public.team_irr_bc_markdowns to authenticated;
grant insert (id, team_key, created_by, review_type, review_date, description, qa_auditor, score_pct, stage),
  update (review_type, review_date, description, qa_auditor, score_pct, stage)
  on public.team_irr_bc_markdowns to authenticated;

create policy "Authors and team leads can read markdowns"
on public.team_irr_bc_markdowns for select to authenticated
using (
  private.has_team_membership(team_key)
  and (
    created_by = (select auth.uid())
    or private.has_team_role(team_key, array['owner', 'admin']::text[])
  )
);

create policy "Members can add their markdowns"
on public.team_irr_bc_markdowns for insert to authenticated
with check (created_by = (select auth.uid()) and private.has_team_membership(team_key));

create policy "Authors can update their markdowns"
on public.team_irr_bc_markdowns for update to authenticated
using (created_by = (select auth.uid()) and private.has_team_membership(team_key))
with check (created_by = (select auth.uid()) and private.has_team_membership(team_key));

create policy "Authors can delete their markdowns"
on public.team_irr_bc_markdowns for delete to authenticated
using (created_by = (select auth.uid()) and private.has_team_membership(team_key));

create function private.touch_team_irr_bc_markdown()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := greatest(clock_timestamp(), old.updated_at + interval '1 microsecond');
  return new;
end;
$$;

revoke all on function private.touch_team_irr_bc_markdown() from public, anon, authenticated;

create trigger touch_team_irr_bc_markdown
before update on public.team_irr_bc_markdowns
for each row execute function private.touch_team_irr_bc_markdown();
