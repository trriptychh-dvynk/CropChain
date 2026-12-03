-- =====================================================================
-- Crop Chain — ONE-PASTE SETUP for the Supabase SQL editor
-- Generated from schema.sql + policies.sql + seed.sql (reset_demo definition only).
-- After this, run `npm run demo:users` (it creates the accounts and loads the demo data).
-- =====================================================================
-- =====================================================================
-- Crop Chain — schema, ledger and transaction functions
-- Run order in the Supabase SQL editor:
--   1. schema.sql   2. policies.sql   3. (npm run demo:users)   4. seed.sql
-- Safe to re-run: drops and recreates everything in `public` it owns.
-- =====================================================================

create extension if not exists pgcrypto with schema extensions;

drop table if exists public.orders cascade;
drop table if exists public.consignment_lots cascade;
drop table if exists public.consignments cascade;
drop table if exists public.lab_results cascade;
drop table if exists public.lots cascade;
drop table if exists public.ledger cascade;
drop table if exists public.app_config cascade;
drop table if exists public.profiles cascade;
drop sequence if exists public.lot_code_seq;
drop sequence if exists public.consignment_code_seq;

-- ---------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------
create table public.profiles (
  id               uuid primary key references auth.users(id) on delete cascade,
  role             text not null default 'farmer' check (role in ('farmer','exporter','buyer','admin')),
  display_name     text,
  org_name         text,
  phone            text,
  -- farmer / FPO
  district         text,
  village          text,
  members          int,
  -- exporter
  iec_no           text,
  city             text,
  markets          text[],
  -- buyer
  country          text,
  port             text,
  annual_volume_t  int,
  grade_pref       text,
  onboarding_done  boolean not null default false,
  is_demo          boolean not null default false,
  created_at       timestamptz not null default now()
);

create table public.app_config (
  id               int primary key default 1 check (id = 1),
  platform_fee_pct numeric not null default 1.0,   -- demo assumption: 1% of trade value
  cert_fee_inr     numeric not null default 9000,  -- per-lot certificate fee
  usd_inr          numeric not null default 88.0   -- display-only demo rate
);
insert into public.app_config default values;

create sequence public.lot_code_seq start 1;
create sequence public.consignment_code_seq start 1;

create table public.lots (
  id               uuid primary key default gen_random_uuid(),
  code             text unique not null,
  farmer_id        uuid references public.profiles(id) on delete set null,  -- original grower / FPO
  owner_id         uuid references public.profiles(id) on delete set null,  -- current owner
  fpo_name         text,
  district         text,
  village          text,
  variety          text,
  harvest_date     date,
  quantity_t       numeric not null default 25,
  bags             int not null default 500,
  status           text not null default 'registered'
                   check (status in ('registered','testing','graded','listed','sold','in_consignment')),
  grade            text check (grade in ('A','B','C')),
  ask_price_per_t  numeric,
  flagged          boolean not null default false,
  created_at       timestamptz not null default now()
);
create index on public.lots (owner_id);
create index on public.lots (farmer_id);
create index on public.lots (status);

create table public.lab_results (
  lot_id           uuid primary key references public.lots(id) on delete cascade,
  moisture         numeric not null,
  protein          numeric not null,
  test_weight      numeric not null,
  foreign_matter   numeric not null,
  damaged          numeric not null,
  residue_pass     boolean not null,
  lab_name         text not null,
  is_simulated     boolean not null default false,
  tested_at        timestamptz not null default now()
);

create table public.consignments (
  id                  uuid primary key default gen_random_uuid(),
  code                text unique not null,
  exporter_id         uuid references public.profiles(id) on delete set null,
  destination_port    text not null,
  destination_country text,
  ask_price_per_t     numeric,
  grade               text check (grade in ('A','B')),
  status              text not null default 'draft'
                      check (status in ('draft','listed','sold','escrow_held','shipped','delivered','released','disputed','refunded')),
  buyer_id            uuid references public.profiles(id) on delete set null,
  dispute_reason      text,
  created_at          timestamptz not null default now()
);
create index on public.consignments (exporter_id);
create index on public.consignments (buyer_id);
create index on public.consignments (status);

create table public.consignment_lots (
  consignment_id   uuid not null references public.consignments(id) on delete cascade,
  lot_id           uuid not null unique references public.lots(id) on delete cascade,
  primary key (consignment_id, lot_id)
);

create table public.orders (
  id               uuid primary key default gen_random_uuid(),
  stage            int not null check (stage in (1,2)),
  lot_id           uuid references public.lots(id) on delete cascade,
  consignment_id   uuid references public.consignments(id) on delete cascade,
  seller_id        uuid references public.profiles(id) on delete set null,
  buyer_id         uuid references public.profiles(id) on delete set null,
  qty_t            numeric not null,
  price_per_t      numeric not null,
  total            numeric not null,
  platform_fee     numeric not null,
  cert_fee         numeric not null default 0,
  escrow_status    text not null check (escrow_status in ('settled','held','released','disputed','refunded')),
  -- stage-1 delivery tracking (FPO warehouse -> exporter); null for stage 2
  fulfilment       text check (fulfilment in ('placed','dispatched','received')),
  vehicle_no       text,
  dispatched_at    timestamptz,
  received_at      timestamptz,
  created_at       timestamptz not null default now(),
  check ((stage = 1 and lot_id is not null) or (stage = 2 and consignment_id is not null))
);
create index on public.orders (seller_id);
create index on public.orders (buyer_id);

-- Tamper-evident, per-entity hash chain ("permissioned ledger").
-- hash = sha256(prev_hash || '|' || payload_text); payload_text is the exact string hashed.
create table public.ledger (
  seq              bigserial primary key,
  entity_type      text not null check (entity_type in ('lot','consignment')),
  entity_code      text not null,
  event            text not null,
  actor_id         uuid,
  payload_text     text not null,
  prev_hash        text not null,
  hash             text not null,
  created_at       timestamptz not null default now()
);
create index on public.ledger (entity_code, seq);

-- ---------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------
create or replace function public.my_role() returns text
language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid()
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select role = 'admin' from public.profiles where id = auth.uid()), false)
$$;

-- Server-side mirror of src/lib/grading.ts `gradeLot` (draft standard v0.1).
-- Keep the two in step: the UI previews with gradeLot, the database is the authority.
create or replace function public.grade_lot(
  p_moisture numeric, p_protein numeric, p_test_weight numeric,
  p_foreign_matter numeric, p_damaged numeric, p_residue_pass boolean
) returns text language sql immutable as $$
  select case
    when not p_residue_pass then 'C'
    when p_moisture <= 12 and p_protein >= 12 and p_test_weight >= 78
         and p_foreign_matter <= 0.5 and p_damaged <= 1 then 'A'
    when p_moisture <= 12.5 and p_protein >= 10.5 and p_test_weight >= 76
         and p_foreign_matter <= 1 and p_damaged <= 2 then 'B'
    else 'C'
  end
$$;

-- Append one event to an entity's hash chain. Internal: not callable by clients.
create or replace function public.ledger_append(
  p_type text, p_code text, p_event text, p_payload jsonb,
  p_actor uuid default auth.uid(), p_ts timestamptz default now()
) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_prev text;
  v_text text;
  v_hash text;
begin
  perform pg_advisory_xact_lock(hashtext(p_code));
  select hash into v_prev from public.ledger where entity_code = p_code order by seq desc limit 1;
  v_prev := coalesce(v_prev, repeat('0', 64));
  v_text := (jsonb_build_object(
               'entity', p_code,
               'event',  p_event,
               'ts',     to_char(p_ts at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'))
             || coalesce(p_payload, '{}'::jsonb))::text;
  v_hash := encode(digest(v_prev || '|' || v_text, 'sha256'), 'hex');
  insert into public.ledger (entity_type, entity_code, event, actor_id, payload_text, prev_hash, hash, created_at)
  values (p_type, p_code, p_event, p_actor, v_text, v_prev, v_hash, p_ts);
  return v_hash;
end $$;

create or replace function public.org_of(p_id uuid) returns text
language sql stable security definer set search_path = public as $$
  select coalesce(org_name, display_name, 'Unknown') from public.profiles where id = p_id
$$;

-- ---------------------------------------------------------------------
-- Auth: create a profile for every new user
-- ---------------------------------------------------------------------
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_role text := coalesce(new.raw_app_meta_data->>'role', new.raw_user_meta_data->>'role', 'farmer');
begin
  -- admin can only come from app_metadata (set by the service-role script), never from sign-up
  if v_role = 'admin' and coalesce(new.raw_app_meta_data->>'role', '') <> 'admin' then
    v_role := 'farmer';
  end if;
  if v_role not in ('farmer','exporter','buyer','admin') then v_role := 'farmer'; end if;
  insert into public.profiles (id, role, display_name, is_demo)
  values (new.id, v_role,
          coalesce(new.raw_user_meta_data->>'display_name', split_part(new.email, '@', 1)),
          coalesce((new.raw_app_meta_data->>'is_demo')::boolean, false))
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Supabase writes app_metadata (role / is_demo) just after the insert, so keep profiles in sync on update.
-- Only the service role can change app_metadata, so this cannot be used to self-promote.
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

-- Backfill profiles for users that existed before this schema was (re)applied
insert into public.profiles (id, role, display_name, is_demo)
select u.id,
       case when u.raw_app_meta_data->>'role' = 'admin' then 'admin'
            when u.raw_user_meta_data->>'role' in ('farmer','exporter','buyer') then u.raw_user_meta_data->>'role'
            when u.raw_app_meta_data->>'role' in ('farmer','exporter','buyer') then u.raw_app_meta_data->>'role'
            else 'farmer' end,
       coalesce(u.raw_user_meta_data->>'display_name', split_part(u.email, '@', 1)),
       coalesce((u.raw_app_meta_data->>'is_demo')::boolean, false)
from auth.users u
on conflict (id) do nothing;

-- ---------------------------------------------------------------------
-- Onboarding
-- ---------------------------------------------------------------------
create or replace function public.complete_onboarding(p jsonb) returns public.profiles
language plpgsql security definer set search_path = public as $$
declare v public.profiles;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  update public.profiles set
    display_name    = coalesce(nullif(p->>'display_name',''), display_name),
    org_name        = nullif(p->>'org_name',''),
    phone           = nullif(p->>'phone',''),
    district        = nullif(p->>'district',''),
    village         = nullif(p->>'village',''),
    members         = nullif(p->>'members','')::int,
    iec_no          = nullif(p->>'iec_no',''),
    city            = nullif(p->>'city',''),
    markets         = case when p ? 'markets' then array(select jsonb_array_elements_text(p->'markets')) else markets end,
    country         = nullif(p->>'country',''),
    port            = nullif(p->>'port',''),
    annual_volume_t = nullif(p->>'annual_volume_t','')::int,
    grade_pref      = nullif(p->>'grade_pref',''),
    onboarding_done = true
  where id = auth.uid()
  returning * into v;
  return v;
end $$;

-- ---------------------------------------------------------------------
-- Stage 0: farmer registers and tests a lot
-- ---------------------------------------------------------------------
create or replace function public.register_lot(
  p_variety text, p_harvest_date date, p_quantity_t numeric default 25,
  p_bags int default 500, p_village text default null
) returns public.lots
language plpgsql security definer set search_path = public as $$
declare
  me public.profiles;
  v  public.lots;
begin
  select * into me from public.profiles where id = auth.uid();
  if me.role is distinct from 'farmer' then raise exception 'Only farmers / FPOs can register lots'; end if;
  if p_quantity_t <= 0 or p_quantity_t > 30 then raise exception 'Quantity must be between 0 and 30 t per lot'; end if;
  insert into public.lots (code, farmer_id, owner_id, fpo_name, district, village, variety, harvest_date, quantity_t, bags)
  values ('CC-W26-' || lpad(nextval('public.lot_code_seq')::text, 4, '0'),
          me.id, me.id, coalesce(me.org_name, me.display_name), me.district,
          coalesce(nullif(p_village,''), me.village), p_variety, p_harvest_date, p_quantity_t, p_bags)
  returning * into v;
  perform public.ledger_append('lot', v.code, 'registered', jsonb_build_object(
    'fpo', v.fpo_name, 'district', v.district, 'village', v.village, 'variety', v.variety,
    'harvest_date', v.harvest_date, 'quantity_t', v.quantity_t, 'bags', v.bags));
  return v;
end $$;

create or replace function public.request_lab_test(p_lot_id uuid) returns public.lots
language plpgsql security definer set search_path = public as $$
declare v public.lots;
begin
  select * into v from public.lots where id = p_lot_id for update;
  if v.id is null or v.owner_id <> auth.uid() then raise exception 'Lot not found'; end if;
  if v.status <> 'registered' then raise exception 'Lot is already %', v.status; end if;
  update public.lots set status = 'testing' where id = v.id returning * into v;
  perform public.ledger_append('lot', v.code, 'sample_sealed', jsonb_build_object(
    'lab', 'PAU Ludhiana QA lab (NABL)', 'sample', 'composite, 500 bags'));
  return v;
end $$;

-- Farmer: simulated/self-entered result (always flagged is_simulated).
-- Admin (QA lab): real entry from the lab queue.
create or replace function public.record_lab_result(
  p_lot_id uuid, p_moisture numeric, p_protein numeric, p_test_weight numeric,
  p_foreign_matter numeric, p_damaged numeric, p_residue_pass boolean
) returns public.lots
language plpgsql security definer set search_path = public as $$
declare
  v public.lots;
  v_admin boolean := public.is_admin();
  v_sim boolean;
  v_grade text;
  v_lab text;
begin
  select * into v from public.lots where id = p_lot_id for update;
  if v.id is null then raise exception 'Lot not found'; end if;
  if not v_admin and v.owner_id is distinct from auth.uid() then raise exception 'Lot not found'; end if;
  if v.status not in ('registered','testing') and not (v_admin and v.status = 'graded') then
    raise exception 'Lot is already %', v.status;
  end if;
  v_sim   := not v_admin;
  v_lab   := case when v_admin then 'PAU Ludhiana QA lab (NABL)' else 'PAU Ludhiana QA lab — demo simulation' end;
  v_grade := public.grade_lot(p_moisture, p_protein, p_test_weight, p_foreign_matter, p_damaged, p_residue_pass);

  insert into public.lab_results (lot_id, moisture, protein, test_weight, foreign_matter, damaged, residue_pass, lab_name, is_simulated, tested_at)
  values (v.id, p_moisture, p_protein, p_test_weight, p_foreign_matter, p_damaged, p_residue_pass, v_lab, v_sim, now())
  on conflict (lot_id) do update set
    moisture = excluded.moisture, protein = excluded.protein, test_weight = excluded.test_weight,
    foreign_matter = excluded.foreign_matter, damaged = excluded.damaged, residue_pass = excluded.residue_pass,
    lab_name = excluded.lab_name, is_simulated = excluded.is_simulated, tested_at = excluded.tested_at;

  update public.lots set status = 'graded', grade = v_grade where id = v.id returning * into v;
  perform public.ledger_append('lot', v.code, 'lab_result', jsonb_build_object(
    'moisture', p_moisture, 'protein', p_protein, 'test_weight', p_test_weight,
    'foreign_matter', p_foreign_matter, 'damaged', p_damaged, 'residue_pass', p_residue_pass,
    'lab', v_lab, 'simulated', v_sim, 'grade', v_grade, 'standard', 'draft v0.1'));
  return v;
end $$;

create or replace function public.list_lot(p_lot_id uuid, p_price numeric) returns public.lots
language plpgsql security definer set search_path = public as $$
declare v public.lots;
begin
  select * into v from public.lots where id = p_lot_id for update;
  if v.id is null or v.owner_id <> auth.uid() or public.my_role() <> 'farmer' then raise exception 'Lot not found'; end if;
  if v.status not in ('graded','listed') then raise exception 'Only graded lots can be listed (lot is %)', v.status; end if;
  if v.grade = 'C' then raise exception 'Grade C lots are below export spec and cannot be listed for export'; end if;
  if p_price is null or p_price < 10000 or p_price > 60000 then raise exception 'Enter a price between ₹10,000 and ₹60,000 per tonne'; end if;
  update public.lots set status = 'listed', ask_price_per_t = p_price where id = v.id returning * into v;
  perform public.ledger_append('lot', v.code, 'listed', jsonb_build_object('grade', v.grade, 'market', 'exporters'));
  return v;
end $$;

create or replace function public.unlist_lot(p_lot_id uuid) returns public.lots
language plpgsql security definer set search_path = public as $$
declare v public.lots;
begin
  select * into v from public.lots where id = p_lot_id for update;
  if v.id is null or v.owner_id <> auth.uid() or v.status <> 'listed' then raise exception 'Lot not found or not listed'; end if;
  update public.lots set status = 'graded' where id = v.id returning * into v;
  perform public.ledger_append('lot', v.code, 'unlisted', '{}'::jsonb);
  return v;
end $$;

-- ---------------------------------------------------------------------
-- Stage 1: exporter buys a lot from a farmer / FPO
-- ---------------------------------------------------------------------
create or replace function public.buy_lot(p_lot_id uuid) returns public.orders
language plpgsql security definer set search_path = public as $$
declare
  v public.lots;
  cfg public.app_config;
  o public.orders;
  v_total numeric;
begin
  if public.my_role() is distinct from 'exporter' then raise exception 'Only exporters can buy lots'; end if;
  select * into v from public.lots where id = p_lot_id for update;
  if v.id is null or v.status <> 'listed' then raise exception 'This lot is no longer available'; end if;
  if v.flagged then raise exception 'This lot is on hold'; end if;
  select * into cfg from public.app_config where id = 1;
  v_total := v.quantity_t * v.ask_price_per_t;
  insert into public.orders (stage, lot_id, seller_id, buyer_id, qty_t, price_per_t, total, platform_fee, cert_fee, escrow_status, fulfilment)
  values (1, v.id, v.owner_id, auth.uid(), v.quantity_t, v.ask_price_per_t, v_total,
          round(v_total * cfg.platform_fee_pct / 100), cfg.cert_fee_inr, 'held', 'placed')
  returning * into o;
  update public.lots set status = 'sold', owner_id = auth.uid() where id = v.id;
  perform public.ledger_append('lot', v.code, 'sold', jsonb_build_object(
    'from', public.org_of(o.seller_id), 'to', public.org_of(o.buyer_id), 'stage', 1, 'order', o.id));
  return o;
end $$;

-- Stage 1 delivery: FPO dispatches the lot, the exporter confirms receipt, payment is released
create or replace function public.dispatch_order(p_order_id uuid, p_vehicle text default null) returns public.orders
language plpgsql security definer set search_path = public as $$
declare o public.orders; v_code text;
begin
  select * into o from public.orders where id = p_order_id for update;
  if o.id is null or o.stage <> 1 or (o.seller_id <> auth.uid() and not public.is_admin()) then raise exception 'Order not found'; end if;
  if o.fulfilment <> 'placed' then raise exception 'Order is already %', o.fulfilment; end if;
  update public.orders set fulfilment = 'dispatched', dispatched_at = now(),
         vehicle_no = coalesce(nullif(trim(p_vehicle), ''), 'PB-10-' || (1000 + floor(random() * 8999))::int)
   where id = o.id returning * into o;
  select code into v_code from public.lots where id = o.lot_id;
  perform public.ledger_append('lot', v_code, 'dispatched', jsonb_build_object('order', o.id, 'vehicle', o.vehicle_no, 'bags', 500));
  return o;
end $$;

create or replace function public.confirm_receipt(p_order_id uuid) returns public.orders
language plpgsql security definer set search_path = public as $$
declare o public.orders; v_code text;
begin
  select * into o from public.orders where id = p_order_id for update;
  if o.id is null or o.stage <> 1 or (o.buyer_id <> auth.uid() and not public.is_admin()) then raise exception 'Order not found'; end if;
  if o.fulfilment <> 'dispatched' then raise exception 'Order must be dispatched before it can be received (is %)', o.fulfilment; end if;
  update public.orders set fulfilment = 'received', received_at = now(), escrow_status = 'released'
   where id = o.id returning * into o;
  select code into v_code from public.lots where id = o.lot_id;
  perform public.ledger_append('lot', v_code, 'received', jsonb_build_object('order', o.id, 'by', public.org_of(o.buyer_id), 'bags', 500));
  perform public.ledger_append('lot', v_code, 'payment_released', jsonb_build_object('to', public.org_of(o.seller_id)));
  return o;
end $$;

-- ---------------------------------------------------------------------
-- Stage 2: exporter builds a consignment, foreign buyer purchases it
-- ---------------------------------------------------------------------
create or replace function public.create_consignment(
  p_lot_ids uuid[], p_port text, p_country text, p_price numeric, p_list boolean default true
) returns public.consignments
language plpgsql security definer set search_path = public as $$
declare
  c public.consignments;
  l public.lots;
  v_grade text;
  v_n int;
  v_codes text[];
  v_qty numeric;
begin
  if public.my_role() is distinct from 'exporter' then raise exception 'Only exporters can build consignments'; end if;
  if p_lot_ids is null or array_length(p_lot_ids, 1) is null then raise exception 'Pick at least one lot'; end if;
  if coalesce(trim(p_port), '') = '' then raise exception 'Choose a destination port'; end if;

  select count(*), max(grade), array_agg(code order by code), sum(quantity_t)
    into v_n, v_grade, v_codes, v_qty
  from public.lots
  where id = any(p_lot_ids) and owner_id = auth.uid() and status = 'sold' and grade in ('A','B') and not flagged;
  if v_n <> array_length(p_lot_ids, 1) then
    raise exception 'Every lot must be export-grade (A/B), owned by you and not already in a consignment';
  end if;
  if p_list and (p_price is null or p_price < 10000 or p_price > 80000) then
    raise exception 'Enter an ask price between ₹10,000 and ₹80,000 per tonne';
  end if;

  insert into public.consignments (code, exporter_id, destination_port, destination_country, ask_price_per_t, grade, status)
  values ('CC-X-' || lpad(nextval('public.consignment_code_seq')::text, 4, '0'),
          auth.uid(), p_port, p_country, p_price, v_grade, case when p_list then 'listed' else 'draft' end)
  returning * into c;

  for l in select * from public.lots where id = any(p_lot_ids) order by code loop
    insert into public.consignment_lots (consignment_id, lot_id) values (c.id, l.id);
    update public.lots set status = 'in_consignment' where id = l.id;
    perform public.ledger_append('lot', l.code, 'added_to_consignment', jsonb_build_object('consignment', c.code));
  end loop;

  perform public.ledger_append('consignment', c.code, 'created', jsonb_build_object(
    'exporter', public.org_of(auth.uid()), 'lots', to_jsonb(v_codes), 'quantity_t', v_qty,
    'grade', v_grade, 'destination', p_port));
  if p_list then
    perform public.ledger_append('consignment', c.code, 'listed', jsonb_build_object('market', 'foreign buyers'));
  end if;
  return c;
end $$;

create or replace function public.list_consignment(p_id uuid, p_price numeric) returns public.consignments
language plpgsql security definer set search_path = public as $$
declare c public.consignments;
begin
  select * into c from public.consignments where id = p_id for update;
  if c.id is null or c.exporter_id <> auth.uid() then raise exception 'Consignment not found'; end if;
  if c.status not in ('draft','listed') then raise exception 'Consignment is already %', c.status; end if;
  if p_price is null or p_price < 10000 or p_price > 80000 then raise exception 'Enter an ask price between ₹10,000 and ₹80,000 per tonne'; end if;
  update public.consignments set status = 'listed', ask_price_per_t = p_price where id = c.id returning * into c;
  perform public.ledger_append('consignment', c.code, 'listed', jsonb_build_object('market', 'foreign buyers'));
  return c;
end $$;

create or replace function public.buy_consignment(p_id uuid) returns public.orders
language plpgsql security definer set search_path = public as $$
declare
  c public.consignments;
  cfg public.app_config;
  o public.orders;
  v_qty numeric;
  v_total numeric;
begin
  if public.my_role() is distinct from 'buyer' then raise exception 'Only registered foreign buyers can purchase consignments'; end if;
  select * into c from public.consignments where id = p_id for update;
  if c.id is null or c.status <> 'listed' then raise exception 'This consignment is no longer available'; end if;
  select * into cfg from public.app_config where id = 1;
  select sum(l.quantity_t) into v_qty from public.consignment_lots cl join public.lots l on l.id = cl.lot_id where cl.consignment_id = c.id;
  v_total := v_qty * c.ask_price_per_t;
  insert into public.orders (stage, consignment_id, seller_id, buyer_id, qty_t, price_per_t, total, platform_fee, escrow_status)
  values (2, c.id, c.exporter_id, auth.uid(), v_qty, c.ask_price_per_t, v_total, round(v_total * cfg.platform_fee_pct / 100), 'held')
  returning * into o;
  update public.consignments set status = 'escrow_held', buyer_id = auth.uid() where id = c.id;
  perform public.ledger_append('consignment', c.code, 'sold', jsonb_build_object(
    'from', public.org_of(c.exporter_id), 'to', public.org_of(auth.uid()), 'stage', 2, 'order', o.id));
  perform public.ledger_append('consignment', c.code, 'escrow_held', jsonb_build_object('escrow', 'held (simulated)'));
  return o;
end $$;

-- Admin (Crop Chain ops): logistics milestones
create or replace function public.mark_shipped(p_id uuid, p_vessel text default null) returns public.consignments
language plpgsql security definer set search_path = public as $$
declare c public.consignments;
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  select * into c from public.consignments where id = p_id for update;
  if c.status <> 'escrow_held' then raise exception 'Only consignments with funds in escrow can ship (is %)', c.status; end if;
  update public.consignments set status = 'shipped' where id = c.id returning * into c;
  perform public.ledger_append('consignment', c.code, 'shipped', jsonb_build_object(
    'from_port', 'Mundra', 'to_port', c.destination_port, 'vessel', coalesce(p_vessel, 'MV Demo Trader')));
  return c;
end $$;

create or replace function public.mark_delivered(p_id uuid) returns public.consignments
language plpgsql security definer set search_path = public as $$
declare c public.consignments;
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  select * into c from public.consignments where id = p_id for update;
  if c.status <> 'shipped' then raise exception 'Only shipped consignments can be delivered (is %)', c.status; end if;
  update public.consignments set status = 'delivered' where id = c.id returning * into c;
  perform public.ledger_append('consignment', c.code, 'delivered', jsonb_build_object('port', c.destination_port));
  return c;
end $$;

-- Buyer: confirm quality and release, or raise a dispute
create or replace function public.release_funds(p_id uuid) returns public.consignments
language plpgsql security definer set search_path = public as $$
declare c public.consignments;
begin
  select * into c from public.consignments where id = p_id for update;
  if c.id is null or c.buyer_id <> auth.uid() then raise exception 'Consignment not found'; end if;
  if c.status <> 'delivered' then raise exception 'Funds can be released once the consignment is delivered (is %)', c.status; end if;
  update public.consignments set status = 'released' where id = c.id returning * into c;
  update public.orders set escrow_status = 'released' where consignment_id = c.id and stage = 2;
  perform public.ledger_append('consignment', c.code, 'quality_confirmed', jsonb_build_object('by', public.org_of(auth.uid())));
  perform public.ledger_append('consignment', c.code, 'funds_released', jsonb_build_object('escrow', 'released to exporter (simulated)'));
  return c;
end $$;

create or replace function public.raise_dispute(p_id uuid, p_reason text) returns public.consignments
language plpgsql security definer set search_path = public as $$
declare c public.consignments; l record;
begin
  select * into c from public.consignments where id = p_id for update;
  if c.id is null or c.buyer_id <> auth.uid() then raise exception 'Consignment not found'; end if;
  if c.status not in ('shipped','delivered') then raise exception 'Disputes can be raised after shipping (is %)', c.status; end if;
  if coalesce(trim(p_reason), '') = '' then raise exception 'Describe what does not match'; end if;
  update public.consignments set status = 'disputed', dispute_reason = p_reason where id = c.id returning * into c;
  update public.orders set escrow_status = 'disputed' where consignment_id = c.id and stage = 2;
  for l in select lots.id, lots.code from public.lots join public.consignment_lots cl on cl.lot_id = lots.id where cl.consignment_id = c.id loop
    update public.lots set flagged = true where id = l.id;
    perform public.ledger_append('lot', l.code, 'flagged', jsonb_build_object('consignment', c.code, 'reason', 'buyer dispute'));
  end loop;
  perform public.ledger_append('consignment', c.code, 'disputed', jsonb_build_object('reason', p_reason, 'escrow', 'held pending review'));
  return c;
end $$;

create or replace function public.resolve_dispute(p_id uuid, p_outcome text) returns public.consignments
language plpgsql security definer set search_path = public as $$
declare c public.consignments; l record;
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  if p_outcome not in ('release','refund') then raise exception 'Outcome must be release or refund'; end if;
  select * into c from public.consignments where id = p_id for update;
  if c.status <> 'disputed' then raise exception 'Consignment is not in dispute'; end if;
  update public.consignments set status = case when p_outcome = 'release' then 'released' else 'refunded' end
    where id = c.id returning * into c;
  update public.orders set escrow_status = case when p_outcome = 'release' then 'released' else 'refunded' end
    where consignment_id = c.id and stage = 2;
  for l in select lots.id, lots.code from public.lots join public.consignment_lots cl on cl.lot_id = lots.id where cl.consignment_id = c.id loop
    update public.lots set flagged = false where id = l.id;
  end loop;
  perform public.ledger_append('consignment', c.code, 'dispute_resolved', jsonb_build_object(
    'outcome', case when p_outcome = 'release' then 'funds released to exporter' else 'funds refunded to buyer' end));
  return c;
end $$;

-- ---------------------------------------------------------------------
-- Admin demo tools
-- ---------------------------------------------------------------------
-- Tamper demo: silently edits a stored lab value WITHOUT writing to the ledger,
-- exactly what an insider with database access might try. The verify page catches it.
create or replace function public.tamper_demo(p_code text) returns text
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  select id into v_id from public.lots where code = p_code;
  if v_id is null then raise exception 'Lot % not found', p_code; end if;
  update public.lab_results set protein = protein + 1.8 where lot_id = v_id;
  if not found then raise exception 'Lot % has no lab result to tamper with', p_code; end if;
  return p_code;
end $$;

create or replace function public.untamper_demo(p_code text) returns text
language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_payload jsonb;
begin
  if not public.is_admin() then raise exception 'Admins only'; end if;
  select id into v_id from public.lots where code = p_code;
  select payload_text::jsonb into v_payload from public.ledger
    where entity_code = p_code and event = 'lab_result' order by seq desc limit 1;
  if v_payload is null then raise exception 'No sealed lab result for %', p_code; end if;
  update public.lab_results set
    moisture = (v_payload->>'moisture')::numeric, protein = (v_payload->>'protein')::numeric,
    test_weight = (v_payload->>'test_weight')::numeric, foreign_matter = (v_payload->>'foreign_matter')::numeric,
    damaged = (v_payload->>'damaged')::numeric, residue_pass = (v_payload->>'residue_pass')::boolean
  where lot_id = v_id;
  return p_code;
end $$;

-- ---------------------------------------------------------------------
-- Public verification (anon): what the QR on every bag opens
-- ---------------------------------------------------------------------
create or replace function public.ledger_rows(p_code text) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'seq', seq, 'event', event, 'payload_text', payload_text,
    'prev_hash', prev_hash, 'hash', hash, 'created_at', created_at) order by seq), '[]'::jsonb)
  from public.ledger where entity_code = p_code
$$;

create or replace function public.verify_lot(p_code text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  l public.lots;
  r public.lab_results;
  c public.consignments;
begin
  select * into l from public.lots where code = upper(trim(p_code));
  if l.id is null then return null; end if;
  select * into r from public.lab_results where lot_id = l.id;
  select cs.* into c from public.consignments cs join public.consignment_lots cl on cl.consignment_id = cs.id where cl.lot_id = l.id;
  return jsonb_build_object(
    'lot', jsonb_build_object(
      'id', l.id, 'code', l.code, 'ask_price_per_t', l.ask_price_per_t, 'listed_at', l.created_at, 'fpo_name', l.fpo_name, 'district', l.district, 'village', l.village,
      'variety', l.variety, 'harvest_date', l.harvest_date, 'quantity_t', l.quantity_t, 'bags', l.bags,
      'status', l.status, 'grade', l.grade, 'flagged', l.flagged,
      'owner', public.org_of(l.owner_id), 'farmer', public.org_of(l.farmer_id)),
    'lab', case when r.lot_id is null then null else jsonb_build_object(
      'moisture', r.moisture, 'protein', r.protein, 'test_weight', r.test_weight,
      'foreign_matter', r.foreign_matter, 'damaged', r.damaged, 'residue_pass', r.residue_pass,
      'lab_name', r.lab_name, 'is_simulated', r.is_simulated, 'tested_at', r.tested_at) end,
    'consignment', case when c.id is null then null else jsonb_build_object(
      'code', c.code, 'destination_port', c.destination_port, 'destination_country', c.destination_country,
      'status', c.status, 'exporter', public.org_of(c.exporter_id),
      'buyer', case when c.buyer_id is null then null else public.org_of(c.buyer_id) end) end,
    'ledger', public.ledger_rows(l.code));
end $$;

create or replace function public.verify_consignment(p_code text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare c public.consignments;
begin
  select * into c from public.consignments where code = upper(trim(p_code));
  if c.id is null then return null; end if;
  return jsonb_build_object(
    'consignment', jsonb_build_object(
      'id', c.id, 'code', c.code, 'destination_port', c.destination_port, 'destination_country', c.destination_country,
      'grade', c.grade, 'status', c.status, 'ask_price_per_t', c.ask_price_per_t, 'dispute_reason', c.dispute_reason,
      'exporter', public.org_of(c.exporter_id),
      'exporter_iec', (select iec_no from public.profiles where id = c.exporter_id),
      'buyer', case when c.buyer_id is null then null else public.org_of(c.buyer_id) end,
      'created_at', c.created_at),
    'lots', (select coalesce(jsonb_agg(public.verify_lot(l.code) order by l.code), '[]'::jsonb)
             from public.consignment_lots cl join public.lots l on l.id = cl.lot_id where cl.consignment_id = c.id),
    'ledger', public.ledger_rows(c.code));
end $$;

-- ---------------------------------------------------------------------
-- Public marketplace (anon + authenticated): listings and headline stats
-- ---------------------------------------------------------------------
create or replace function public.market_lots() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', l.id, 'code', l.code, 'fpo_name', l.fpo_name, 'district', l.district, 'village', l.village,
    'variety', l.variety, 'harvest_date', l.harvest_date, 'quantity_t', l.quantity_t, 'bags', l.bags,
    'grade', l.grade, 'ask_price_per_t', l.ask_price_per_t,
    'protein', r.protein, 'moisture', r.moisture, 'test_weight', r.test_weight, 'is_simulated', r.is_simulated,
    'listed_at', (select max(created_at) from public.ledger g where g.entity_code = l.code and g.event = 'listed'))
    order by l.code desc), '[]'::jsonb)
  from public.lots l left join public.lab_results r on r.lot_id = l.id
  where l.status = 'listed' and not l.flagged
$$;

create or replace function public.market_consignments() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(x order by x->>'code' desc), '[]'::jsonb) from (
    select jsonb_build_object(
      'id', c.id, 'code', c.code, 'grade', c.grade, 'ask_price_per_t', c.ask_price_per_t,
      'destination_port', c.destination_port, 'destination_country', c.destination_country,
      'exporter', public.org_of(c.exporter_id), 'created_at', c.created_at,
      'lots', count(l.id), 'quantity_t', sum(l.quantity_t),
      'districts', to_jsonb(array_agg(distinct l.district)),
      'protein_min', min(r.protein), 'protein_max', max(r.protein)) as x
    from public.consignments c
    join public.consignment_lots cl on cl.consignment_id = c.id
    join public.lots l on l.id = cl.lot_id
    left join public.lab_results r on r.lot_id = l.id
    where c.status = 'listed'
    group by c.id) s
$$;

create or replace function public.market_stats() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'lots_graded',   (select count(*) from public.lots where grade is not null),
    'tonnes_listed', (select coalesce(sum(quantity_t), 0) from public.lots where status = 'listed'),
    'tonnes_traded', (select coalesce(sum(qty_t), 0) from public.orders where stage = 1),
    'avg_protein',   (select round(avg(protein), 1) from public.lab_results),
    'fpos',          (select count(distinct farmer_id) from public.lots),
    'export_listed', (select count(*) from public.consignments where status = 'listed'))
$$;

-- ---------------------------------------------------------------------
-- Function privileges: internal helpers are not callable from the API
-- ---------------------------------------------------------------------
revoke all on function public.ledger_append(text, text, text, jsonb, uuid, timestamptz) from public, anon, authenticated;
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.ledger_rows(text) from public, anon, authenticated;
revoke all on function public.org_of(uuid) from public, anon;

do $$
declare f text;
begin
  foreach f in array array[
    'complete_onboarding(jsonb)', 'register_lot(text,date,numeric,integer,text)', 'request_lab_test(uuid)',
    'record_lab_result(uuid,numeric,numeric,numeric,numeric,numeric,boolean)', 'list_lot(uuid,numeric)',
    'unlist_lot(uuid)', 'buy_lot(uuid)', 'create_consignment(uuid[],text,text,numeric,boolean)',
    'list_consignment(uuid,numeric)', 'buy_consignment(uuid)', 'mark_shipped(uuid,text)', 'mark_delivered(uuid)',
    'release_funds(uuid)', 'dispatch_order(uuid,text)', 'confirm_receipt(uuid)', 'raise_dispute(uuid,text)', 'resolve_dispute(uuid,text)',
    'tamper_demo(text)', 'untamper_demo(text)', 'my_role()', 'is_admin()']
  loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

grant execute on function public.verify_lot(text) to anon, authenticated;
grant execute on function public.verify_consignment(text) to anon, authenticated;
grant execute on function public.market_lots() to anon, authenticated;
grant execute on function public.market_consignments() to anon, authenticated;
grant execute on function public.market_stats() to anon, authenticated;
grant execute on function public.grade_lot(numeric,numeric,numeric,numeric,numeric,boolean) to anon, authenticated;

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

-- =====================================================================
-- Crop Chain — demo seed (fictional FPOs, wholesalers and importer)
-- 15 FPOs · 2 wholesalers/exporters · 1 importer · admin
-- Defines reset_demo() and runs it. Admin → Demo → "Reset demo data" calls it too.
-- Prerequisite: `npm run demo:users` has created the demo accounts.
-- Every seeded event goes through ledger_append, so the hash chains are real.
-- Lab values are generated deterministically, so every reset gives the same story.
-- =====================================================================

create or replace function public.reset_demo() returns text
language plpgsql security definer set search_path = public, extensions as $$
#variable_conflict use_column
declare
  u        jsonb := '{}'::jsonb;
  rec      record;
  v_id     uuid;
  v_buyer  uuid;
  v_lot    public.lots;
  v_t0     timestamptz;
  v_grade  text;
  v_lab    text := 'PAU Ludhiana QA lab (NABL)';
  v_ord    public.orders;
  v_cfg    public.app_config;
  v_c      public.consignments;
  v_codes  text[];
  v_qty    numeric;
  v_ts     timestamptz;
  v_total  numeric;
  v_keys   text[] := array['farmer','fpo-02','fpo-03','fpo-04','fpo-05','fpo-06','fpo-07','fpo-08','fpo-09',
                           'fpo-10','fpo-11','fpo-12','fpo-13','fpo-14','fpo-15','exporter','exp-amritsar','buyer','admin'];
  v_key    text;
  v_vars   text[] := array['HD-3086','PBW-826','HD-2967','DBW-187','PBW-725'];
  g int; f int; k int; e int := 0;
  j1 numeric; j2 numeric; j3 numeric; j4 numeric; j5 numeric; r int;
begin
  -- Only admins (or the SQL editor, where auth.uid() is null) may reset
  if auth.uid() is not null and not public.is_admin() then raise exception 'Admins only'; end if;

  foreach v_key in array v_keys loop
    select id into v_id from auth.users where email = 'demo-' || v_key || '@example.com';
    if v_id is null then
      raise exception 'Demo user demo-%@example.com is missing — run `npm run demo:users` first', v_key;
    end if;
    if not exists (select 1 from public.profiles where id = v_id and onboarding_done) then
      raise exception 'Profile for demo-%@example.com is not filled — re-run `npm run demo:users`', v_key;
    end if;
    u := u || jsonb_build_object(v_key, v_id);
  end loop;
  v_buyer := (u->>'buyer')::uuid;

  -- Wipe all trade data (profiles and auth users are kept)
  delete from public.orders where true;
  delete from public.consignment_lots where true;
  delete from public.consignments where true;
  delete from public.lab_results where true;
  delete from public.lots where true;
  delete from public.ledger where true;
  alter sequence public.lot_code_seq restart with 1;
  alter sequence public.consignment_code_seq restart with 1;
  update public.app_config set platform_fee_pct = 1.0, cert_fee_inr = 9000 where id = 1;
  select * into v_cfg from public.app_config where id = 1;

  -- ---------------------------------------------------------------
  -- 1. Plan the lots
  --    state: registered | testing | graded | listed | sold | consign
  --    track (stage-1 delivery): placed | dispatched | received
  -- ---------------------------------------------------------------
  drop table if exists seed_lots;
  create temp table seed_lots (
    f int, k int, fkey text, variety text, harvest date,
    m numeric, p numeric, tw numeric, fm numeric, dmg numeric, res boolean,
    grade text, state text, exp text, price numeric, sale_date date, cons int, track text, lot_id uuid
  ) on commit drop;

  -- demo farmer (Sutlej Kisan FPO): one lot of every kind for the walkthrough
  insert into seed_lots values
    (1,1,'farmer','HD-3086','2026-04-14',11.4,12.6,79.1,0.3,0.6,true ,null,'consign','exp-amritsar',26400,'2026-07-08',2,'received'),
    (1,2,'farmer','PBW-826','2026-04-16',11.6,12.3,78.6,0.4,0.8,true ,null,'sold',   'exporter',    26600,'2026-11-28',null,'placed'),
    (1,3,'farmer','HD-3086','2026-04-18',11.3,12.9,79.4,0.3,0.5,true ,null,'listed', null,          26800,null,null,null),
    (1,4,'farmer','PBW-826','2026-04-20',12.2,11.4,77.2,0.7,1.4,true ,null,'graded', null,          null, null,null,null),
    (1,5,'farmer','HD-2967','2026-05-08',null,null,null,null,null,null,null,'testing',null,         null, null,null,null);

  -- 14 more FPOs × 3 lots, deterministic "lab" values (~60% A, 30% B, 10% C)
  for f in 2..15 loop
    for k in 1..3 loop
      g  := (f - 2) * 3 + k;
      j1 := ((g * 13 + 7) % 10) / 10.0;  j2 := ((g * 17 + 3) % 10) / 10.0;  j3 := ((g * 19 + 5) % 10) / 10.0;
      j4 := ((g * 23 + 1) % 10) / 10.0;  j5 := ((g * 29 + 9) % 10) / 10.0;
      r  := (g * 37 + f * 11) % 20;
      if k = 3 and f % 5 = 0 then
        insert into seed_lots (f,k,fkey,variety,harvest,state)
        values (f, k, 'fpo-' || lpad(f::text, 2, '0'), v_vars[1 + g % 5], date '2026-05-06' + (g % 9), 'testing');
        continue;
      end if;
      insert into seed_lots (f,k,fkey,variety,harvest,m,p,tw,fm,dmg,res,state)
      select f, k, 'fpo-' || lpad(f::text, 2, '0'), v_vars[1 + g % 5], date '2026-04-08' + ((g * 7) % 38), x.*, 'graded'
      from (select
        case when r < 12 then round(10.9 + j1, 1)        when r < 18 then round(11.7 + j1 * 0.7, 1) else round(12.7 + j1, 1) end,
        case when r < 12 then round(12.1 + j2 * 1.4, 1)  when r < 18 then round(10.7 + j2 * 1.1, 1) else round(9.6 + j2 * 1.2, 1) end,
        case when r < 12 then round(78.2 + j3 * 2.2, 1)  when r < 18 then round(76.3 + j3 * 1.5, 1) else round(74.2 + j3 * 2, 1) end,
        case when r < 12 then round(0.2 + j4 * 0.3, 1)   when r < 18 then round(0.6 + j4 * 0.3, 1)  else round(1.1 + j4 * 0.6, 1) end,
        case when r < 12 then round(0.3 + j5 * 0.6, 1)   when r < 18 then round(1.1 + j5 * 0.8, 1)  else round(2.1 + j5, 1) end,
        case when r < 18 then true else g % 3 <> 0 end) x;
    end loop;
  end loop;

  update seed_lots set grade = public.grade_lot(m, p, tw, fm, dmg, res) where m is not null;
  update seed_lots set price = case when grade = 'A' then 26300 + ((f * 7 + k * 3) % 7) * 100
                                     else 25400 + ((f * 5 + k) % 6) * 100 end
   where grade in ('A','B') and price is null;

  -- 2. Give export-grade lots from the 14 other FPOs a role in the story
  for rec in select s.f, s.k from seed_lots s where s.f >= 2 and s.grade in ('A','B') order by s.f, s.k loop
    e := e + 1;
    update seed_lots set
      state = case when e <= 13 then 'consign' when e <= 17 then 'sold' when e <= 29 then 'listed' else 'graded' end,
      cons  = case when e <= 3 then 1 when e <= 6 then 2 when e <= 10 then 3 when e <= 13 then 4 end,
      exp   = case when e <= 6 or e between 11 and 13 or e between 16 and 17 then 'exp-amritsar'
                   when e <= 15 then 'exporter' end,
      sale_date = case when e <= 3 then date '2026-08-25' when e <= 6 then date '2026-09-10'
                       when e <= 10 then date '2026-10-05' when e <= 13 then date '2026-10-30'
                       when e = 14 then date '2026-11-20' when e = 15 then date '2026-11-10'
                       when e <= 17 then date '2026-11-05' end,
      track = case when e = 14 then 'dispatched' when e <= 17 then 'received' end
    where seed_lots.f = rec.f and seed_lots.k = rec.k;
  end loop;

  -- ---------------------------------------------------------------
  -- 3. Write lots and their ledger history, in registration order
  -- ---------------------------------------------------------------
  for rec in select * from seed_lots order by harvest, f, k loop
    v_id := (u->>rec.fkey)::uuid;
    v_t0 := ((rec.harvest + 2)::timestamp + time '09:30') at time zone 'Asia/Kolkata';
    insert into public.lots (code, farmer_id, owner_id, fpo_name, district, village, variety, harvest_date, created_at)
    select 'CC-W26-' || lpad(nextval('public.lot_code_seq')::text, 4, '0'), v_id, v_id,
           pr.org_name, pr.district, pr.village, rec.variety, rec.harvest, v_t0
    from public.profiles pr where pr.id = v_id
    returning * into v_lot;
    update seed_lots set lot_id = v_lot.id where seed_lots.f = rec.f and seed_lots.k = rec.k;

    perform public.ledger_append('lot', v_lot.code, 'registered', jsonb_build_object(
      'fpo', v_lot.fpo_name, 'district', v_lot.district, 'village', v_lot.village, 'variety', v_lot.variety,
      'harvest_date', v_lot.harvest_date, 'quantity_t', v_lot.quantity_t, 'bags', v_lot.bags), v_id, v_t0);
    continue when rec.state = 'registered';

    update public.lots set status = 'testing' where id = v_lot.id;
    perform public.ledger_append('lot', v_lot.code, 'sample_sealed', jsonb_build_object(
      'lab', 'PAU Ludhiana QA lab (NABL)', 'sample', 'composite, 500 bags'), v_id, v_t0 + interval '1 day');
    continue when rec.state = 'testing';

    insert into public.lab_results (lot_id, moisture, protein, test_weight, foreign_matter, damaged, residue_pass, lab_name, is_simulated, tested_at)
    values (v_lot.id, rec.m, rec.p, rec.tw, rec.fm, rec.dmg, rec.res, v_lab, false, v_t0 + interval '4 days');
    update public.lots set status = 'graded', grade = rec.grade where id = v_lot.id;
    perform public.ledger_append('lot', v_lot.code, 'lab_result', jsonb_build_object(
      'moisture', rec.m, 'protein', rec.p, 'test_weight', rec.tw,
      'foreign_matter', rec.fm, 'damaged', rec.dmg, 'residue_pass', rec.res,
      'lab', v_lab, 'simulated', false, 'grade', rec.grade, 'standard', 'draft v0.1'),
      (u->>'admin')::uuid, v_t0 + interval '4 days');
    continue when rec.state = 'graded';

    update public.lots set status = 'listed', ask_price_per_t = rec.price where id = v_lot.id;
    perform public.ledger_append('lot', v_lot.code, 'listed', jsonb_build_object('grade', rec.grade, 'market', 'exporters'),
      v_id, v_t0 + interval '6 days');
    continue when rec.state = 'listed';

    -- stage 1 sale to a wholesaler / exporter
    v_ts := (rec.sale_date::timestamp + time '11:15') at time zone 'Asia/Kolkata';
    v_total := 25 * rec.price;
    insert into public.orders (stage, lot_id, seller_id, buyer_id, qty_t, price_per_t, total, platform_fee, cert_fee, escrow_status, fulfilment, created_at)
    values (1, v_lot.id, v_id, (u->>rec.exp)::uuid, 25, rec.price, v_total,
            round(v_total * v_cfg.platform_fee_pct / 100), v_cfg.cert_fee_inr, 'held', 'placed', v_ts)
    returning * into v_ord;
    update public.lots set status = 'sold', owner_id = (u->>rec.exp)::uuid where id = v_lot.id;
    perform public.ledger_append('lot', v_lot.code, 'sold', jsonb_build_object(
      'from', public.org_of(v_id), 'to', public.org_of((u->>rec.exp)::uuid), 'stage', 1, 'order', v_ord.id),
      (u->>rec.exp)::uuid, v_ts);
    continue when rec.track = 'placed';

    update public.orders set fulfilment = 'dispatched', dispatched_at = v_ts + interval '1 day',
           vehicle_no = 'PB-' || lpad((10 + rec.f)::text, 2, '0') || '-' || (4100 + rec.f * 37 + rec.k)::text
     where id = v_ord.id returning * into v_ord;
    perform public.ledger_append('lot', v_lot.code, 'dispatched', jsonb_build_object('order', v_ord.id, 'vehicle', v_ord.vehicle_no, 'bags', 500),
      v_id, v_ts + interval '1 day');
    continue when rec.track = 'dispatched';

    update public.orders set fulfilment = 'received', received_at = v_ts + interval '2 days', escrow_status = 'released' where id = v_ord.id;
    perform public.ledger_append('lot', v_lot.code, 'received', jsonb_build_object('order', v_ord.id, 'by', public.org_of((u->>rec.exp)::uuid), 'bags', 500),
      (u->>rec.exp)::uuid, v_ts + interval '2 days');
    perform public.ledger_append('lot', v_lot.code, 'payment_released', jsonb_build_object('to', public.org_of(v_id)),
      (u->>rec.exp)::uuid, v_ts + interval '2 days 1 minute');
  end loop;

  -- ---------------------------------------------------------------
  -- 4. Export consignments (stage 2) to the importer, in date order
  -- ---------------------------------------------------------------
  for rec in select * from (values
    (1, 'exp-amritsar', 'Jebel Ali', 'UAE',  30600, 'disputed',    '2026-10-05'::date, 22),
    (2, 'exp-amritsar', 'Jebel Ali', 'UAE',  30200, 'delivered',   '2026-10-20'::date, 18),
    (3, 'exporter',     'Jebel Ali', 'UAE',  31800, 'escrow_held', '2026-11-18'::date, 14),
    (4, 'exp-amritsar', 'Sohar',     'Oman', 31000, 'listed',      '2026-11-26'::date, 14)
  ) t(n, exp, port, country, price, state, created, transit_days)
  loop
    v_ts := (rec.created::timestamp + time '15:00') at time zone 'Asia/Kolkata';
    select max(l.grade), array_agg(l.code order by l.code), sum(l.quantity_t) into v_grade, v_codes, v_qty
    from seed_lots s join public.lots l on l.id = s.lot_id
    where s.cons = rec.n;

    insert into public.consignments (code, exporter_id, destination_port, destination_country, ask_price_per_t, grade, status, created_at)
    values ('CC-X-' || lpad(nextval('public.consignment_code_seq')::text, 4, '0'), (u->>rec.exp)::uuid,
            rec.port, rec.country, rec.price, v_grade, 'listed', v_ts)
    returning * into v_c;

    for v_lot in select l.* from seed_lots s join public.lots l on l.id = s.lot_id
                 where s.cons = rec.n order by l.code loop
      insert into public.consignment_lots (consignment_id, lot_id) values (v_c.id, v_lot.id);
      update public.lots set status = 'in_consignment' where id = v_lot.id;
      perform public.ledger_append('lot', v_lot.code, 'added_to_consignment', jsonb_build_object('consignment', v_c.code),
        v_c.exporter_id, v_ts);
    end loop;

    perform public.ledger_append('consignment', v_c.code, 'created', jsonb_build_object(
      'exporter', public.org_of(v_c.exporter_id), 'lots', to_jsonb(v_codes), 'quantity_t', v_qty,
      'grade', v_grade, 'destination', rec.port), v_c.exporter_id, v_ts);
    perform public.ledger_append('consignment', v_c.code, 'listed', jsonb_build_object('market', 'foreign buyers'),
      v_c.exporter_id, v_ts + interval '5 minutes');
    continue when rec.state = 'listed';

    v_ts := v_ts + interval '6 days';
    v_total := v_qty * rec.price;
    insert into public.orders (stage, consignment_id, seller_id, buyer_id, qty_t, price_per_t, total, platform_fee, escrow_status, created_at)
    values (2, v_c.id, v_c.exporter_id, v_buyer, v_qty, rec.price, v_total,
            round(v_total * v_cfg.platform_fee_pct / 100), 'held', v_ts)
    returning * into v_ord;
    update public.consignments set status = 'escrow_held', buyer_id = v_buyer where id = v_c.id;
    perform public.ledger_append('consignment', v_c.code, 'sold', jsonb_build_object(
      'from', public.org_of(v_c.exporter_id), 'to', public.org_of(v_buyer), 'stage', 2, 'order', v_ord.id), v_buyer, v_ts);
    perform public.ledger_append('consignment', v_c.code, 'escrow_held', jsonb_build_object('escrow', 'held (simulated)'),
      v_buyer, v_ts + interval '1 minute');
    continue when rec.state = 'escrow_held';

    v_ts := v_ts + interval '4 days';
    update public.consignments set status = 'shipped' where id = v_c.id;
    perform public.ledger_append('consignment', v_c.code, 'shipped', jsonb_build_object(
      'from_port', 'Mundra', 'to_port', rec.port, 'vessel', case rec.n when 1 then 'MV Gulf Pearl' else 'MV Arabian Star' end),
      (u->>'admin')::uuid, v_ts);

    v_ts := v_ts + make_interval(days => rec.transit_days);
    update public.consignments set status = 'delivered' where id = v_c.id;
    perform public.ledger_append('consignment', v_c.code, 'delivered', jsonb_build_object('port', rec.port),
      (u->>'admin')::uuid, v_ts);
    continue when rec.state = 'delivered';

    v_ts := v_ts + interval '2 days';
    update public.consignments set status = 'disputed',
      dispute_reason = 'Moisture 13.1% on 2 of 60 sampled bags at discharge vs certified ≤ 12%. Requesting joint survey.'
      where id = v_c.id;
    update public.orders set escrow_status = 'disputed' where id = v_ord.id;
    for v_lot in select l.* from public.lots l join public.consignment_lots cl on cl.lot_id = l.id where cl.consignment_id = v_c.id order by l.code loop
      update public.lots set flagged = true where id = v_lot.id;
      perform public.ledger_append('lot', v_lot.code, 'flagged', jsonb_build_object('consignment', v_c.code, 'reason', 'buyer dispute'),
        v_buyer, v_ts);
    end loop;
    perform public.ledger_append('consignment', v_c.code, 'disputed', jsonb_build_object(
      'reason', 'Moisture 13.1% on 2 of 60 sampled bags at discharge vs certified ≤ 12%. Requesting joint survey.',
      'escrow', 'held pending review'), v_buyer, v_ts);
  end loop;

  return 'Demo data reset: ' || (select count(*) from public.lots) || ' lots from '
         || (select count(distinct farmer_id) from public.lots) || ' FPOs, '
         || (select count(*) from public.lots where status = 'listed') || ' listed, '
         || (select count(*) from public.consignments) || ' consignments, '
         || (select count(*) from public.ledger) || ' ledger events';
end $$;

revoke all on function public.reset_demo() from public, anon;
grant execute on function public.reset_demo() to authenticated;

