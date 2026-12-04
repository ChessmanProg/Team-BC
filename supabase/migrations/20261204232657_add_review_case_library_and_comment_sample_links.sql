alter table public.team_bc_ai_comments
  add column sample_url text
  check (sample_url is null or sample_url ~* '^https?://[^[:space:]]+$');

grant update (sample_url) on public.team_bc_ai_comments to authenticated;

create table public.team_bc_ai_review_cases (
  id uuid primary key default gen_random_uuid(),
  team_key text not null references public.teams(team_key) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  category text not null check (category in (
    'General', 'Allowed Variation', 'Misspelling', 'Different Brand', 'Walmart Brand', 'PCB Unrelated'
  )),
  case_details text not null check (char_length(btrim(case_details)) between 1 and 4000),
  reason text not null check (char_length(btrim(reason)) between 1 and 3000),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index team_bc_ai_review_cases_team_created_idx
  on public.team_bc_ai_review_cases (team_key, created_at desc);

create index team_bc_ai_review_cases_author_idx
  on public.team_bc_ai_review_cases (created_by);

alter table public.team_bc_ai_review_cases enable row level security;
revoke all privileges on public.team_bc_ai_review_cases from public, anon, authenticated;
grant select, delete on public.team_bc_ai_review_cases to authenticated;
grant insert (team_key, title, category, case_details, reason, created_by)
  on public.team_bc_ai_review_cases to authenticated;
grant update (title, category, case_details, reason)
  on public.team_bc_ai_review_cases to authenticated;

create policy "Team members can read their review cases"
on public.team_bc_ai_review_cases for select to authenticated
using (private.has_team_membership(team_key));

create policy "Team managers can add review cases"
on public.team_bc_ai_review_cases for insert to authenticated
with check (
  created_by = (select auth.uid())
  and private.has_team_role(team_key, array['owner', 'admin']::text[])
);

create policy "Team managers can update review cases"
on public.team_bc_ai_review_cases for update to authenticated
using (private.has_team_role(team_key, array['owner', 'admin']::text[]))
with check (private.has_team_role(team_key, array['owner', 'admin']::text[]));

create policy "Team managers can delete review cases"
on public.team_bc_ai_review_cases for delete to authenticated
using (private.has_team_role(team_key, array['owner', 'admin']::text[]));
