create table if not exists public.team_irr_tips (
  id uuid primary key default gen_random_uuid(),
  team_key text not null references public.teams(team_key) on delete cascade,
  rule_id text not null check (char_length(btrim(rule_id)) between 1 and 80),
  section text not null check (
    section = 'Offensive Rule'
    or section ~ '^Section (0|[1-9]|[12][0-9]|3[0-5])$'
  ),
  hints text not null default '' check (char_length(hints) <= 4000),
  sample_photo_path text,
  posted_by text not null check (char_length(btrim(posted_by)) between 1 and 120),
  created_by uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint team_irr_tips_rule_id_unique unique (team_key, rule_id),
  constraint team_irr_tips_photo_path_check check (
    sample_photo_path is null
    or sample_photo_path ~ ('^' || team_key || '/' || created_by::text || '/irr-tips/[^/]+$')
  )
);

create index if not exists team_irr_tips_team_section_created_idx
  on public.team_irr_tips (team_key, section, created_at desc);

alter table public.team_irr_tips enable row level security;

create policy "Team members can read IRR tips"
  on public.team_irr_tips for select to authenticated
  using (private.has_team_membership(team_key));

create policy "Team members can create IRR tips"
  on public.team_irr_tips for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and private.has_team_membership(team_key)
  );

create policy "Authors can update their IRR tips"
  on public.team_irr_tips for update to authenticated
  using (created_by = (select auth.uid()) and private.has_team_membership(team_key))
  with check (created_by = (select auth.uid()) and private.has_team_membership(team_key));

create policy "Authors can delete their IRR tips"
  on public.team_irr_tips for delete to authenticated
  using (created_by = (select auth.uid()) and private.has_team_membership(team_key));

grant select, insert, update, delete on public.team_irr_tips to authenticated;
