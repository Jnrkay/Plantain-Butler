// Imported history: payments from an old app, a bank statement or a notebook.
// They are ordinary payments with an old "logged" moment and no wallet, so they show up in charts,
// search and habits without ever moving a balance. `source` says which import they came from.
export const LOGGED = '2000-01-01T00:00:00+00:00'
export const isImported = (x) => typeof x?.source === 'string' && x.source.startsWith('import:')
export const importOf = (x) => (isImported(x) ? x.source.slice(7) : '')

// On the phone each one is kept as a short list rather than a full row
export const packRow = (e) => [e.id, e.kind === 'in' ? 1 : 0, e.title, e.amount, e.currency, e.base, e.potId || 0, e.category || 0, e.date, importOf(e), e.oneOff ? 1 : 0]
export const unpackRow = ([id, inn, title, amount, currency, base, potId, category, date, from, once]) => ({
  id, kind: inn ? 'in' : 'out', title, amount, currency, base, walletId: null, toWalletId: null, toAmount: null, potId: potId || null, toPotId: null,
  category: category || '', store: '', oneOff: !!once, billId: null, source: `import:${from}`, date, loggedAt: LOGGED, createdBy: null,
})

// A short fingerprint of a string (cyrb53)
export function hash(s) {
  let a = 0xdeadbeef, b = 0x41c6ce57
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677) }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909)
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909)
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36)
}
