// Exchange rates, refreshed once a day. The last good set is kept on the phone, so the
// app always has rates offline; a new install starts from the ones shipped with the app.
import { useEffect, useState } from 'react'
import { CURRENCIES } from './currencies'
import { staticRates } from './money'

const KEY = 'pb-rates'
const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) } catch { return null } }
const merge = (r) => ({ ...staticRates(), ...(r || {}), GHS: 1 })

export function useRates() {
  const [rates, setRates] = useState(() => merge(read()?.rates))
  useEffect(() => {
    if (Date.now() - (read()?.at || 0) < 12 * 3600e3) return
    fetch('/api/rates').then((r) => (r.ok ? r.json() : null)).then((d) => {
      const ok = Object.fromEntries(Object.entries(d?.rates || {}).filter(([c, v]) => CURRENCIES[c] && Number.isFinite(v) && v > 0))
      if (Object.keys(ok).length < 20) return
      localStorage.setItem(KEY, JSON.stringify({ at: Date.now(), rates: ok }))
      setRates(merge(ok))
    }).catch(() => {})
  }, [])
  return rates
}
