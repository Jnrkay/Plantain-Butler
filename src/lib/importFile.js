// Opens the file someone picked and hands its contents to importer.js
import { callButler, parseJson, textOf } from './ai'
import { LOT, LOTS, PHOTO_PROMPT, applySort, fromLines, fromPhoto, fromRows, fromText, sortPrompt } from './importer'
import { prepareImage } from './media'
import { loadPdf, loadSheets } from './readers'

export const ACCEPT = '.csv,.tsv,.txt,.xlsx,.xls,.xlsm,.ods,.pdf,.ofx,.qfx,.qif,image/*'
const stop = (why) => Object.assign(new Error(why), { why })

// Throws an error with `why`: big, reader, photo, ai, password, wrong password or open
export async function readFile(file, { now, ai, password }) {
  const n = file.name.toLowerCase()
  if (file.size > 15e6) throw stop('big')
  if (/^image\//.test(file.type) || /\.(jpe?g|png|heic|webp)$/.test(n)) {
    if (!ai) throw stop('ai')
    try {
      const { blocks } = await prepareImage(file, 1568)
      return fromPhoto(textOf(await callButler({ max_tokens: 2048, messages: [{ role: 'user', content: [...blocks, { type: 'text', text: PHOTO_PROMPT(now) }] }] })), file.name, now)
    } catch (e) { throw Object.assign(stop('photo'), { detail: e.message }) }
  }
  if (/\.pdf$/.test(n) || file.type === 'application/pdf') {
    let pdf
    try { pdf = await loadPdf() } catch { throw stop('reader') }
    try {
      const doc = await pdf.getDocument({ data: await file.arrayBuffer(), password, isEvalSupported: false }).promise, lines = []
      for (let i = 1; i <= Math.min(doc.numPages, 80); i++) {
        const by = []
        for (const x of (await (await doc.getPage(i)).getTextContent()).items) {
          if (!x.str?.trim()) continue
          const y = x.transform[5]; let l = by.find((r) => Math.abs(r.y - y) < 3)
          if (!l) by.push((l = { y, x: [] }))
          l.x.push([x.transform[4], x.str])
        }
        by.sort((a, b) => b.y - a.y).forEach((l) => lines.push(l.x.sort((a, b) => a[0] - b[0]).map((x) => x[1]).join('  ')))
      }
      return { name: file.name, ...fromLines(lines.join('\n'), now) }
    } catch (e) { throw stop(e?.name === 'PasswordException' ? (password ? 'wrong password' : 'password') : 'open') }
  }
  if (/\.(xlsx|xls|xlsm|ods)$/.test(n)) {
    let X
    try { X = await loadSheets() } catch { throw stop('reader') }
    try {
      const book = X.read(await file.arrayBuffer(), { cellDates: false }), sheets = book.SheetNames.map((k) => X.utils.sheet_to_json(book.Sheets[k], { header: 1, raw: true, defval: '' }))
      return fromRows(sheets.sort((a, b) => b.length - a.length)[0] || [], file.name, now)
    } catch { throw stop('open') }
  }
  return fromText(await file.text(), file.name, now)
}

// Sorts the names with the AI, a lot at a time. What it cannot place keeps the app's own guess.
export async function sortWithAI(m, groups, sorted, live) {
  for (let i = 0; i < LOTS && i * LOT < groups.length; i++) {
    const lot = groups.slice(i * LOT, (i + 1) * LOT), p = sortPrompt(m, lot)
    const list = parseJson(textOf(await callButler({ max_tokens: 2048, system: p.system, messages: [{ role: 'user', content: p.user }] })))
    if (!live()) return
    applySort(m, lot, list, sorted)
  }
}
