import { expect, test, vi } from 'vitest'
import worker from '../cloud/worker'
test('Cloudflare asks Qwen using the server binding, limits calls and returns only valid indices', async () => {
  const run = vi
    .fn()
    .mockResolvedValue({ choices: [{ message: { content: '<think>\n</think>\n[2,1,3]' } }] })
  const limit = vi
    .fn()
    .mockResolvedValueOnce({ success: true })
    .mockResolvedValue({ success: false })
  const env = { AI: { run }, LIMIT: { limit } } as unknown as Parameters<typeof worker.fetch>[1]
  const send = () =>
    worker.fetch(
      new Request('https://auto.example/api/analyze', {
        method: 'POST',
        headers: {
          host: 'auto.example',
          origin: 'https://auto.example',
          'sec-fetch-site': 'same-origin',
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          profile: { make: 'HAVAL', model: 'F7', built: 2023, year: 2022, market: 'ru' },
          day: '2026-03-02',
          symptom: 'Стук на неровностях',
          components: [],
        }),
      }),
      env,
    )
  expect(await (await send()).json()).toEqual({ text: '[2,1,3]' })
  expect((await send()).status).toBe(429)
  expect(run).toHaveBeenCalledTimes(1)
  expect(run.mock.calls[0][0]).toBe('@cf/qwen/qwen3.8-27b')
})
