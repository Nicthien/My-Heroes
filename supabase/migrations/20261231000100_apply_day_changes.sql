-- End of the day: every change is saved together, or none is.
-- Each change is {"table": ..., "row": {"id": ..., <column>: <new value>}}; the
-- other columns keep their value. Returns false when the day already advanced.
create or replace function public.apply_day_changes(p_game_id uuid, p_turn_number integer, p_changes jsonb)
returns boolean
language plpgsql
set search_path = public
as $$
declare
  v_change jsonb;
  v_table text;
  v_columns text;
begin
  perform 1 from public.games where id = p_game_id and turn_number = p_turn_number for update;
  if not found then
    return false;
  end if;

  for v_change in select value from jsonb_array_elements(p_changes) loop
    v_table := v_change ->> 'table';
    if v_table is null or v_table not in (
      'games', 'game_players', 'heroes', 'armies', 'towns',
      'resource_buildings', 'gates', 'gate_stacks', 'neutral_army_stacks'
    ) then
      raise exception 'apply_day_changes: unexpected table %', v_table;
    end if;

    select string_agg(format('%1$I = r.%1$I', key), ', ')
      into v_columns
      from jsonb_object_keys(v_change -> 'row') as key
      where key <> 'id';

    execute format(
      'update public.%1$I t set %2$s from jsonb_populate_record(null::public.%1$I, $1) r where t.id = r.id',
      v_table, v_columns
    ) using v_change -> 'row';
  end loop;

  return true;
end;
$$;

revoke all on function public.apply_day_changes(uuid, integer, jsonb) from public, anon, authenticated;
grant execute on function public.apply_day_changes(uuid, integer, jsonb) to service_role;

notify pgrst, 'reload schema';
