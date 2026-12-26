// Runs once a day on a Vercel schedule (see vercel.json) so the free Supabase
// project never looks idle and gets paused. Private: only Vercel's scheduler can call it.
import { handleSchedule } from '@vercel/schedules'
import { SUPABASE_URL as PUBLIC_URL, SUPABASE_ANON_KEY as PUBLIC_KEY } from '../src/lib/supabaseConfig.js'

const SUPABASE_URL = (process.env.SUPABASE_URL || PUBLIC_URL).replace(/\/$/, '')
const SUPABASE_KEY = process.env.SUPABASE_ANON_KEY || PUBLIC_KEY

export const POST = handleSchedule(async (metadata) => {
  // A real query against Postgres. Every table is closed to anyone signed out, so this asks the one
  // question that is open to them, about a link that does not exist. It finds nothing and changes nothing.
  const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/open_text_link`, {
    method: 'POST', headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_token: 'keepalive', p_hash: '' }),
  })
  if (!r.ok) throw new Error(`Supabase answered ${r.status}`)
  console.log(`keepalive ${metadata.executionId}: Supabase ok`)
})
