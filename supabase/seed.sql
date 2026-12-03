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

select public.reset_demo();
