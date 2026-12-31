-- Every row belongs to one account, and only that account can see or change it.

create policy own_select on deceng_kas.profiles for select to authenticated using (id = (select auth.uid()));
create policy own_insert on deceng_kas.profiles for insert to authenticated
  with check (id = (select auth.uid()) and email is not distinct from ((select auth.jwt()) ->> 'email'));
create policy own_update on deceng_kas.profiles for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy own_remove on deceng_kas.profiles for delete to authenticated using (id = (select auth.uid()));

grant usage on schema deceng_kas to authenticated;
revoke all on all functions in schema deceng_kas from public, anon, authenticated;
grant select, delete, insert (id, email, full_name), update (full_name) on deceng_kas.profiles to authenticated;

-- The Data API of Supabase serves the public schema. The views are the door to the schema behind it. They run with the rights of whoever asks,
-- so the policies decide, and no project setting has to change.
create view public.deceng_kas_profiles with (security_invoker = true) as select id, email, full_name, created_at from deceng_kas.profiles;
revoke all on public.deceng_kas_profiles from public, anon, authenticated;
grant select, delete, insert (id, email, full_name), update (full_name) on public.deceng_kas_profiles to authenticated;

do $$
declare
  name text;
  door text;
begin
  for name, door in select * from (values ('wallets', 'wallets'), ('transactions', 'transactions'), ('budgets', 'budgets'), ('recurring_bills', 'bills'), ('savings_goals', 'goals'), ('plan', 'plan')) as doors (name, door) loop
    execute format('create policy own_select on deceng_kas.%I for select to authenticated using (owner_id = (select auth.uid()))', name);
    execute format('create policy own_insert on deceng_kas.%I for insert to authenticated with check (owner_id = (select auth.uid()))', name);
    execute format('create policy own_update on deceng_kas.%I for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()))', name);
    execute format('create policy own_remove on deceng_kas.%I for delete to authenticated using (owner_id = (select auth.uid()))', name);
    execute format('grant select, delete, insert, update on deceng_kas.%I to authenticated', name);
    execute format('create view public.%I with (security_invoker = true) as select * from deceng_kas.%I', 'deceng_kas_' || door, name);
    execute format('revoke all on public.%I from public, anon, authenticated', 'deceng_kas_' || door);
    execute format('grant select, delete, insert, update on public.%I to authenticated', 'deceng_kas_' || door);
  end loop;
end $$;
