alter table public.team_bc_ai_comments
  add column additional_sample_urls text[] not null default '{}'::text[],
  add constraint team_bc_ai_comments_additional_sample_urls_check
    check (
      coalesce(array_ndims(additional_sample_urls), 1) = 1
      and not jsonb_path_exists(
        to_jsonb(additional_sample_urls),
        '$[*] ? (@ == null || !(@ like_regex "^https?://[^[:space:]]+$" flag "i"))'
      )
    );

grant insert (additional_sample_urls), update (additional_sample_urls)
  on public.team_bc_ai_comments to authenticated;
