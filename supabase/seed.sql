-- =====================================================================
-- Crop Chain — demo seed (fictional FPOs, exporters and buyers)
-- Defines reset_demo() and runs it. Admin → "Reset demo data" calls it too.
-- Prerequisite: `npm run demo:users` has created the demo accounts.
-- Every seeded event goes through ledger_append, so the hash chains are real.
-- =====================================================================

create or replace function public.reset_demo() returns text
language plpgsql security definer set search_path = public, extensions as $$
declare
  u        jsonb := '{}'::jsonb;
  rec      record;
  v_id     uuid;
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
  lot_ids  jsonb := '{}'::jsonb;   -- n -> lot uuid
begin
  -- Only admins (or the SQL editor, where auth.uid() is null) may reset
  if auth.uid() is not null and not public.is_admin() then raise exception 'Admins only'; end if;

  for rec in select * from (values
      ('farmer','demo-farmer@example.com'), ('fpo-khanna','demo-fpo-khanna@example.com'),
      ('fpo-amritsar','demo-fpo-amritsar@example.com'), ('fpo-moga','demo-fpo-moga@example.com'),
      ('fpo-patiala','demo-fpo-patiala@example.com'), ('fpo-sangrur','demo-fpo-sangrur@example.com'),
      ('exporter','demo-exporter@example.com'), ('exp-amritsar','demo-exp-amritsar@example.com'),
      ('exp-doaba','demo-exp-doaba@example.com'), ('buyer','demo-buyer@example.com'),
      ('buyer-ctg','demo-buyer-ctg@example.com'), ('buyer-jkt','demo-buyer-jkt@example.com'),
      ('admin','demo-admin@example.com')) t(k, email)
  loop
    select id into v_id from auth.users where email = rec.email;
    if v_id is null then
      raise exception 'Demo user % is missing — run `npm run demo:users` first', rec.email;
    end if;
    if not exists (select 1 from public.profiles where id = v_id and onboarding_done) then
      raise exception 'Profile for % is not filled — re-run `npm run demo:users`', rec.email;
    end if;
    u := u || jsonb_build_object(rec.k, v_id);
  end loop;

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
  -- 25 lots, 2026 rabi harvest. state: registered | testing | graded | listed | sold | consign
  -- ---------------------------------------------------------------
  for rec in select * from (values
    ( 1,'farmer',      'HD-3086','2026-04-14'::date,11.4,12.6,79.1,0.3,0.6,true ,'consign','exp-doaba',   26400,'2026-07-08'::date),
    ( 2,'farmer',      'PBW-826','2026-04-16'::date,11.6,12.3,78.6,0.4,0.8,true ,'sold',   'exporter',    26600,'2026-09-12'::date),
    ( 3,'farmer',      'HD-3086','2026-04-18'::date,11.3,12.9,79.4,0.3,0.5,true ,'listed', null,          26800,null),
    ( 4,'farmer',      'PBW-826','2026-04-20'::date,12.2,11.4,77.2,0.7,1.4,true ,'graded', null,          null, null),
    ( 5,'farmer',      'HD-2967','2026-04-22'::date,13.2,10.9,75.6,1.3,2.6,true ,'graded', null,          null, null),
    ( 6,'farmer',      'HD-3086','2026-05-08'::date,null,null,null,null,null,null,'testing',null,          null, null),
    ( 7,'farmer',      'PBW-826','2026-05-12'::date,null,null,null,null,null,null,'registered',null,       null, null),
    ( 8,'fpo-khanna',  'HD-3086','2026-04-12'::date,11.5,12.4,78.9,0.4,0.7,true ,'consign','exp-doaba',   26300,'2026-07-15'::date),
    ( 9,'fpo-khanna',  'PBW-826','2026-04-15'::date,12.1,11.6,77.4,0.8,1.3,true ,'consign','exp-doaba',   25600,'2026-07-15'::date),
    (10,'fpo-khanna',  'DBW-187','2026-04-19'::date,12.3,11.1,76.8,0.6,1.6,true ,'listed', null,          25900,null),
    (11,'fpo-khanna',  'HD-3086','2026-04-21'::date,11.7,12.2,78.4,0.5,0.9,true ,'consign','exporter',    26500,'2026-09-20'::date),
    (12,'fpo-amritsar','PBW-826','2026-04-17'::date,12.0,11.8,77.9,0.7,1.2,true ,'consign','exp-amritsar',25700,'2026-08-30'::date),
    (13,'fpo-amritsar','HD-3086','2026-04-19'::date,11.4,13.1,79.6,0.3,0.6,true ,'consign','exp-amritsar',26700,'2026-08-30'::date),
    (14,'fpo-amritsar','HD-3086','2026-04-24'::date,11.8,12.5,78.7,0.4,0.8,true ,'consign','exp-amritsar',26500,'2026-10-28'::date),
    (15,'fpo-amritsar','DBW-187','2026-04-27'::date,11.5,12.7,79.0,0.3,0.7,true ,'listed', null,          26600,null),
    (16,'fpo-moga',    'HD-3086','2026-04-13'::date,11.3,12.8,79.3,0.2,0.5,true ,'consign','exporter',    26700,'2026-10-02'::date),
    (17,'fpo-moga',    'PBW-826','2026-04-16'::date,11.6,12.4,78.8,0.4,0.7,true ,'consign','exporter',    26500,'2026-10-02'::date),
    (18,'fpo-moga',    'HD-2967','2026-04-22'::date,11.7,12.1,78.3,0.5,0.9,true ,'sold',   'exporter',    26200,'2026-10-14'::date),
    (19,'fpo-moga',    'PBW-725','2026-04-25'::date,12.2,11.0,76.8,0.8,1.6,false,'graded', null,          null, null),
    (20,'fpo-patiala', 'PBW-826','2026-04-18'::date,11.6,12.2,78.5,0.4,0.8,true ,'sold',   'exporter',    26300,'2026-10-09'::date),
    (21,'fpo-patiala', 'HD-3086','2026-04-20'::date,11.5,12.6,78.9,0.4,0.6,true ,'consign','exporter',    26600,'2026-10-09'::date),
    (22,'fpo-patiala', 'DBW-187','2026-04-23'::date,12.1,11.2,76.9,0.7,1.4,true ,'consign','exp-amritsar',25400,'2026-10-28'::date),
    (23,'fpo-patiala', 'PBW-826','2026-04-28'::date,12.4,10.9,76.5,0.9,1.8,true ,'listed', null,          25700,null),
    (24,'fpo-sangrur', 'HD-3086','2026-04-15'::date,11.4,12.3,78.5,0.4,0.8,true ,'consign','exp-doaba',   26400,'2026-07-22'::date),
    (25,'fpo-sangrur', 'PBW-826','2026-04-21'::date,12.2,11.7,77.3,0.6,1.3,true ,'consign','exp-amritsar',25800,'2026-08-30'::date)
  ) t(n, fpo, variety, harvest, m, p, tw, fm, dmg, res, state, exp, price, sale_date)
  loop
    v_id := (u->>rec.fpo)::uuid;
    v_t0 := ((rec.harvest + 2)::timestamp + time '09:30') at time zone 'Asia/Kolkata';
    insert into public.lots (code, farmer_id, owner_id, fpo_name, district, village, variety, harvest_date, created_at)
    select 'CC-W26-' || lpad(nextval('public.lot_code_seq')::text, 4, '0'), v_id, v_id,
           pr.org_name, pr.district, pr.village, rec.variety, rec.harvest, v_t0
    from public.profiles pr where pr.id = v_id
    returning * into v_lot;
    lot_ids := lot_ids || jsonb_build_object(rec.n::text, v_lot.id);

    perform public.ledger_append('lot', v_lot.code, 'registered', jsonb_build_object(
      'fpo', v_lot.fpo_name, 'district', v_lot.district, 'village', v_lot.village, 'variety', v_lot.variety,
      'harvest_date', v_lot.harvest_date, 'quantity_t', v_lot.quantity_t, 'bags', v_lot.bags), v_id, v_t0);
    continue when rec.state = 'registered';

    update public.lots set status = 'testing' where id = v_lot.id;
    perform public.ledger_append('lot', v_lot.code, 'sample_sealed', jsonb_build_object(
      'lab', 'PAU Ludhiana QA lab (NABL)', 'sample', 'composite, 500 bags'), v_id, v_t0 + interval '1 day');
    continue when rec.state = 'testing';

    v_grade := public.grade_lot(rec.m, rec.p, rec.tw, rec.fm, rec.dmg, rec.res);
    insert into public.lab_results (lot_id, moisture, protein, test_weight, foreign_matter, damaged, residue_pass, lab_name, is_simulated, tested_at)
    values (v_lot.id, rec.m, rec.p, rec.tw, rec.fm, rec.dmg, rec.res, v_lab, false, v_t0 + interval '4 days');
    update public.lots set status = 'graded', grade = v_grade where id = v_lot.id;
    perform public.ledger_append('lot', v_lot.code, 'lab_result', jsonb_build_object(
      'moisture', rec.m, 'protein', rec.p, 'test_weight', rec.tw,
      'foreign_matter', rec.fm, 'damaged', rec.dmg, 'residue_pass', rec.res,
      'lab', v_lab, 'simulated', false, 'grade', v_grade, 'standard', 'draft v0.1'),
      (u->>'admin')::uuid, v_t0 + interval '4 days');
    continue when rec.state = 'graded';

    update public.lots set status = 'listed', ask_price_per_t = rec.price where id = v_lot.id;
    perform public.ledger_append('lot', v_lot.code, 'listed', jsonb_build_object('grade', v_grade, 'market', 'exporters'),
      v_id, v_t0 + interval '6 days');
    continue when rec.state = 'listed';

    -- stage 1 sale to an exporter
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

    -- delivery tracking: lot 18 still awaiting dispatch, lot 20 on the road, the rest received & paid
    continue when rec.n = 18;
    update public.orders set fulfilment = 'dispatched', dispatched_at = v_ts + interval '1 day',
           vehicle_no = 'PB-' || lpad((10 + rec.n)::text, 2, '0') || '-' || (4100 + rec.n * 37)::text
     where id = v_ord.id returning * into v_ord;
    perform public.ledger_append('lot', v_lot.code, 'dispatched', jsonb_build_object('order', v_ord.id, 'vehicle', v_ord.vehicle_no, 'bags', 500),
      v_id, v_ts + interval '1 day');
    continue when rec.n = 20;
    update public.orders set fulfilment = 'received', received_at = v_ts + interval '2 days', escrow_status = 'released' where id = v_ord.id;
    perform public.ledger_append('lot', v_lot.code, 'received', jsonb_build_object('order', v_ord.id, 'by', public.org_of((u->>rec.exp)::uuid), 'bags', 500),
      (u->>rec.exp)::uuid, v_ts + interval '2 days');
    perform public.ledger_append('lot', v_lot.code, 'payment_released', jsonb_build_object('to', public.org_of(v_id)),
      (u->>rec.exp)::uuid, v_ts + interval '2 days 1 minute');
  end loop;

  -- ---------------------------------------------------------------
  -- Consignments (stage 2), in chronological order
  -- ---------------------------------------------------------------
  for rec in select * from (values
    (1, 'exp-amritsar', 'Jakarta (Tanjung Priok)', 'Indonesia',  30600, 'disputed',    'buyer-jkt', '2026-10-05'::date, array[12,13,25], 22),
    (2, 'exp-doaba',    'Chittagong',              'Bangladesh', 30200, 'delivered',   'buyer-ctg', '2026-10-20'::date, array[1,8,9,24],  18),
    (3, 'exporter',     'Jebel Ali',               'UAE',        31800, 'escrow_held', 'buyer',     '2026-11-18'::date, array[11,16,17,21], 14),
    (4, 'exp-amritsar', 'Jebel Ali',               'UAE',        31000, 'listed',      null,        '2026-11-26'::date, array[14,22],     14)
  ) t(n, exp, port, country, price, state, buyer, created, lots, transit_days)
  loop
    v_ts := (rec.created::timestamp + time '15:00') at time zone 'Asia/Kolkata';
    select max(grade), array_agg(code order by code), sum(quantity_t) into v_grade, v_codes, v_qty
    from public.lots where id in (select (lot_ids->>x::text)::uuid from unnest(rec.lots) x);

    insert into public.consignments (code, exporter_id, destination_port, destination_country, ask_price_per_t, grade, status, created_at)
    values ('CC-X-' || lpad(nextval('public.consignment_code_seq')::text, 4, '0'), (u->>rec.exp)::uuid,
            rec.port, rec.country, rec.price, v_grade, 'listed', v_ts)
    returning * into v_c;

    for v_lot in select * from public.lots where id in (select (lot_ids->>x::text)::uuid from unnest(rec.lots) x) order by code loop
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

    -- sold into escrow
    v_ts := v_ts + interval '6 days';
    v_total := v_qty * rec.price;
    insert into public.orders (stage, consignment_id, seller_id, buyer_id, qty_t, price_per_t, total, platform_fee, escrow_status, created_at)
    values (2, v_c.id, v_c.exporter_id, (u->>rec.buyer)::uuid, v_qty, rec.price, v_total,
            round(v_total * v_cfg.platform_fee_pct / 100), 'held', v_ts)
    returning * into v_ord;
    update public.consignments set status = 'escrow_held', buyer_id = (u->>rec.buyer)::uuid where id = v_c.id;
    perform public.ledger_append('consignment', v_c.code, 'sold', jsonb_build_object(
      'from', public.org_of(v_c.exporter_id), 'to', public.org_of((u->>rec.buyer)::uuid), 'stage', 2, 'order', v_ord.id),
      (u->>rec.buyer)::uuid, v_ts);
    perform public.ledger_append('consignment', v_c.code, 'escrow_held', jsonb_build_object('escrow', 'held (simulated)'),
      (u->>rec.buyer)::uuid, v_ts + interval '1 minute');
    continue when rec.state = 'escrow_held';

    v_ts := v_ts + interval '4 days';
    update public.consignments set status = 'shipped' where id = v_c.id;
    perform public.ledger_append('consignment', v_c.code, 'shipped', jsonb_build_object(
      'from_port', 'Mundra', 'to_port', rec.port, 'vessel', case rec.n when 1 then 'MV Sunda Pearl' else 'MV Bengal Star' end),
      (u->>'admin')::uuid, v_ts);

    v_ts := v_ts + make_interval(days => rec.transit_days);
    update public.consignments set status = 'delivered' where id = v_c.id;
    perform public.ledger_append('consignment', v_c.code, 'delivered', jsonb_build_object('port', rec.port),
      (u->>'admin')::uuid, v_ts);
    continue when rec.state = 'delivered';

    -- disputed
    v_ts := v_ts + interval '2 days';
    update public.consignments set status = 'disputed',
      dispute_reason = 'Moisture 13.1% on 2 of 60 sampled bags at discharge vs certified ≤ 12%. Requesting joint survey.'
      where id = v_c.id;
    update public.orders set escrow_status = 'disputed' where id = v_ord.id;
    for v_lot in select l.* from public.lots l join public.consignment_lots cl on cl.lot_id = l.id where cl.consignment_id = v_c.id order by l.code loop
      update public.lots set flagged = true where id = v_lot.id;
      perform public.ledger_append('lot', v_lot.code, 'flagged', jsonb_build_object('consignment', v_c.code, 'reason', 'buyer dispute'),
        (u->>rec.buyer)::uuid, v_ts);
    end loop;
    perform public.ledger_append('consignment', v_c.code, 'disputed', jsonb_build_object(
      'reason', 'Moisture 13.1% on 2 of 60 sampled bags at discharge vs certified ≤ 12%. Requesting joint survey.',
      'escrow', 'held pending review'), (u->>rec.buyer)::uuid, v_ts);
  end loop;

  return 'Demo data reset: ' || (select count(*) from public.lots) || ' lots, '
         || (select count(*) from public.consignments) || ' consignments, '
         || (select count(*) from public.ledger) || ' ledger events';
end $$;

revoke all on function public.reset_demo() from public, anon;
grant execute on function public.reset_demo() to authenticated;

select public.reset_demo();
