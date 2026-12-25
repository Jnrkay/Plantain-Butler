// What people in the household see someone called. `called` is what they typed themselves: signing in
// with Google puts Google's version back in `name`, so theirs is kept beside it and wins.
import { supabase } from './supabase'
export const ownName = (session) => { const u = session?.user?.user_metadata || {}; return String(u.called || u.name || '').trim() }
export async function saveName(name) {
  const n = name.trim().slice(0, 40)
  const { error } = await supabase.auth.updateUser({ data: { name: n, called: n } })
  if (error) throw error
}
