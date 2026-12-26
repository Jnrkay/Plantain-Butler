// Feedback from the app, passed on to the team's Google Sheet through the form that feeds it.
// - Only signed-in people can send, and the name and email come from their account, never from the request.
// - FEEDBACK_FORM is the form's "pre-filled link", with each answer filled in with the name of what goes there:
//     https://docs.google.com/forms/d/e/…/viewform?usp=pp_url&entry.1=type&entry.2=message&entry.3=from&entry.4=app
import { SUPABASE_URL as PUBLIC_URL, SUPABASE_ANON_KEY as PUBLIC_KEY } from '../src/lib/supabaseConfig.js'

const SUPABASE_URL = (process.env.SUPABASE_URL || PUBLIC_URL).replace(/\/$/, '')
const SUPABASE_KEY = process.env.SUPABASE_ANON_KEY || PUBLIC_KEY
export const TYPES = ['Idea', 'Problem', 'Other']
const PER_HOUR = 10, sent = new Map()

async function verifyUser(token) {
  const r = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${token}` } })
  if (!r.ok) return null
  const u = await r.json()
  return u?.id ? u : null
}

// Which question on the form takes which part
export function readForm(link) {
  try {
    const u = new URL(link)
    if (u.origin !== 'https://docs.google.com' || !/^\/forms\/d\/e\/[\w-]+\/(viewform|formResponse)$/.test(u.pathname)) return null
    const fields = Object.fromEntries([...u.searchParams].filter(([k]) => /^entry\.\d+$/.test(k)).map(([k, v]) => [v.trim().toLowerCase(), k]))
    return fields.message ? { url: `${u.origin}${u.pathname.replace('viewform', 'formResponse')}`, fields } : null
  } catch { return null }
}
// A sheet runs anything that starts like a formula, so those get a quote mark in front
export const plain = (v, max) => String(v ?? '').replace(/\r\n?/g, '\n').replace(/[^\P{Cc}\n]/gu, '').trim().slice(0, max).replace(/^(?=[=+\-@])/, "'")

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })
  const token = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '')
  const user = token ? await verifyUser(token).catch(() => null) : null
  if (!user) return res.status(401).json({ error: 'Your session expired. Sign in again.' })

  const form = readForm(process.env.FEEDBACK_FORM)
  if (!form) return res.status(501).json({ error: 'Feedback is not switched on yet.' })
  const message = plain(req.body?.message, 3000), type = TYPES.includes(req.body?.type) ? req.body.type : 'Other'
  if (!message) return res.status(400).json({ error: 'Write something first.' })

  const now = Date.now(), mine = (sent.get(user.id) || []).filter((t) => now - t < 3600e3)
  if (mine.length >= PER_HOUR) return res.status(429).json({ error: 'That is a lot of feedback. Try again in an hour.' })

  const u = user.user_metadata || {}, name = u.called || u.name || ''
  const parts = { type, message, from: req.body?.reply === true ? plain([name, user.email].filter(Boolean).join(', '), 200) : '', app: plain(req.body?.app, 120) }
  const body = new URLSearchParams(Object.entries(parts).filter(([k, v]) => form.fields[k] && v).map(([k, v]) => [form.fields[k], v]))
  try {
    const r = await fetch(form.url, { method: 'POST', body, signal: AbortSignal.timeout(9000) })
    if (!r.ok || /ServiceLogin|accounts\.google\.com/.test(r.url || '')) throw new Error(`form ${r.status}`)
  } catch (e) {
    console.error('feedback not saved', String(e.message).slice(0, 80))
    return res.status(502).json({ error: 'Could not send that. Try again in a moment.' })
  }
  sent.set(user.id, [...mine, now])
  return res.status(200).json({ ok: true })
}
