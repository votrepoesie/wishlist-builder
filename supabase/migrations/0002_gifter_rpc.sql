-- Gifter-facing RPCs. SECURITY DEFINER so anon visitors can read a shared list
-- and manage claims without any direct table access. The spoiler guard lives
-- here: when the caller is the list owner, claim data is never returned.

create or replace function public.get_public_list(p_share_id text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_list public.lists;
  v_is_owner boolean;
begin
  select * into v_list from public.lists where share_id = p_share_id;
  if not found then
    return null;
  end if;

  v_is_owner := (select auth.uid()) is not null and (select auth.uid()) = v_list.owner_id;

  return jsonb_build_object(
    'id', v_list.id,
    'title', v_list.title,
    'note', v_list.note,
    'is_owner', v_is_owner,
    'items', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', i.id,
          'title', i.title,
          'url', i.url,
          'image_url', i.image_url,
          'price_text', i.price_text,
          'notes', i.notes,
          'priority', i.priority,
          'archived', i.archived_at is not null,
          'claim', case
            when v_is_owner or c.id is null then null
            else jsonb_build_object(
              'id', c.id,
              'gifter_name', c.gifter_name,
              'purchased', c.purchased
            )
          end
        )
        order by i.position
      )
      from public.items i
      left join public.claims c on c.item_id = i.id
      where i.list_id = v_list.id
        -- archived items only stay visible to gifters who already claimed them
        and (i.archived_at is null or (not v_is_owner and c.id is not null))
    ), '[]'::jsonb)
  );
end;
$$;

create or replace function public.claim_item(p_item_id uuid, p_gifter_name text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_owner uuid;
  v_token text;
  v_claim_id uuid;
  v_name text := btrim(p_gifter_name);
begin
  if v_name is null or char_length(v_name) = 0 or char_length(v_name) > 60 then
    return jsonb_build_object('error', 'invalid_name');
  end if;

  select l.owner_id into v_owner
  from public.items i join public.lists l on l.id = i.list_id
  where i.id = p_item_id and i.archived_at is null;

  if not found then
    return jsonb_build_object('error', 'not_found');
  end if;

  if (select auth.uid()) = v_owner then
    return jsonb_build_object('error', 'owner');
  end if;

  v_token := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');

  begin
    insert into public.claims (item_id, gifter_name, token_hash)
    values (p_item_id, v_name, encode(sha256(convert_to(v_token, 'UTF8')), 'hex'))
    returning id into v_claim_id;
  exception when unique_violation then
    return jsonb_build_object('error', 'taken');
  end;

  return jsonb_build_object('claim_id', v_claim_id, 'token', v_token);
end;
$$;

create or replace function public.release_claim(p_claim_id uuid, p_token text)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  delete from public.claims
  where id = p_claim_id
    and token_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex');
  return found;
end;
$$;

create or replace function public.set_claim_purchased(p_claim_id uuid, p_token text, p_purchased boolean)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  update public.claims
  set purchased = p_purchased
  where id = p_claim_id
    and token_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex');
  return found;
end;
$$;

revoke all on function public.get_public_list(text) from public;
revoke all on function public.claim_item(uuid, text) from public;
revoke all on function public.release_claim(uuid, text) from public;
revoke all on function public.set_claim_purchased(uuid, text, boolean) from public;
revoke all on function public.gen_share_id() from public, anon;
grant execute on function public.gen_share_id() to authenticated;

grant execute on function public.get_public_list(text) to anon, authenticated;
grant execute on function public.claim_item(uuid, text) to anon, authenticated;
grant execute on function public.release_claim(uuid, text) to anon, authenticated;
grant execute on function public.set_claim_purchased(uuid, text, boolean) to anon, authenticated;
