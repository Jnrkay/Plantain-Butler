// The question sent to Google and the answer that comes back
const TEN = 10 * 60e3
export const googleUrl = ({ id, back, state, nonce }) => `https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({ client_id: id, redirect_uri: back, response_type: 'id_token', scope: 'openid email profile', state, nonce, prompt: 'select_account' })}`
// What came back, if it is the answer to the question this phone asked
export function readReturn(hash, asked, now = Date.now()) {
  const q = new URLSearchParams(String(hash || '').replace(/^#/, ''))
  if (!q.get('id_token') && !q.get('error')) return null
  if (!asked || q.get('state') !== asked.state || now - asked.at > TEN) return { error: 'That sign in ran out of time. Try again.' }
  if (q.get('error')) return { error: q.get('error') === 'access_denied' ? '' : 'Google could not sign you in. Try again.' }
  return { token: q.get('id_token'), nonce: asked.nonce }
}
