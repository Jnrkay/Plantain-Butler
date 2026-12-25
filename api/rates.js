// Today's exchange rates as "cedis for one unit". Public figures, nothing personal is sent.
// Cached for half a day, so the source is asked at most a couple of times a day.
export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).json({ error: 'GET only' })
  try {
    const r = await fetch('https://open.er-api.com/v6/latest/GHS', { signal: AbortSignal.timeout(8000) })
    const d = await r.json()
    if (d?.result !== 'success' || !d.rates) throw new Error('no rates')
    const rates = {}
    for (const [c, v] of Object.entries(d.rates)) if (v > 0) rates[c] = Number((1 / v).toPrecision(8))
    res.setHeader('Cache-Control', 'public, s-maxage=43200, stale-while-revalidate=86400')
    return res.status(200).json({ rates, asOf: d.time_last_update_utc })
  } catch {
    res.setHeader('Cache-Control', 'no-store')
    return res.status(502).json({ error: 'Rates are not available right now' })
  }
}
