-- =====================================================================
-- Crop Chain — Row Level Security
-- All writes go through the security-definer functions in schema.sql,
-- which check the caller's role and append to the ledger. Clients get
-- SELECT only, scoped per role. anon gets nothing except verify_* RPCs.
-- =====================================================================

alter table public.profiles         enable row level security;
alter table public.app_config       enable row level security;
alter table public.lots             enable row level security;
alter table public.lab_results      enable row level security;
alter table public.consignments     enable row level security;
alter table public.consignment_lots enable row level security;
alter table public.orders           enable row level security;
alter table public.ledger           enable row level security;

revoke all on all tables in schema public from anon;
revoke insert, update, delete, truncate on all tables in schema public from authenticated;
grant select on all tables in schema public to authenticated;
-- newer Supabase projects don't auto-grant tables created in SQL to the API roles
grant usage on schema public to anon, authenticated, service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;

-- profiles: yourself; admins; and trading counterparties' business profiles
create policy profiles_self on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_admin());
create policy profiles_business on public.profiles for select to authenticated
  using (role in ('farmer','exporter') or exists (
    select 1 from public.orders o
    where (o.buyer_id = auth.uid() and o.seller_id = profiles.id)
       or (o.seller_id = auth.uid() and o.buyer_id = profiles.id)));

create policy app_config_read on public.app_config for select to authenticated using (true);

-- lots
create policy lots_farmer on public.lots for select to authenticated
  using (farmer_id = auth.uid() or owner_id = auth.uid());
create policy lots_exporter_market on public.lots for select to authenticated
  using (status = 'listed' and public.my_role() in ('exporter','admin'));
create policy lots_in_visible_consignment on public.lots for select to authenticated
  using (exists (
    select 1 from public.consignment_lots cl join public.consignments c on c.id = cl.consignment_id
    where cl.lot_id = lots.id));  -- consignments RLS decides which consignments are visible
create policy lots_admin on public.lots for select to authenticated using (public.is_admin());

-- lab results follow their lot
create policy lab_results_read on public.lab_results for select to authenticated
  using (exists (select 1 from public.lots l where l.id = lab_results.lot_id));

-- consignments
create policy consignments_exporter on public.consignments for select to authenticated
  using (exporter_id = auth.uid());
create policy consignments_buyer on public.consignments for select to authenticated
  using (buyer_id = auth.uid() or (status = 'listed' and public.my_role() = 'buyer'));
create policy consignments_admin on public.consignments for select to authenticated using (public.is_admin());

create policy consignment_lots_read on public.consignment_lots for select to authenticated
  using (exists (select 1 from public.consignments c where c.id = consignment_lots.consignment_id));

-- orders
create policy orders_party on public.orders for select to authenticated
  using (buyer_id = auth.uid() or seller_id = auth.uid() or public.is_admin());

-- ledger: rows for entities you can already see
create policy ledger_read on public.ledger for select to authenticated
  using (public.is_admin()
      or exists (select 1 from public.lots l where l.code = ledger.entity_code)
      or exists (select 1 from public.consignments c where c.code = ledger.entity_code));
