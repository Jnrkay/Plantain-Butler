// Reads payment alerts from any app: a bank, a wallet, a card. No AI for the shapes it knows.
// It works from ordinary words and money signs, so it isn't tied to one bank, country or currency.
import { make, squash } from './texts.js'

const CODES = new Set('AED AOA ARS AUD BBD BDT BHD BRL BWP CAD CDF CHF CLP CNY COP CVE CZK DKK DOP DZD EGP ETB EUR GBP GEL GHS GMD GNF HKD HUF IDR ILS INR ISK JMD JOD JPY KES KRW KWD KZT LBP LKR LRD MAD MGA MUR MWK MXN MYR MZN NAD NGN NOK NPR NZD OMR PEN PKR PLN QAR RON RSD RWF SAR SCR SEK SGD SLE THB TND TRY TTD TWD TZS UAH UGX USD UYU VND XAF XOF ZAR ZMW'.split(' '))
const SIGNS = [
  ['GH₵', 'GHS'], ['GH¢', 'GHS'], ['GHC', 'GHS'], ['₵', 'GHS'], ['US$', 'USD'], ['CA$', 'CAD'], ['C$', 'CAD'], ['AU$', 'AUD'], ['A$', 'AUD'], ['NZ$', 'NZD'], ['HK$', 'HKD'], ['S$', 'SGD'], ['R$', 'BRL'], ['MX$', 'MXN'], ['$', 'USD'],
  ['€', 'EUR'], ['£', 'GBP'], ['₦', 'NGN'], ['KSh', 'KES'], ['Ksh', 'KES'], ['KSH', 'KES'], ['TSh', 'TZS'], ['USh', 'UGX'], ['₹', 'INR'], ['Rs.', 'INR'], ['Rs', 'INR'], ['¥', 'JPY'], ['₩', 'KRW'], ['₺', 'TRY'], ['₪', 'ILS'], ['₫', 'VND'], ['฿', 'THB'], ['₱', 'PHP'], ['zł', 'PLN'], ['F CFA', 'XOF'], ['FCFA', 'XOF'], ['CFA', 'XOF'], ['kr', 'SEK'], ['USDT', 'USD'], ['USDC', 'USD'],
]
// Signs that more than one country uses. The wallet the money left settles which one it is.
const SHARED = [[/(?:^|[^A-Za-z])\$/, ['USD', 'CAD', 'AUD', 'NZD', 'SGD', 'HKD', 'MXN', 'NAD', 'JMD', 'TTD', 'LRD', 'ARS', 'CLP', 'COP']], [/£/, ['GBP', 'EGP']], [/¥/, ['JPY', 'CNY']], [/\bRs\b/, ['INR', 'PKR', 'LKR', 'NPR', 'MUR']], [/kr\b/i, ['SEK', 'NOK', 'DKK', 'ISK']], [/CFA/, ['XOF', 'XAF']]]
export function likelyCurrency(note, read, mine) {
  if (!mine || mine === read || new RegExp(`\\b${read}\\b`).test(note || '')) return read
  const s = SHARED.find(([rx, l]) => l.includes(read) && rx.test(note || ''))
  return s?.[1].includes(mine) ? mine : read
}

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const SIGN = SIGNS.map(([s]) => esc(s)).join('|'), THREE = new Set(['KWD', 'BHD', 'OMR', 'JOD', 'TND', 'LYD', 'IQD'])
const N = "\\d{1,3}(?:[ \\u00a0\\u202f]\\d{3})+(?:[.,]\\d{1,2})(?!\\d)|\\d+(?:[,.'’]\\d{2,3})*(?:[.,]\\d{1,2})?(?!\\d)", NS = `\\d{1,3}(?:[ \\u00a0\\u202f]\\d{3})+(?:[.,]\\d{1,2})?(?!\\d)|${N}`
const MONEY = new RegExp(`(?<![A-Za-z])(${SIGN}|[A-Z]{3})\\s?[-+−]?\\s?(${N})|(?<![\\d.,])(${NS})\\s?(${SIGN}|[A-Z]{3}(?![A-Za-z]))|(?<![A-Za-z\\d])([RN])\\s?([1-9]${N.replace(/^\\d\{1,3\}/, '\\d{0,2}').split('|')[0]}|[1-9]\\d*(?:[, ]\\d{3})*[.,]\\d{2}(?!\\d))`, 'g')
export function numberIn(s, currency) {
  const t = String(s).replace(/[ \u00a0\u202f'’]/g, ''), end = t.match(/[.,](\d+)$/)
  if (!end) return Number(t.replace(/[.,]/g, ''))
  const parts = t.split(/[.,]/).length, mixed = t.includes('.') && t.includes(','), decimal = end[1].length < 3 || (THREE.has(currency) && end[0][0] === '.' && parts === 2) || (mixed && end[0][0] !== t.match(/[.,]/)[0])
  if (!decimal) return Number(t.replace(/[.,]/g, ''))
  return Number(`${t.slice(0, end.index).replace(/[.,]/g, '')}.${end[1]}`)
}
const signOf = (s) => SIGNS.find(([x]) => x === s)?.[1] || (CODES.has(s) ? s : null)
export function moneyIn(text) {
  const out = []
  for (const m of String(text || '').matchAll(MONEY)) {
    const currency = m[1] ? signOf(m[1]) : m[4] ? signOf(m[4]) : m[5] === 'R' ? 'ZAR' : 'NGN', amount = numberIn(m[2] || m[3] || m[6], currency)
    if (currency && amount > 0) out.push({ amount, currency, from: m.index, to: m.index + m[0].length, plus: /\+/.test(text.slice(Math.max(0, m.index - 2), m.index + 5)), minus: /[-−]/.test(text.slice(Math.max(0, m.index - 2), m.index + 5)) })
  }
  return out
}
export const hasMoney = (s) => moneyIn(s).length > 0

/* ---------- what happened ---------- */
const CODE = /\b(otp|one[- ]time (?:code|pass\w*|pin)|verification code|security code|passcode|login code|confirm(?:ation)? code)\b/i
const REFUSED = /\b(declined|denied|failed|unsuccessful|rejected|insufficient|couldn['’]?t|could not|can['’]?t be|was not|wasn['’]?t|weren['’]?t able|did not go|didn['’]?t go|blocked|cancell?ed|on hold)\b/i
const WAITING = /\b(requested|requests?|asking for|wants you to|is due|due (?:on|in|by|soon|today|tomorrow)|payment due|reminder|upcoming|will be (?:charged|debited|taken|sent)|renews? (?:on|in|soon)|scheduled|awaiting|to approve|approve (?:this|the)|confirm (?:this|the|your)|statement is|bill is ready|on hold)\b/i
const ADVERT = /\b(offer|up to|win|earn|deal|sale|% off|discount|voucher|promo\w*|limited time|don['’]?t miss|invite|refer|bonus|get \S+ (?:off|free|back)|eligible|apply|loan of|borrow)\b/i
const WE_TOOK = /\b(?:we(?:['’]ve| have)?|has) received your (?:payment|order)|thank(?:s| you) for your (?:payment|order|purchase)|your (?:payment|order) (?:of|to|for) .{0,60}(?:was|is|has been) (?:successful|received|complete)/i
const CAME = /\b(?:received|credited|refund(?:ed)?|deposit(?:ed)?|incoming|money in|paid you|sent you|added to your|landed|salary|cash ?back|topped up|top-up|you(?:['’]ve| have) (?:got|been paid)|reimburse\w*|paid in|credit alert|transfer from)\b/i
const WENT = /\b(?:spent|paid|pay(?:ment)?|purchase[ds]?|bought|debit(?:ed)?|charged?|withdr\w+|sent|transferred|transaction|txn|trxn?|transfer to|money out|card used|used at|taken from|outgoing|direct debit|debit alert|subscription)\b/i
const BALANCE = /(?:\b(?:avail(?:able)?|avbl|new|current|remaining|closing|account)\s+)*\b(?:bal(?:ance)?|limit|funds)\b[^.\n;]{0,24}$/i, AFTER = /^\s*(?:left|remaining|available|in your (?:account|balance|wallet)|balance)\b/i, FEE = /\b(?:fees?|charges?|commission|tax|levy|cost)\b\s*(?:of|was|is|[:,-])?\s*$/i

// Amounts become ¤ before a name is looked for, so they can never be part of one
const STOP = '(?=\\s*(?:[;!?|•·\\n(¤]|,\\s|\\.(?:\\s|$)|\\s[-–—]\\s|$)|\\s+(?:on|with|using|for|via|by|was|were|is|has|from|into|to|at|ref|reference|your|you|card|ending|today|yesterday|successfully|completed|approved|authori[sz]ed|if|and is)\\b)'
const NAME = `([^\\s;!?|\\n(¤][^;!?|\\n(¤]{0,58}?)${STOP}`
const BAD = /^(?:your|you|my|this|us|an? (?:atm|pos|merchant|shop|store|new)|the (?:atm|merchant|shop|store|bank)|account|card|a\/c|acct|bank)\b|^(?:a|an|the)$|^(?:\d{1,2}[:.]\d{2}|\d+$|\d{1,2}[ /-])|^\W*$/i
function partyIn(text, kind) {
  let s = text
  for (const m of moneyIn(text).reverse()) s = `${s.slice(0, m.from)}¤${s.slice(m.to)}`
  const tries = kind === 'in' ? [`\\bfrom ${NAME}`, `^${NAME.replace(STOP, '')}\\s+(?:sent|paid|has sent|has paid|transferred|refunded) you`, `\\bby ${NAME}`] : [`\\bat ${NAME}`, `\\bto ${NAME}`, `\\b(?:with|by) ${NAME}`, `\\bfor ${NAME}`, `\\b(?:paid|sent) ${NAME}`, `\\bfrom ${NAME}`]
  for (const t of tries) for (const m of s.matchAll(new RegExp(t, 'gi'))) {
    const n = squash(m[1]).replace(/[.,:]+$/, '').replace(/\s+(?:upi|pos|ach|imps|neft|vpa|ref\w*)$/i, '')
    if (n.length > 1 && !BAD.test(n)) return n
  }
  // Many banks put the shop in capitals right after the amount
  return (kind === 'out' && s.match(/¤\.?\s+(?:desc:\s*)?([A-Z][A-Z&' -]{2,40}?)\s*(?:\.|,|$)/)?.[1]) || ''
}
const slug = (s) => squash(s).toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]/gu, '').slice(0, 24)
const MAIL = /^(mail|gmail|outlook|yahoo mail|spark|proton ?mail|icloud mail)$/i
// People, not payments. If someone adds one of these by mistake, nothing from it is read.
export const isChat = (app) => /whats ?app|telegram|signal|messenger|instagram|facebook|snapchat|discord|slack|teams|wechat|viber|\bline\b|tiktok|twitter|^x$|threads|facetime|^phone$|photos/i.test(squash(app))
export const isTexts = (app) => /^(messages|imessage|sms)$/i.test(squash(app))

// Which app, whose words, and the card or account it names
function parts({ app = '', title = '', subtitle = '', text = '' }) {
  let a = squash(app), t = squash(title), b = [subtitle, text].map(squash).filter(Boolean).join('. ')
  if (MAIL.test(a)) { a = t; t = '' } // an email alert is from whoever sent it
  const all = [t, b].filter(Boolean).join('. '), card = all.match(/(?:\bending(?: in| with)?|\bcard|\baccount|\bacct\.?|\ba\/c|[*•·xX]{2,}|\.{3,}|…)\s*(?:no\.?|number|ending(?: in| with)?)?\s*[*•·xX.…-]*\s?(\d{4})\b/i)?.[1]
  return { a, t, b, all, label: (a || 'App alerts').slice(0, 40), source: `app:${slug(a) || 'alerts'}${card ? `:${card}` : ''}` }
}
// Returns the same shapes as readText: a payment, something to ignore, or null when it needs a closer look
export function readAlert(alert) {
  const { a, t, b, all, label, source } = parts(alert), found = moneyIn(all)
  if (!found.length || CODE.test(all)) return { type: 'ignore' }
  if (REFUSED.test(all) && !/refund/i.test(all)) return { type: 'ignore' }
  let balance = null, fee = 0
  const main = found.filter((m) => {
    const before = all.slice(Math.max(0, m.from - 60), m.from)
    if (/\b(?:below|under|less than|above|over)\s*$/i.test(before)) return true
    if (BALANCE.test(before) || AFTER.test(all.slice(m.to))) { if (!/\blimit\b[^.\n;]{0,24}$/i.test(before)) balance ??= m.amount; return false }
    if (FEE.test(before)) { fee += m.amount; return false }
    return true
  })
  if (!main.length) return balance != null && !WENT.test(all) && !CAME.test(all) ? { type: 'balance', source, label, balance, at: new Date().toISOString() } : null
  if (/\b(?:below|under|less than|lower than|above|over|exceeds?)\s*$/i.test(all.slice(0, main[0].from)) && !WENT.test(all) && !CAME.test(all)) return { type: 'ignore' }
  if (WAITING.test(all) && !/\b(received|credited|debited|you (?:paid|spent|sent))\b/i.test(all)) return { type: 'ignore' }
  const took = WE_TOOK.test(all), came = !took && CAME.test(all), went = took || WENT.test(all), [m] = main
  // Only an amount, with the shop as the title: how card and wallet apps write it
  const bare = !came && !went && a && t && slug(t) !== slug(a) && !hasMoney(t) && !ADVERT.test(all) && b.slice(0, moneyIn(b)[0]?.from ?? 99).replace(/[^\p{L}]/gu, '').length < 3 && b.length < 60
  if (!came && !went && !bare && !m.plus && !m.minus) return ADVERT.test(all) ? { type: 'ignore' } : null
  if (ADVERT.test(all) && !/\byou(?:['’]ve| have)? (?:just )?(?:paid|spent|sent|received|got)\b|\b(?:credited|debited|purchase|spent|refund(?:ed)?)\b/i.test(all)) return { type: 'ignore' }
  // More than one figure left and no plain way to choose: let someone smarter read it
  const others = main.filter((x) => x !== m && !(x.amount === m.amount && x.currency === m.currency) && !/\($|≈\s?$|=\s?$|~\s?$/.test(all.slice(Math.max(0, x.from - 2), x.from)))
  if (others.length) return null
  const kind = came ? 'in' : went || bare ? (m.plus && !went ? 'in' : 'out') : m.plus ? 'in' : 'out'
  const party = partyIn(b || all, kind) || (t && t !== b && partyIn(t, kind)) || ((bare || !took) && t && slug(t) !== slug(a) && !hasMoney(t) && !BAD.test(t) && !WENT.test(t) && !CAME.test(t) && !/\b(alert|notification|account|card|transaction|money|transfer|deposit|success\w*|confirm\w*|receipt)\b/i.test(t) ? t : '') || (took ? a : '')
  return make(all, { source, label, kind, amount: Math.round((m.amount + (kind === 'out' ? fee : 0)) * 100) / 100, fee: kind === 'out' ? fee : 0, currency: m.currency, balance, party, ref: '', at: null })
}
// What Claude is shown, and what is kept about where it came from
export const alertWords = (alert) => { const p = parts(alert); return { text: `App: ${p.label}\n${p.all}`, words: p.all, source: p.source, label: p.label } }

/* ---------- what the shortcut sends ---------- */
const flat = (v) => (typeof v === 'string' ? v : v && typeof v === 'object' ? Object.values(v).map(flat).filter(Boolean).join('\n') : '')
export function alertIn(body) {
  if (!body || typeof body !== 'object' || (typeof Buffer !== 'undefined' && Buffer.isBuffer(body))) return null
  const got = {}
  for (const [k, v] of Object.entries(body)) {
    const key = k.trim().toLowerCase(), to = /^(app|application|app name|appname)$/.test(key) ? 'app' : /^title$/.test(key) ? 'title' : /^sub ?title$/.test(key) ? 'subtitle' : /^(text|message|body|content)$/.test(key) ? 'text' : null
    if (to) got[to] = flat(v).trim().slice(0, 4000)
  }
  return got.app || got.title ? { app: '', title: '', subtitle: '', text: '', ...got } : null
}
