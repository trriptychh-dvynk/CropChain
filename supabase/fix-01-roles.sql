-- Crop Chain fix 01 — run once in the Supabase SQL editor (safe to re-run).
-- 1) Keep profile role / demo flag in sync with app_metadata (set by the service-role script).
create or replace function public.handle_user_meta_update() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update public.profiles set
    role    = case when new.raw_app_meta_data->>'role' in ('farmer','exporter','buyer','admin')
                   then new.raw_app_meta_data->>'role' else role end,
    is_demo = coalesce((new.raw_app_meta_data->>'is_demo')::boolean, is_demo)
  where id = new.id;
  return new;
end $$;
drop trigger if exists on_auth_user_meta_updated on auth.users;
create trigger on_auth_user_meta_updated after update of raw_app_meta_data on auth.users
  for each row execute function public.handle_user_meta_update();
revoke all on function public.handle_user_meta_update() from public, anon, authenticated;

-- 2) Fix the demo accounts already created
update public.profiles p
   set role    = coalesce(nullif(u.raw_app_meta_data->>'role', ''), p.role),
       is_demo = coalesce((u.raw_app_meta_data->>'is_demo')::boolean, p.is_demo)
  from auth.users u
 where u.id = p.id and u.email like 'demo-%@example.com';

-- 3) Newer projects don't auto-grant SQL-created tables to the service role
grant usage on schema public to anon, authenticated, service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;

-- 4) Load the demo data (15 FPOs, 47 lots, 4 consignments)
select public.reset_demo();
