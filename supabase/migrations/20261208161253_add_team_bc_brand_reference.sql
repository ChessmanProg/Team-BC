create table public.team_bc_brand_references (
  id uuid primary key default gen_random_uuid(),
  team_key text not null references public.teams(team_key) on delete cascade,
  brand_name text not null check (brand_name = btrim(brand_name) and char_length(brand_name) between 1 and 120),
  product_category text not null check (product_category = btrim(product_category) and char_length(product_category) between 1 and 80),
  official_url text not null check (
    char_length(official_url) <= 2048 and official_url ~* '^https?://[^[:space:]/?#@]+([/?#][^[:space:]]*)?$'
  ),
  verified_at timestamptz not null default clock_timestamp(),
  unique (team_key, id, verified_at)
);

create unique index team_bc_brand_references_identity_idx
  on public.team_bc_brand_references (team_key, lower(brand_name), lower(product_category), md5(official_url));

create table public.team_bc_brand_link_reports (
  team_key text not null,
  brand_id uuid not null,
  verified_at timestamptz not null,
  primary key (team_key, brand_id, verified_at),
  foreign key (team_key, brand_id, verified_at) references public.team_bc_brand_references (team_key, id, verified_at) on delete cascade
);

alter table public.team_bc_brand_references enable row level security;
alter table public.team_bc_brand_link_reports enable row level security;

revoke all on public.team_bc_brand_references, public.team_bc_brand_link_reports from public, anon, authenticated;
grant select, delete on public.team_bc_brand_references, public.team_bc_brand_link_reports to authenticated;
grant insert (team_key, brand_name, product_category, official_url),
  update (brand_name, product_category, official_url) on public.team_bc_brand_references to authenticated;
grant insert (team_key, brand_id, verified_at) on public.team_bc_brand_link_reports to authenticated;

create policy "Members can read their brand references"
on public.team_bc_brand_references for select to authenticated
using (private.has_team_membership(team_key));

create policy "Managers can add brand references"
on public.team_bc_brand_references for insert to authenticated
with check (private.has_team_role(team_key, array['owner', 'admin']::text[]));

create policy "Managers can verify brand references"
on public.team_bc_brand_references for update to authenticated
using (private.has_team_role(team_key, array['owner', 'admin']::text[]))
with check (private.has_team_role(team_key, array['owner', 'admin']::text[]));

create policy "Managers can delete brand references"
on public.team_bc_brand_references for delete to authenticated
using (private.has_team_role(team_key, array['owner', 'admin']::text[]));

create policy "Members can read their brand link reports"
on public.team_bc_brand_link_reports for select to authenticated
using (private.has_team_membership(team_key));

create policy "Members can flag links for their team"
on public.team_bc_brand_link_reports for insert to authenticated
with check (private.has_team_membership(team_key));

create policy "Managers can clear brand link reports"
on public.team_bc_brand_link_reports for delete to authenticated
using (private.has_team_role(team_key, array['owner', 'admin']::text[]));

create function private.verify_team_bc_brand_reference()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  delete from public.team_bc_brand_link_reports
  where team_key = old.team_key and brand_id = old.id and verified_at = old.verified_at;
  new.verified_at := clock_timestamp();
  return new;
end;
$$;

revoke all on function private.verify_team_bc_brand_reference() from public, anon, authenticated;

create trigger verify_team_bc_brand_reference
before update of brand_name, product_category, official_url on public.team_bc_brand_references
for each row execute function private.verify_team_bc_brand_reference();
