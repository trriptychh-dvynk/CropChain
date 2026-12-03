/**
 * Creates (or updates) the demo users in Supabase Auth.
 * RUN LOCALLY ONLY. Needs the service-role key in a gitignored .env:
 *
 *   VITE_SUPABASE_URL=https://xxxx.supabase.co
 *   SUPABASE_SERVICE_ROLE_KEY=...      (never commit, never prefix with VITE_)
 *
 *   npm run demo:users
 *
 * Then run supabase/seed.sql in the SQL editor to fill their profiles and the demo data.
 */
import 'dotenv/config'
import { createClient } from '@supabase/supabase-js'
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from '../src/lib/demo.ts'

const url = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
const anonKey = process.env.VITE_SUPABASE_ANON_KEY
if (!url || !serviceKey || !anonKey) {
  console.error('Missing VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY or SUPABASE_SERVICE_ROLE_KEY in .env')
  process.exit(1)
}

const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })

async function main() {
  const existing = new Map<string, string>()
  for (let page = 1; page < 20; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 })
    if (error) throw error
    data.users.forEach((u) => u.email && existing.set(u.email, u.id))
    if (data.users.length < 200) break
  }

  for (const a of DEMO_ACCOUNTS) {
    const attrs = {
      email: a.email,
      password: DEMO_PASSWORD,
      email_confirm: true,
      user_metadata: { role: a.role === 'admin' ? 'farmer' : a.role, display_name: a.display_name },
      app_metadata: { role: a.role, is_demo: true },
    }
    let id = existing.get(a.email)
    if (id) {
      const { error } = await admin.auth.admin.updateUserById(id, attrs)
      if (error) throw error
      console.log(`updated  ${a.role.padEnd(8)} ${a.email}`)
    } else {
      const { data, error } = await admin.auth.admin.createUser(attrs)
      if (error) throw error
      id = data.user.id
      console.log(`created  ${a.role.padEnd(8)} ${a.email}`)
    }
    // Fill the profile by signing in as the user and calling the same onboarding RPC the app uses.
    // (Works even when the service role has no direct table grants, as on newer Supabase projects.)
    const userClient = createClient(url!, anonKey!, { auth: { persistSession: false, autoRefreshToken: false } })
    const { error: sErr } = await userClient.auth.signInWithPassword({ email: a.email, password: DEMO_PASSWORD })
    if (sErr) throw new Error(`sign-in for ${a.email}: ${sErr.message}`)
    const { error: pErr } = await userClient.rpc('complete_onboarding', {
      p: { display_name: a.display_name, org_name: a.org_name, ...a.profile },
    })
    if (pErr) throw new Error(`profile for ${a.email}: ${pErr.message} — did you run setup.sql first?`)
    void id
  }
  // Load the demo story by calling reset_demo() as the demo admin
  const adminAcct = DEMO_ACCOUNTS.find((a) => a.role === 'admin')!
  const adminClient = createClient(url!, anonKey!, { auth: { persistSession: false, autoRefreshToken: false } })
  const { error: aErr } = await adminClient.auth.signInWithPassword({ email: adminAcct.email, password: DEMO_PASSWORD })
  if (aErr) throw aErr
  const { data: msg, error: rErr } = await adminClient.rpc('reset_demo')
  if (rErr) throw new Error(`reset_demo: ${rErr.message}`)
  console.log(`\n${msg}`)
}

main().catch((e) => {
  console.error(e)
  process.exit(1)
})
