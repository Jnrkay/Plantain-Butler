// An invite link carries the household code. It is kept on this phone until the person has an
// account and joins, or for as long as the code itself would last.
const KEY = 'pb-join', WEEK = 7 * 864e5
const clean = (s) => String(s || '').replace(/[^A-Za-z0-9]/g, '').toUpperCase()
export const inviteLink = (origin, code) => `${origin}/?join=${code}`
export const codeIn = (search) => { const c = clean(new URLSearchParams(search).get('join')); return c.length === 6 ? c : '' }
export function takeInvite() {
  if (!/[?&]join=/.test(window.location.search)) return
  const code = codeIn(window.location.search), q = new URLSearchParams(window.location.search)
  q.delete('join')
  if (code) try { localStorage.setItem(KEY, JSON.stringify({ code, at: Date.now() })) } catch { /* storage blocked */ }
  window.history.replaceState(null, '', `${window.location.pathname}${q.size ? `?${q}` : ''}${window.location.hash}`)
}
export const invited = () => { try { const x = JSON.parse(localStorage.getItem(KEY)); return x && Date.now() - x.at < WEEK ? x.code : '' } catch { return '' } }
// The app reloads the account after someone joins. This says why, so setup carries on instead of starting over.
const JOINED = 'pb-joined'
export const markJoined = () => { try { localStorage.setItem(JOINED, '1') } catch { /* storage blocked */ } }
export const justJoined = () => { try { return localStorage.getItem(JOINED) === '1' } catch { return false } }
export const forgetJoined = () => { try { localStorage.removeItem(JOINED) } catch { /* ignore */ } }
export const forgetInvite = () => { try { localStorage.removeItem(KEY) } catch { /* ignore */ } }
