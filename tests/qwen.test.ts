import { test, expect, vi, afterEach } from 'vitest'
import { GET, POST } from '../app/api/qwen/route'
afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})
const host = '127.0.0.1:17861'
function request(origin = 'http://' + host, size = '3') {
  return new Request('http://' + host + '/api/qwen', {
    method: 'POST',
    headers: {
      host,
      origin,
      'sec-fetch-site': 'same-origin',
      'Content-Type': 'image/jpeg',
      'Content-Length': size,
    },
    body: new Uint8Array([255, 216, 255]),
  })
}
test('Public server and wrong origins cannot access local Qwen', async () => {
  vi.stubEnv('AUTO_QWEN_TOKEN', '')
  expect((await GET(request()).json()).enabled).toBe(false)
  expect((await POST(request())).status).toBe(403)
  vi.stubEnv('AUTO_QWEN_TOKEN', 'test')
  expect((await POST(request('https://example.com'))).status).toBe(403)
  expect((await POST(request(undefined, '4000000'))).status).toBe(413)
})
test('Inference errors stay local and raw OCR is not returned', async () => {
  vi.stubEnv('AUTO_QWEN_TOKEN', 'test')
  const send = vi
    .fn()
    .mockRejectedValueOnce(Error('failed'))
    .mockResolvedValueOnce(
      Response.json({ choices: [{ message: { content: 'Заказ-наряд Итого 3500 Личное' } }] }),
    )
  vi.stubGlobal('fetch', send)
  expect((await POST(request())).status).toBe(503)
  const info = await (await POST(request())).json()
  expect(info).toMatchObject({ amount: 3500, category: 'Ремонт' })
  expect(JSON.stringify(info)).not.toContain('Личное')
  expect(send.mock.calls[0][0]).toBe('http://127.0.0.1:17862/v1/chat/completions')
})
