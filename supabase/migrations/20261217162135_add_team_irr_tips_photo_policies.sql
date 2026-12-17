create policy "IRR tips team members can upload sample photos"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'bc-ai-photos'
  and (storage.foldername(name))[3] = 'irr-tips'
  and exists (
    select 1 from public.team_memberships tm
    where tm.user_id = (select auth.uid())
      and tm.team_key = (storage.foldername(name))[1]
      and (storage.foldername(name))[2] = (select auth.uid())::text
  )
);

create policy "IRR tips team members can view sample photos"
on storage.objects for select to authenticated
using (
  bucket_id = 'bc-ai-photos'
  and (storage.foldername(name))[3] = 'irr-tips'
  and exists (
    select 1 from public.team_memberships tm
    where tm.user_id = (select auth.uid())
      and tm.team_key = (storage.foldername(name))[1]
  )
);

create policy "IRR tips owners can delete sample photos"
on storage.objects for delete to authenticated
using (
  bucket_id = 'bc-ai-photos'
  and (storage.foldername(name))[3] = 'irr-tips'
  and owner_id = (select auth.uid())::text
  and exists (
    select 1 from public.team_memberships tm
    where tm.user_id = (select auth.uid())
      and tm.team_key = (storage.foldername(name))[1]
  )
);
