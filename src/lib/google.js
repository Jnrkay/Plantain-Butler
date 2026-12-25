// Signing in with Google comes straight back here, so Google's screen names this app's own address and
// not the database's. Without a client ID, or on any other address, the sign in goes through Supabase.
import { googleUrl, readReturn } from './googleReturn'
import { supabase } from './supabase'
export const CLIENT_ID = '328553787640-8qaqajig228kr1t53cc0mvfgd9ep59rf.apps.googleusercontent.com'
const HOME = 'https://plantain-butler.vercel.app', PATH = '/signin', KEY = 'pb-google'
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('')
const random = () => hex(crypto.getRandomValues(new Uint8Array(32)))

export async function startGoogle() {
  if (!CLIENT_ID || window.location.origin !== HOME) return supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: window.location.origin } })
  const nonce = random(), state = random()
  localStorage.setItem(KEY, JSON.stringify({ nonce, state, at: Date.now() }))
  window.location.assign(googleUrl({ id: CLIENT_ID, back: HOME + PATH, state, nonce: hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(nonce))) }))
  return { error: null }
}

let back = null
export function takeGoogle() {
  if (window.location.pathname !== PATH) return
  let asked = null
  try { asked = JSON.parse(localStorage.getItem(KEY)); localStorage.removeItem(KEY) } catch { /* storage blocked */ }
  back = readReturn(window.location.hash, asked)
  window.history.replaceState(null, '', '/')
}
export const returned = () => { const b = back; back = null; return b }
export const finishGoogle = ({ token, nonce }) => supabase.auth.signInWithIdToken({ provider: 'google', token, nonce })
