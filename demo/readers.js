// The prototype is one page, so the Excel and PDF readers come from a public library site instead
const from = 'https://cdnjs.cloudflare.com/ajax/libs/'
const load = (u) => new Promise((ok, no) => { if (document.querySelector(`script[src="${u}"]`)) return ok(); const s = document.createElement('script'); s.src = u; s.onload = ok; s.onerror = () => { s.remove(); no(new Error('library')) }; document.head.append(s) })
export const loadSheets = async () => { await load(`${from}xlsx/0.18.5/xlsx.full.min.js`); return window.XLSX }
export const loadPdf = async () => { await load(`${from}pdf.js/3.11.174/pdf.min.js`); window.pdfjsLib.GlobalWorkerOptions.workerSrc = `${from}pdf.js/3.11.174/pdf.worker.min.js`; return window.pdfjsLib }
