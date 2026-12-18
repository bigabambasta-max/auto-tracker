import { expect, test } from 'vitest'
import { forecast, schedule, bookFor, warning, books, type Profile } from '../lib/forecast'
const p: Profile = {
  make: 'HAVAL',
  model: 'F7',
  built: 2023,
  year: 2022,
  market: 'ru',
  target: 60000,
  monthly: 1000,
}
test('Production year and market boundaries differ from handbook edition', () => {
  expect(warning(p)).toBe(true)
  expect(warning({ ...p, built: 2024 })).toBe(false)
  expect(bookFor({ ...p, market: 'us' })).toBeUndefined()
  expect(warning({ ...p, market: 'us' })).toBe(false)
  expect(bookFor({ ...p, year: 2023 })).toBeUndefined()
})
test('Schedules match the supported handbook rows', () => {
  for (const b of books) {
    const rows = schedule(b)
    expect(rows.at(-1)?.km).toBe(b.limit * 1000)
    expect(rows.find((x) => x.km === 10000)?.months).toBe(12)
  }
  expect(schedule(bookFor(p)!)[5].name).toContain('свечи')
  expect(schedule(bookFor({ ...p, year: 2026 })!)[0]).toMatchObject({ km: 3000, months: 2 })
})
test('Earlier calendar service, no invented mileage, leap dates and overdue', () => {
  expect(forecast(p, 59000, '2026-01-01')[0].projected).toBe('2026-02-01')
  expect(
    forecast({ ...p, deadline: '2026-01-23' }, 59000, '2026-01-01')[0].projected,
  ).toBeUndefined()
  expect(forecast(p, undefined, '2026-01-01')[0].left).toBeUndefined()
  expect(
    forecast({ ...p, brakeDay: '2024-02-29', brakeKm: 10000 }, 50000, '2026-01-01')[1],
  ).toMatchObject({ day: '2026-02-28', overdue: true })
})
import { POST } from '../app/api/analyze/route'
import { analyze } from '../lib/analyze'
import { question } from '../lib/insight'
import { vi } from 'vitest'
test('Cloud opt-in excludes records and restricts provider to zero price', async () => {
  const prompt = question(
    { ...p, ...{ note: 'secret' } },
    50000,
    '2026-03-02',
    'Стук на неровностях',
    [],
  )
  expect(prompt).not.toContain('secret')
  const mock = vi
    .fn()
    .mockResolvedValue(Response.json({ choices: [{ message: { content: '[2,1,3]' } }] }))
  vi.stubGlobal('fetch', mock)
  try {
    vi.stubEnv('OPENROUTER_API_KEY', 'test-key')
    const res = await POST(request())
    expect(await res.json()).toEqual({ text: '[2,1,3]' })
    expect(mock.mock.calls[0][1].headers.Authorization).toBe('Bearer test-key')
    const body = JSON.parse(mock.mock.calls[0][1].body)
    expect(body.model).toMatch(/:free$/)
    expect(body.provider.max_price).toEqual({ prompt: 0, completion: 0 })
  } finally {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  }
})
import { priorities } from '../lib/insight'
test('Ignore invented diagnoses, duplicates and indices outside the list', () => {
  const symptom = 'Стук на неровностях'
  for (const message of ['Диагноз', '[1,2,2]', '[1,2,5]'])
    expect(() => priorities(message, symptom)).toThrow()
  expect(priorities('[2,1,4]', symptom)).toContain('Стабилизатор')
})
import { advance } from '../lib/forecast'
test('Advance only the exact completed service and discard obsolete date', () => {
  const item = forecast(p, 50000, '2026-02-01')[0]
  expect(advance(p, item, { day: '2026-02-10' }).target).toBe(70000)
  expect(advance(p, { ...item, km: 45000 }, { day: '2026-02-10' })).toEqual(p)
})

function request(extra = {}, site = 'same-origin') {
  return new Request('https://example.org/api/analyze', {
    method: 'POST',
    headers: {
      host: 'example.org',
      origin: 'https://example.org',
      'sec-fetch-site': site,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      profile: p,
      day: '2026-03-02',
      symptom: 'Стук на неровностях',
      components: [],
      ...extra,
    }),
  })
}
test('Server rejects unsafe or excessive requests before generation', async () => {
  const generate = vi.fn().mockResolvedValue('unexpected text')
  const handle = (r: Request, ok = true) => analyze(r, generate, () => ok)
  expect((await handle(request({}, 'cross-site'))).status).toBe(403)
  expect((await handle(request({ prompt: 'anything' }))).status).toBe(400)
  expect((await handle(request({ symptom: 'constructor' }))).status).toBe(400)
  expect((await handle(request({ a: 'x'.repeat(9000) }))).status).toBe(413)
  expect((await handle(request(), false)).status).toBe(429)
  expect(generate).not.toHaveBeenCalled()
  expect((await handle(request())).status).toBe(502)
})
import { areas, custom, parseChecks } from '../lib/insight'
test('Every preset has a short reason for each valid check', () => {
  for (const [symptom, items] of Object.entries(areas)) {
    for (let id = 3; id <= items.length; id++) {
      const check = parseChecks(JSON.stringify([1, 2, id]), symptom)[2]
      expect(check.title).toBe(items[id - 1])
      expect(check.why.length).toBeGreaterThan(30)
    }
  }
})
test('Custom observations only accept bounded structured suggestions', async () => {
  const observation = { symptom: custom, description: 'Плохо греет печка на холостых оборотах' }
  const checks = ['Термостат', 'Радиатор отопителя', 'Уровень антифриза'].map((title) => ({
    title,
    why: 'Температура зависит от циркуляции антифриза.',
  }))
  const generate = vi.fn().mockResolvedValue(JSON.stringify(checks))
  const run = (data: object) => analyze(request(data), generate, () => true)
  for (const data of [
    { symptom: custom },
    { ...observation, description: '     ' },
    { ...observation, description: 'а'.repeat(401) },
    { description: 'Лишний текст' },
  ])
    expect((await run(data)).status).toBe(400)
  expect(generate).not.toHaveBeenCalled()
  expect(await (await run(observation)).json()).toEqual({ text: JSON.stringify(checks) })
  expect(generate.mock.calls[0][0]).toContain(observation.description)
  for (const list of [
    [1, 2, 3],
    checks.slice(1),
    [checks[0], ...checks.slice(0, 2)],
    [{ ...checks[0], why: '<script>опасно' }, ...checks.slice(1)],
  ]) {
    generate.mockResolvedValueOnce(JSON.stringify(list))
    expect((await run(observation)).status).toBe(502)
  }
  expect(parseChecks('[]', custom)).toEqual([])
})
test('Desktop Qwen picks bounded local checks for custom symptoms', () => {
  const prompt = question(p, 50000, '2026-03-02', custom, [], 'Печка плохо греет', true)
  expect(prompt).toContain('радиатор печки')
  expect(parseChecks('[1,2,3]', custom, true, 'Печка плохо греет')[0].title).toContain('Отопитель')
  expect(() => parseChecks('[1,2,999]', custom, true)).toThrow()
  expect(prompt).not.toContain('утечку топлива')
  expect(parseChecks('[]', custom, true)).toEqual([])
})
