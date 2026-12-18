import { fileTypes, garage, type Entry, type Garage, recognize } from './care'
async function reader() {
  const { createWorker } = await import('tesseract.js')
  const root = location.origin + '/reader/'
  return createWorker('rus', 1, {
    workerPath: root + 'worker.js',
    corePath: root + 'core.js',
    langPath: root,
    workerBlobURL: false,
    cacheMethod: 'none',
  })
}
async function pdfText(file: File, ocr: (img: HTMLCanvasElement) => Promise<string>) {
  const url = '/reader/pdf.mjs'
  const pdf: typeof import('pdfjs-dist') = await import(/* webpackIgnore: true */ url)
  pdf.GlobalWorkerOptions.workerSrc = '/reader/pdf.worker.mjs'
  const loading = pdf.getDocument({ data: await file.arrayBuffer(), useSystemFonts: true })
  try {
    const doc = await loading.promise
    let text = ''
    for (let i = 1; i <= Math.min(5, doc.numPages); i++) {
      const page = await doc.getPage(i)
      const items = (await page.getTextContent()).items
      const raw = items.map((x) => ('str' in x ? x.str : '')).join(' ')
      if (raw.trim().length < 15) {
        const rect = page.getViewport({ scale: 1 })
        const viewport = page.getViewport({ scale: 1900 / Math.max(rect.width, rect.height) })
        const canvas = document.createElement('canvas')
        canvas.width = viewport.width
        canvas.height = viewport.height
        await page.render({ canvas, viewport }).promise
        text += ' ' + (await ocr(canvas))
        canvas.width = 0
      } else text += ' ' + raw
      page.cleanup()
    }
    return text
  } finally {
    await loading.destroy()
  }
}
// On the second pass remove long grid lines that OCR can mistake for digits.
function clearTableLines(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d')!
  const { width, height } = canvas
  const pixels = ctx.getImageData(0, 0, width, height)
  const { data } = pixels
  const mask = new Uint8Array(width * height)
  function markLines(rows: number, cols: number, across: number, down: number) {
    for (let row = 0; row < rows; row++) {
      let start = 0
      for (let col = 0; col <= cols; col++) {
        const pos = row * down + col * across
        if (col < cols && data[pos * 4] < 185) continue
        if (col - start > 55) {
          for (let i = start; i < col; i++) {
            const index = row * down + i * across
            mask[index - down] = mask[index] = mask[index + down] = 1
          }
        }
        start = col + 1
      }
    }
  }
  markLines(height, width, 1, width)
  markLines(width, height, width, 1)
  for (let i = 0; i < mask.length; i++) {
    if (mask[i]) data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = 255
  }
  ctx.putImageData(pixels, 0, 0)
}

export async function scan(file: File) {
  let worker: Awaited<ReturnType<typeof reader>> | undefined
  async function ocr(image: HTMLCanvasElement) {
    worker ??= await reader()
    let { data } = await worker.recognize(image)
    const table = /итого (работ|материал)|по заказу/i.test(data.text)
    if (data.confidence < 75 || (table && recognize(data.text).amount === undefined)) {
      if (table) clearTableLines(image)
      const ctx = image.getContext('2d')!
      ctx.filter = 'grayscale(1) contrast(160%)'
      ctx.drawImage(image, 0, 0)
      const retry = await worker.recognize(image)
      if (table && data.confidence >= 50 && retry.data.confidence >= 50)
        return data.text + ' ' + retry.data.text
      if (retry.data.confidence > data.confidence) data = retry.data
    }
    if (data.confidence < 50) return ''
    return data.text
  }
  try {
    if (file.type === 'application/pdf') return recognize(await pdfText(file, ocr))
    const img = await createImageBitmap(file)
    const canvas = document.createElement('canvas')
    const scale = Math.min(2, 2100 / Math.max(img.width, img.height))
    canvas.width = img.width * scale
    canvas.height = img.height * scale
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = 'white'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    img.close()
    return recognize(await ocr(canvas))
  } finally {
    await worker?.terminate()
  }
}
export async function attachment(file: File): Promise<NonNullable<Entry['file']>> {
  if (file.size > 12 * 1024 * 1024 || !file.size)
    throw Error('Размер файла должен быть от 1 байта до 12 МБ')
  const type = fileTypes.find((t) => t === file.type)
  if (!type) throw Error('Выберите PDF, JPEG, PNG или WebP')
  const data = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result).split(',')[1])
    reader.onerror = () => reject(Error('Не удалось прочитать файл'))
    reader.readAsDataURL(file)
  })
  return { type, data }
}
export function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.download = name
  a.href = url
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 60000)
}
export function original(e: Pick<Entry, 'file' | 'name'>) {
  if (!e.file) return
  const bytes = Uint8Array.from(atob(e.file.data), (s) => s.charCodeAt(0))
  download(new Blob([bytes], { type: e.file.type }), e.name + '.' + e.file.type.split('/')[1])
}
const encoder = new TextEncoder()
async function key(password: string, salt: Uint8Array<ArrayBuffer>) {
  if (password.length < 10) throw Error('Для копии нужно не менее 10 символов')
  const base = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, [
    'deriveKey',
  ])
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', iterations: 600000, hash: 'SHA-256', salt },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
}
export async function backup(g: Garage, password: string) {
  const salt = crypto.getRandomValues(new Uint8Array(16)),
    iv = crypto.getRandomValues(new Uint8Array(12))
  const bytes = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    await key(password, salt),
    encoder.encode(JSON.stringify(g)),
  )
  return new Blob([salt, iv, bytes], { type: 'application/octet-stream' })
}
export async function restore(file: Blob, password: string) {
  const bytes = new Uint8Array(await file.arrayBuffer())
  const data = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: bytes.slice(16, 28) },
    await key(password, bytes.slice(0, 16)),
    bytes.slice(28),
  )
  return garage.parse(JSON.parse(new TextDecoder().decode(data)))
}

// A JPEG re-encode removes metadata and limits the local model's input.
export async function scanWithQwen(file: NonNullable<Entry['file']>) {
  const src = await fetch('data:' + file.type + ';base64,' + file.data)
  const canvas = document.createElement('canvas')
  if (file.type === 'application/pdf') {
    const url = '/reader/pdf.mjs'
    const pdf: typeof import('pdfjs-dist') = await import(/* webpackIgnore: true */ url)
    pdf.GlobalWorkerOptions.workerSrc = '/reader/pdf.worker.mjs'
    const loading = pdf.getDocument({ data: await src.arrayBuffer(), useSystemFonts: true })
    try {
      const page = await (await loading.promise).getPage(1)
      const rect = page.getViewport({ scale: 1 })
      const viewport = page.getViewport({ scale: 1700 / Math.max(rect.width, rect.height) })
      canvas.width = viewport.width
      canvas.height = viewport.height
      await page.render({ canvas, viewport }).promise
    } finally {
      await loading.destroy()
    }
  } else {
    const img = await createImageBitmap(await src.blob())
    const scale = Math.min(1, 1700 / Math.max(img.width, img.height))
    canvas.width = img.width * scale
    canvas.height = img.height * scale
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = 'white'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    img.close()
  }
  const jpeg = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject()), 'image/jpeg', 0.91),
  )
  const response = await fetch('/api/qwen', {
    method: 'POST',
    body: jpeg,
    signal: AbortSignal.timeout(125000),
  })
  if (!response.ok) throw Error('Qwen')
  return (await response.json()) as ReturnType<typeof recognize>
}
