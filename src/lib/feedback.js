// Sends a note to the team. The server adds the name and email, and only when they ask for a reply.
import { accessToken } from './supabase'

// Shown in Settings once the Google Sheet behind it is taking answers
export const FEEDBACK_ON = false

const build = () => (document.querySelector('script[src*="/assets/index-"]')?.src.match(/index-([\w-]+)\.js/) || [])[1] || 'dev'
const phone = () => {
  const u = navigator.userAgent, kind = /iPhone/.test(u) ? 'iPhone' : /iPad/.test(u) || (/Mac/.test(u) && navigator.maxTouchPoints > 1) ? 'iPad' : /Android/.test(u) ? 'Android' : /Mac/.test(u) ? 'Mac' : /Windows/.test(u) ? 'Windows' : 'Other'
  return `${kind}, ${matchMedia('(display-mode: standalone)').matches || navigator.standalone ? 'Home Screen' : 'browser'}`
}
export async function sendFeedback({ type, message, reply }) {
  const token = await accessToken()
  let res
  try {
    res = await fetch('/api/feedback', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ type, message, reply, app: `${phone()}, version ${build()}` }) })
  } catch { throw new Error('You are offline. Your message is kept here, so you can send it later.') }
  if (res.ok) return
  const d = await res.json().catch(() => ({}))
  throw new Error(d.error || 'Could not send that. Try again in a moment.')
}
