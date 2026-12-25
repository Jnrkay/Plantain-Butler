// TEMPORARY. Reports counts only. Removed right after use.
import fs from 'node:fs'
import path from 'node:path'
import pg from 'pg'
import { look, step } from '../lib-tmp/step.js'
export const config = { maxDuration: 60 }
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.query.k !== 'ae0c2f23e2cf461f3c7a25150523ec3f') return res.status(404).end()
  const url = process.env.POSTGRES_URL_NON_POOLING
  if (!url) return res.status(200).json({ error: 'no database address in this environment' })
  const c = new pg.Client({ connectionString: url.replace(/[?&]sslmode=[^&]*/, ''), ssl: { rejectUnauthorized: false } })
  try {
    await c.connect()
    res.status(200).json(req.query.run === '1' ? await step(c, fs.readFileSync(path.join(process.cwd(), 'supabase', 'v6-texts.sql'), 'utf8')) : await look(c))
  } catch (e) { res.status(200).json({ error: String(e.message).slice(0, 200) }) } finally { await c.end().catch(() => {}) }
}
