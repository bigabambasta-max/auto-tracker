import { spawn } from 'node:child_process'
import { createHash, randomBytes } from 'node:crypto'
import { createReadStream, createWriteStream, existsSync, mkdirSync, renameSync } from 'node:fs'
import { pipeline } from 'node:stream/promises'
import { setTimeout as delay } from 'node:timers/promises'
import { createServer } from 'node:net'
import { resolve } from 'node:path'
process.chdir(import.meta.dirname)
const windows = process.platform === 'win32'
const host = '127.0.0.1',
  port = 17861,
  url = 'http://' + host + ':' + port
const model = 'Qwen3VL-2B-Instruct-Q4_K_M.gguf',
  vision = 'mmproj-Qwen3VL-2B-Instruct-Q8_0.gguf'
const source = 'https://huggingface.co/Qwen/Qwen3-VL-2B-Instruct-GGUF/resolve/main/'
async function download(file, digest) {
  const target = 'ai/' + file
  const cached = existsSync(target)
  const path = cached ? target : target + '.part'
  if (!cached) {
    console.log('Загрузка', file)
    const response = await fetch(source + file, { signal: AbortSignal.timeout(3600000) })
    if (!response.ok) throw Error('Ошибка загрузки ' + response.status)
    await pipeline(response.body, createWriteStream(path))
  }
  const hash = createHash('sha256')
  for await (const chunk of createReadStream(path)) hash.update(chunk)
  if (hash.digest('hex') !== digest)
    throw Error('Не совпала контрольная сумма. Удалите ' + path + ' и повторите.')
  if (!cached) renameSync(path, target)
}
const children = []
function start(cmd, args, env) {
  const child = spawn(cmd, args, { stdio: 'inherit', windowsHide: true, env })
  children.push(child)
  child.on('error', (e) => {
    console.error(e.message)
    process.exit(1)
  })
  child.on('exit', () => process.exit(1))
}
process.on('exit', () => children.forEach((child) => child.kill()))
process.on('SIGINT', () => process.exit(0))
process.on('SIGTERM', () => process.exit(0))
async function ready(address) {
  for (let attempt = 0; attempt < 120; attempt++) {
    try {
      if ((await fetch(address, { signal: AbortSignal.timeout(1500) })).ok) return
    } catch {}
    await delay(500)
  }
  throw Error('Нет ответа ' + address)
}
async function checkPort(port) {
  const server = createServer()
  await new Promise((ok, fail) =>
    server.once('error', fail).listen(port, host, () => server.close(ok)),
  )
}
async function launch() {
  await checkPort(port)
  const env = { ...process.env, PORT: String(port), HOSTNAME: host, NEXT_TELEMETRY_DISABLED: '1' }
  delete env.AUTO_QWEN_TOKEN
  if (process.argv.includes('--qwen')) {
    await checkPort(17862)
    mkdirSync('ai', { recursive: true })
    console.log('Qwen3-VL. При первом запуске потребуется загрузить 1,55 ГБ.')
    await download(model, '089d75c52f4b7ffc56ba998ffc50aae89fcafc755f9e7208aacca281dca6c2ae')
    await download(vision, 'f9a68fabba69c3b81e153367b2c7521030b0fa8bb0de400c9599c8e6725f9c82')
    env.AUTO_QWEN_TOKEN = randomBytes(32).toString('hex')
    start(
      resolve('ai', windows ? 'llama-server.exe' : 'llama-server'),
      [
        '--host',
        host,
        '--port',
        '17862',
        '-m',
        'ai/' + model,
        '--mmproj',
        'ai/' + vision,
        '--alias',
        'qwen3-vl',
        '-c',
        '4096',
        '-np',
        '1',
        '--image-max-tokens',
        '640',
        '--no-webui',
        '--log-disable',
      ],
      { ...process.env, LLAMA_API_KEY: env.AUTO_QWEN_TOKEN },
    )
    await ready('http://' + host + ':17862/health')
  }
  start(process.execPath, ['server.js'], env)
  await ready(url)
  console.log('AutoMate · ' + url + ' · Для остановки нажмите Ctrl+C')
  console.log('AUTO_TRACKER_READY')
}
launch().catch((e) => {
  console.error(e.message)
  process.exit(1)
})
