import { mkdirSync, copyFileSync } from 'node:fs'
mkdirSync('public/reader', { recursive: true })
for (const [file, out] of [
  ['tesseract.js/dist/worker.min.js', 'worker.js'],
  ['tesseract.js-core/tesseract-core-lstm.wasm.js', 'core.js'],
  ['@tesseract.js-data/rus/4.0.0_best_int/rus.traineddata.gz', 'rus.traineddata.gz'],
  ['pdfjs-dist/legacy/build/pdf.min.mjs', 'pdf.mjs'],
  ['pdfjs-dist/legacy/build/pdf.worker.min.mjs', 'pdf.worker.mjs'],
  ['tesseract.js/dist/worker.min.js.LICENSE.txt', 'worker.LICENSE.txt'],
  ['pdfjs-dist/LICENSE', 'pdf.LICENSE.txt'],
  ['tesseract.js-core/LICENSE', 'core.LICENSE.txt'],
])
  copyFileSync('node_modules/' + file, 'public/reader/' + out)
