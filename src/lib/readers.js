// The two big readers, for Excel files and PDFs. They are only fetched when someone picks such a file.
export const loadSheets = () => import('@e965/xlsx')
export async function loadPdf() {
  const [pdf, worker] = await Promise.all([import('pdfjs-dist/legacy/build/pdf.min.mjs'), import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url')])
  pdf.GlobalWorkerOptions.workerSrc = worker.default
  return pdf
}
