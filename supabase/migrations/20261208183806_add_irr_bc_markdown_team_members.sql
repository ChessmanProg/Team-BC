create table public.team_irr_bc_markdown_members (
  team_key text not null references public.teams(team_key) on delete cascade,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 120),
  position smallint not null check (position > 0),
  primary key (team_key, display_name)
);

alter table public.team_irr_bc_markdown_members enable row level security;
revoke all on public.team_irr_bc_markdown_members from public, anon, authenticated;
grant select on public.team_irr_bc_markdown_members to authenticated;

create policy "Members can read their team's markdown roster"
on public.team_irr_bc_markdown_members for select to authenticated
using (private.has_team_membership(team_key));

alter table public.team_irr_bc_markdowns
  add column team_member_name text,
  add constraint team_irr_bc_markdowns_member_fkey
    foreign key (team_key, team_member_name)
    references public.team_irr_bc_markdown_members (team_key, display_name);

create index team_irr_bc_markdowns_member_idx
  on public.team_irr_bc_markdowns (team_key, team_member_name)
  where team_member_name is not null;

grant insert (team_member_name), update (team_member_name)
  on public.team_irr_bc_markdowns to authenticated;
