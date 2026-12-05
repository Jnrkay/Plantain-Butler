// Runs once a day on a Vercel schedule (see vercel.json) so the free Supabase
// project never looks idle and gets paused. Private: only Vercel's scheduler can call it.
import { handleSchedule } from '@vercel/schedules'
import { SUPABASE_URL as PUBLIC_URL, SUPABASE_ANON_KEY as PUBLIC_KEY } from '../src/lib/supabaseConfig.js'

const SUPABASE_URL = (process.env.SUPABASE_URL || PUBLIC_URL).replace(/\/$/, '')
const SUPABASE_KEY = process.env.SUPABASE_ANON_KEY || PUBLIC_KEY

export const POST = handleSchedule(async (metadata) => {
  // A real query against Postgres. Row-level security means it returns no rows, which is fine.
  const r = await fetch(`${SUPABASE_URL}/rest/v1/households?select=id&limit=1`, {
    headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` },
  })
  if (!r.ok) throw new Error(`Supabase answered ${r.status}`)
  console.log(`keepalive ${metadata.executionId}: Supabase ok`)
})
