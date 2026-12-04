create table public.team_bc_ai_comments (
  id uuid primary key default gen_random_uuid(),
  team_key text not null references public.teams(team_key) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 100),
  category text not null default 'General',
  comment_text text not null check (char_length(btrim(comment_text)) between 1 and 3000),
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create index team_bc_ai_comments_team_created_idx
  on public.team_bc_ai_comments (team_key, created_at desc);

create index team_bc_ai_comments_created_by_idx
  on public.team_bc_ai_comments (created_by);

alter table public.team_bc_ai_comments enable row level security;
revoke all privileges on public.team_bc_ai_comments from public, anon, authenticated;
grant select, insert, delete on public.team_bc_ai_comments to authenticated;
grant update (title, category, comment_text) on public.team_bc_ai_comments to authenticated;

create policy "Team members can read BC AI comments"
on public.team_bc_ai_comments for select to authenticated
using (private.has_team_membership(team_key));

create policy "Team members can add BC AI comments"
on public.team_bc_ai_comments for insert to authenticated
with check (created_by = (select auth.uid()) and private.has_team_membership(team_key));

create policy "Authors can update their BC AI comments"
on public.team_bc_ai_comments for update to authenticated
using (created_by = (select auth.uid()) and private.has_team_membership(team_key))
with check (created_by = (select auth.uid()) and private.has_team_membership(team_key));

create policy "Authors can delete their BC AI comments"
on public.team_bc_ai_comments for delete to authenticated
using (created_by = (select auth.uid()) and private.has_team_membership(team_key));
