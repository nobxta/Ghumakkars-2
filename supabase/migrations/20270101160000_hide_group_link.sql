-- RUN ONLY AFTER THE NEW CODE IS LIVE. The old trip pages ask for every column and would stop opening.
--
-- The WhatsApp group link is private, but every visitor could read it from trips.
-- After this, only the server (service role) can. Everyone else is given the other columns one by one.
--
-- A new column on trips must be given to them too:
--   grant select (new_column) on public.trips to anon, authenticated;
-- and added to TRIP_COLUMNS in lib/trip-columns.ts.

do $$
declare
  readable text;
begin
  select string_agg(quote_ident(column_name), ', ') into readable
  from information_schema.columns
  where table_schema = 'public' and table_name = 'trips' and column_name <> 'whatsapp_group_link';

  revoke select on public.trips from anon, authenticated;
  execute format('grant select (%s) on public.trips to anon, authenticated', readable);
end $$;
