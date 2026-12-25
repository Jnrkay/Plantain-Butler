// Claude is run by another company, so nothing goes to it until the person says yes. Their answer
// is kept with their account (true, false, or not asked yet) and the server checks it as well.
import { supabase } from './supabase'
export const claudeOf = (session) => session?.user?.user_metadata?.claude
export const ASK = 'pb-ask-claude'
// They may have answered on another phone, which this one only hears about when its session renews
export async function claudeNow() {
  const here = claudeOf((await supabase.auth.getSession()).data.session)
  if (here === true) return true
  try { return claudeOf((await supabase.auth.refreshSession()).data.session) } catch { return here }
}
export async function answerClaude(on) {
  const { error } = await supabase.auth.updateUser({ data: { claude: on, claude_at: new Date().toISOString() } })
  if (error) throw error
}
