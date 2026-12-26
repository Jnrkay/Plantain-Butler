// Stands in for the database and sign in, so the prototype is the real app with nothing behind it.
import { readText, sameText, splitTexts } from '../src/lib/texts.js'
import { AMA, KOFI, NEW, USERS, seed } from './data.js'

const T = seed(), users = structuredClone(USERS), heard = new Set()
let who = AMA
const uid = () => crypto.randomUUID?.() || `${Date.now()}${Math.random()}`, later = (x, ms = 60) => new Promise((ok) => setTimeout(() => ok(x), ms))
const userOf = (u) => (u ? { id: u.id, aud: 'authenticated', email: u.email, user_metadata: { ...u.meta }, app_metadata: {} } : null)
const session = () => (who ? { access_token: 'demo', refresh_token: 'demo', expires_at: 4e9, user: userOf(users[who]) } : null)
const tell = (e) => heard.forEach((f) => f(e, session()))
const enter = async (id) => { who = id; await later(); tell('SIGNED_IN'); return { data: { session: session(), user: userOf(users[who]) }, error: null } }

const KEY = { text_sources: ['user_id', 'source'], text_rules: ['user_id', 'key', 'household_id'], text_links: ['user_id'], member_settings: ['household_id', 'user_id'] }
const PRIVATE = ['inbox', 'text_sources', 'text_rules', 'text_links', 'butler_chats']
function from(table) {
  const q = { op: 'select', rows: null, tests: [], sort: null, cut: null, one: '' }
  const run = async () => {
    await later(null, 30)
    const all = (T[table] ||= []), hit = (r) => (!PRIVATE.includes(table) || r.user_id === who) && q.tests.every((t) => t(r)), now = new Date().toISOString()
    let out = []
    if (q.op === 'insert' || q.op === 'upsert') {
      for (const row of [].concat(q.rows)) {
        const keys = KEY[table] || ['id'], old = q.op === 'upsert' && all.find((r) => keys.every((k) => r[k] === row[k]))
        if (old) { Object.assign(old, row, { updated_at: now }); out.push(old) } else { const r = { created_at: now, updated_at: now, created_by: who, user_id: who, ...(KEY[table] ? {} : { id: uid() }), ...row }; all.push(r); out.push(r) }
      }
    } else if (q.op === 'update') { out = all.filter(hit); out.forEach((r) => Object.assign(r, q.rows, { updated_at: now })) } else if (q.op === 'delete') T[table] = all.filter((r) => !hit(r))
    else {
      out = all.filter(hit)
      if (q.sort) out = [...out].sort((a, b) => (a[q.sort[0]] < b[q.sort[0]] ? -1 : a[q.sort[0]] > b[q.sort[0]] ? 1 : 0) * (q.sort[1] ? 1 : -1))
      if (q.cut) out = out.slice(q.cut[0], q.cut[1])
    }
    out = structuredClone(out)
    return { data: q.one ? out[0] ?? null : out, error: q.one === 'single' && !out.length ? { message: 'No rows' } : null, status: 200 }
  }
  const b = {
    select: () => b, insert: (r) => { q.op = 'insert'; q.rows = r; return b }, upsert: (r) => { q.op = 'upsert'; q.rows = r; return b }, update: (r) => { q.op = 'update'; q.rows = r; return b }, delete: () => { q.op = 'delete'; return b },
    eq: (k, v) => { q.tests.push((r) => r[k] === v); return b }, in: (k, l) => { q.tests.push((r) => l.includes(r[k])); return b }, or: () => b,
    like: (k, v) => { q.tests.push((r) => String(r[k] || '').startsWith(v.replace('%', ''))); return b }, not: (k, _op, v) => { q.tests.push((r) => !String(r[k] || '').startsWith(v.replace('%', ''))); return b },
    order: (k, o) => { q.sort ||= [k, o?.ascending !== false]; return b }, range: (x, y) => { q.cut = [x, y + 1]; return b }, limit: (x) => { q.cut = [0, x]; return b },
    single: () => { q.one = 'single'; return b }, maybeSingle: () => { q.one = 'maybe'; return b }, then: (ok, no) => run().then(ok, no),
  }
  return b
}

const members = [{ user_id: AMA, role: 'owner' }, { user_id: KOFI, role: 'member', name: 'Kofi Mensah', email: 'kofi@example.com' }]
const RPC = {
  ensure_household: () => users[who].homes.household, ensure_personal: () => users[who].homes.personal,
  list_members: () => (who === AMA ? members.map((m) => ({ joined_at: '2026-01-01T00:00:00Z', ...m, is_me: m.user_id === who, ...(m.user_id === who ? { name: users[who].meta.name, email: users[who].email } : {}) })) : [{ user_id: who, role: 'owner', name: users[who].meta.name || '', email: users[who].email, is_me: true, joined_at: '2026-01-01T00:00:00Z' }]),
  create_invite: () => ({ code: 'KWA234', expires_at: new Date(Date.now() + 7 * 864e5).toISOString() }), join_household: () => ({ status: 'invalid' }), leave_household: () => ({ status: 'owner' }),
  remove_member: ({ p_user }) => { const i = members.findIndex((m) => m.user_id === p_user); if (i > 0) members.splice(i, 1); return { status: 'ok' } },
  new_text_link: () => { T.text_links = [{ user_id: who, created_at: new Date().toISOString(), last_at: null }]; return 'this-is-the-prototype' }, delete_account: () => ({ status: 'ok' }),
}
const auth = {
  getSession: async () => ({ data: { session: session() }, error: null }), getUser: async () => later({ data: { user: userOf(users[who]) }, error: null }), refreshSession: async () => ({ data: { session: session() }, error: null }),
  onAuthStateChange: (f) => { heard.add(f); return { data: { subscription: { unsubscribe: () => heard.delete(f) } } } },
  updateUser: async ({ data }) => { Object.assign(users[who].meta, data || {}); await later(); tell('USER_UPDATED'); return { data: { user: userOf(users[who]) }, error: null } },
  // Signing in opens Ama's account. Creating one starts from nothing, through the setup steps.
  signInWithPassword: () => enter(AMA), signInWithOAuth: () => enter(AMA), signInWithIdToken: () => enter(AMA), verifyOtp: () => enter(AMA), setSession: () => enter(AMA),
  signUp: ({ email }) => { users[NEW].email = email || users[NEW].email; return enter(NEW) }, signInWithOtp: async () => later({ data: {}, error: null }), resend: async () => later({ data: {}, error: null }),
  signOut: async () => { who = null; await later(); tell('SIGNED_OUT'); return { error: null } },
}
export const supabase = { auth, from, rpc: async (name, args = {}) => later({ data: RPC[name]?.(args) ?? null, error: null }) }
export const accessToken = async () => (who ? 'demo' : null)

// What the server does with a pasted text, without the AI
export async function pasteTexts(raw) {
  const count = { added: 0, seen: 0, balance: 0, ignored: 0, unknown: 0 }
  for (const t of splitTexts(raw || '')) {
    const x = readText(t, { own: users[who].meta.name || '' }), hash = sameText(t)
    if (!x) { count.unknown++; continue }
    if (x.type === 'ignore') { count.ignored++; continue }
    const s = T.text_sources.find((y) => y.user_id === who && y.source === x.source), at = x.at || new Date().toISOString()
    if (!s) T.text_sources.push({ user_id: who, source: x.source, label: x.label || x.source, household_id: null, wallet_id: null, balance: x.balance ?? null, balance_at: x.balance != null ? at : null })
    if (x.type !== 'payment') { count.balance++; continue }
    if (T.inbox.some((y) => y.user_id === who && y.hash === hash)) { count.seen++; continue }
    T.inbox.push({ id: uid(), user_id: who, household_id: s?.household_id || null, source: x.source, kind: x.kind, title: x.title || '', party: x.party || '', key: x.key || '', amount: x.amount, fee: x.fee || 0, currency: x.currency || 'GHS', balance: x.balance ?? null, happened_at: at, created_at: new Date().toISOString(), note: x.note || null, hash, status: 'new', entry_id: null })
    count.added++
  }
  return count
}
