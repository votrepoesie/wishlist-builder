-- Background treatment for product photos, computed server-side when an item
-- is saved: '#rrggbb' (solid edge color) or 'photo' (busy edges → fill tile).
alter table public.items
  add column image_bg text check (image_bg ~ '^(#[0-9a-f]{6}|photo)$');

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
          'image_bg', i.image_bg,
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
