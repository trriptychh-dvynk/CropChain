# Crop Chain

**Setting the standard for every crop, from farm to fork.**

A farm-to-foreign-buyer marketplace for export-grade Punjab wheat. Every 25 t lot is sampled, lab-tested, graded A/B/C, sealed onto a tamper-evident ledger and given a QR **Crop Passport**. Trading happens in two stages: FPO → exporter (lots), then exporter → foreign buyer (consignments, with simulated escrow).

Live: https://trriptychh-dvynk.github.io/CropChain/

Stack: Vite + React + TypeScript + Tailwind · Supabase (Postgres, Auth, RLS) · GitHub Pages (HashRouter).

---

## One-time setup

### 1. Supabase project
1. Create a project at supabase.com.
2. **Authentication → Sign In / Providers → Email**: turn **off** "Confirm email" so jury sign-ups work instantly.
3. **SQL editor**: run these files in order (paste each one in and click Run):
   1. `supabase/schema.sql` (tables, ledger, all trade functions; also enables `pgcrypto`)
   2. `supabase/policies.sql` (Row Level Security)

### 2. Demo users (local only, needs the service-role key)
```bash
cp .env.example .env
# edit .env: set VITE_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (Project Settings → API)
npm install
npm run demo:users
```
`.env` is gitignored. **Never commit the service-role key or put it in a `VITE_` variable.**

### 3. Seed data
In the SQL editor, run `supabase/seed.sql`. It defines `reset_demo()` and runs it. Admin → Demo tools → "Reset demo data" calls the same function.

> If you ever re-run `schema.sql`, re-run `npm run demo:users` and then `seed.sql`.

### 4. Frontend config
`.env.production` holds `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` for the deployed build. The anon key is public by design; RLS is what protects the data. You can override both with repo **Actions variables** of the same names.

### 5. Deploy
Push to `main`. `.github/workflows/static.yml` runs `npm ci && npm run build` and deploys `dist/` to Pages (Settings → Pages → Source: **GitHub Actions**).

Local dev: `npm run dev` (needs `.env` or `.env.local` with the two `VITE_` values).

---

## Demo accounts
The landing page "Try as…" buttons and the role switcher sign into these. All of them use the password `CropChainDemo#2026` (fictional demo users only).

| Role | Email | Org |
|---|---|---|
| Farmer / FPO | demo-farmer@example.com | Sutlej Kisan FPO, Ludhiana |
| Exporter | demo-exporter@example.com | Five Rivers Agri Exports |
| Buyer | demo-buyer@example.com | Gulf Crescent Milling LLC, Jebel Ali |
| Admin | demo-admin@example.com | Crop Chain Ops & QA |

Five more FPOs, two more exporters and two more buyers are seeded as counterparties.

## Jury walkthrough (~5 min)
The home page is the public marketplace (harvest lots + export consignments). Anyone can browse; buying needs an account.
1. **Try as Farmer** → Test & sell → register a lot → **Simulate lab test** → grade → list at ₹26,500/t.
2. **Try as Wholesaler** → Marketplace → filter Grade A → open the lot → **Buy this lot** → order tracking page (payment held).
3. Switch to **Farmer** → Orders → open the sale → **Mark dispatched**. Switch to **Wholesaler** → Orders → **Confirm receipt → release payment**.
4. Wholesaler → Export listings → **Build consignment** with owned lots → Jebel Ali → list.
5. **Try as Importer** → Marketplace → Export consignments → open it → view each lot's passport → **Buy now** → escrow held.
6. **Admin** → Shipments → open it → **Mark shipped** → **Mark delivered**.
7. **Importer** → Orders → consignment → verify page shows **Record intact ✓** → **Confirm quality → release funds**.
8. (Bonus) **Admin → Demo → Tamper** with a lot → its verify page shows **Record changed ✗** → Restore.

Seeded delivery tracking: one of Five Rivers' lot orders awaits dispatch, one is on the road. Seeded consignment states: `CC-X-0001` disputed, `CC-X-0002` delivered (awaiting release), `CC-X-0003` escrow held, `CC-X-0004` listed.

---

## How it works

**Grading** (draft standard v0.1): `src/lib/grading.ts → gradeLot()` is the single pure function the UI uses. `public.grade_lot()` in `schema.sql` mirrors it and is the authority for saved grades. Keep the two in step. Grade C cannot be listed for export.

**Ledger:** each lot and consignment has its own hash chain in `public.ledger`: `hash = sha256(prev_hash || '|' || payload_text)` (pgcrypto), where `payload_text` is the exact JSON string hashed and the genesis `prev_hash` is 64 zeros. Every state change goes through a `security definer` function that appends to the chain. The verify page re-computes the chain in the browser with Web Crypto. It also compares the live lab values against the sealed `lab_result` event, which is how the tamper demo is caught. In the UI this is called a *permissioned ledger*, not a blockchain.

**Security:** RLS is on for every table, and clients get `SELECT` only, scoped per role. All writes go through role-checked RPCs. `anon` can call only `verify_lot(code)` and `verify_consignment(code)`. Admin is granted only through `app_metadata`, which the service-role script sets; a public sign-up can't become admin.

**Lifecycles:**
- Lot: `registered → testing → graded → listed → sold → in_consignment`
- Lot order (stage 1): `placed → dispatched → received`; payment held until received
- Consignment: `draft → listed → escrow_held → shipped → delivered → released` (or `disputed` → resolved `released` / `refunded`)
- Fees (demo assumptions in `app_config`): 1% platform fee per trade, ₹9,000 certificate fee per lot.

Out of scope: real payments, real lab/API integration, public blockchain, IoT/cold chain, other crops.

Team: Divyank (CEO), Arundhathi (Product & Design), Monika (COO), NIFT Mumbai.
