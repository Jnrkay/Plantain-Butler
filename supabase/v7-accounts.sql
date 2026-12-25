-- =====================================================================
-- v7 — deleting an account, and permission before Claude reads anything
-- Only adds one function and replaces another. Safe to run more than once.
-- Changes no saved data when it is run.
-- =====================================================================

-- Deletes the person who calls it. A household other people use stays with them: it is handed
-- to someone still in it before the account goes, because households leave with their creator.
create or replace function public.delete_account() returns json
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); h record; heir uuid; kept int := 0;
begin
  if me is null then raise exception 'not signed in'; end if;
  for h in
    select x.id, x.created_by from public.households x
    where x.created_by = me or exists (select 1 from public.household_members m where m.household_id = x.id and m.user_id = me)
    order by x.id for update
  loop
    heir := null;
    select m.user_id into heir from public.household_members m
      where m.household_id = h.id and m.user_id <> me
      order by (m.role = 'owner') desc, m.created_at, m.user_id limit 1;
    if heir is null then
      delete from public.households where id = h.id;
    else
      kept := kept + 1;
      if h.created_by = me then
        update public.households set created_by = heir, profile = profile - 'name' where id = h.id;
      end if;
      if not exists (select 1 from public.household_members m where m.household_id = h.id and m.user_id <> me and m.role = 'owner') then
        update public.household_members set role = 'owner' where household_id = h.id and user_id = heir;
      end if;
    end if;
  end loop;
  -- Chats, memories, Review, the private link, settings and usage leave with the account.
  -- What was logged in a shared household stays, without the name.
  delete from auth.users where id = me;
  return json_build_object('status', 'ok', 'kept', kept);
end $$;
revoke all on function public.delete_account() from public, anon;
grant execute on function public.delete_account() to authenticated;

-- As before, and now 'ask' is only true for someone who has allowed Claude
create or replace function public.open_text_link(p_token text, p_hash text, p_ask boolean default false) returns jsonb
language plpgsql security definer set search_path = public as $$
declare l public.text_links; meta jsonb; allowed boolean;
begin
  update public.text_links set
      texts = case when day = current_date then texts + (case when p_ask then 0 else 1 end) else 1 end,
      asks  = case when day = current_date then asks else 0 end + (case when p_ask then 1 else 0 end),
      day = current_date, last_at = now()
    where token_hash = encode(sha256(convert_to(coalesce(p_token, ''), 'UTF8')), 'hex') returning * into l;
  if l.user_id is null then return jsonb_build_object('ok', false); end if;
  select raw_user_meta_data into meta from auth.users where id = l.user_id;
  allowed := coalesce(meta->>'claude', '') = 'true';
  return jsonb_build_object('ok', true, 'name', coalesce(meta->>'name', ''), 'busy', l.texts > 300, 'ask', allowed and l.asks <= 40, 'claude', allowed,
    'seen', exists (select 1 from public.inbox where user_id = l.user_id and hash = p_hash));
end $$;
revoke all on function public.open_text_link(text, text, boolean) from public, anon;
grant execute on function public.open_text_link(text, text, boolean) to anon, authenticated;
