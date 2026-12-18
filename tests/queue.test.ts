import { test, expect, vi } from 'vitest'
import { createQueue } from '../lib/queue'
import { alarms } from '../lib/alerts'
import { empty } from '../lib/care'
test('Local time, earlier mileage and no names on server', () => {
  const g = empty()
  g.tasks.push({
    id: crypto.randomUUID(),
    category: 'ТО',
    name: 'secret',
    km: 1000,
    day: '2027-01-21',
    ahead: 1,
    before: 100,
  })
  const jobs = alarms(g, '2027-01-01', 'Europe/Moscow')
  expect(jobs[1].when).toBe(Date.parse('2027-01-20T06:00Z'))
  expect(JSON.stringify(jobs)).not.toContain('secret')
  expect(alarms({ ...g, km: 1000 })).toMatchObject([{ when: 0, kind: 'due' }])
})
test('Device isolation, cancellation, retry, deduplication and expiry', async () => {
  const q = createQueue(':memory:')
  const a = {
    token: crypto.randomUUID(),
    device: {
      endpoint: 'https://web.push.apple.com/test',
      keys: { auth: 'a'.repeat(22), p256dh: 'b'.repeat(87) },
    },
    alarms: [{ id: crypto.randomUUID() + '-due', when: 100, kind: 'due' as const }],
  }
  const b = {
    ...a,
    token: crypto.randomUUID(),
    device: { ...a.device, endpoint: 'https://web.push.apple.com/other' },
  }
  q.sync(a)
  q.sync(b)
  expect(() => q.sync({ ...a, token: b.token })).toThrow()
  q.sync({ token: b.token, alarms: [] })
  expect(await q.tick(async () => 201, 99)).toEqual([])
  expect(await q.tick(async () => 500, 100)).toEqual(['waiting'])
  q.sync(a)
  expect(await q.tick(async () => 201, 101)).toEqual([])
  expect(await q.tick(async () => 201, 130000)).toEqual(['sent'])
  q.sync(a)
  expect(await q.tick(async () => 201)).toEqual([])
  q.sync(b)
  expect(await q.tick(async () => 410)).toEqual(['expired'])
  expect(await q.tick(async () => 201)).toEqual([])
  q.close()
})
test('test push status reports provider rejection, rate limit and removal', async () => {
  const q = createQueue(':memory:')
  const d = {
    token: crypto.randomUUID(),
    device: {
      endpoint: 'https://web.push.apple.com/check',
      keys: { auth: 'a'.repeat(22), p256dh: 'b'.repeat(87) },
    },
    alarms: [],
    test: true,
  }
  expect(q.sync(d)).toBe(true)
  expect(q.sync(d)).toBe(false)
  expect(q.testStatus(d.token)).toBe('pending')
  await q.tick(async () => 400)
  expect(q.testStatus(d.token)).toBe('failed')
  q.sync({ token: d.token, alarms: [] })
  expect(q.testStatus(d.token)).toBe('expired')
  q.close()
})
import { windowAt, hours, deliverySchema } from '../lib/window'
test('Overnight windows, legacy time, unsafe zone and identical endpoints', () => {
  expect(hours({ ...empty(), hour: 20 }).start).toBe(1200)
  const delivery = { hours: { start: 1320, end: 360 }, zone: 'Europe/Moscow' }
  expect(windowAt(Date.parse('2027-01-02T20:00Z'), delivery)).toEqual({
    inside: true,
    until: Date.parse('2027-01-03T03:00Z'),
  })
  expect(windowAt(Date.parse('2027-01-02T03:00Z'), delivery).inside).toBe(false)
  expect(deliverySchema.safeParse({ ...delivery, zone: 'bad-zone' }).success).toBe(false)
  expect(deliverySchema.safeParse({ ...delivery, hours: { start: 10, end: 10 } }).success).toBe(
    false,
  )
})
test('Mileage alerts wait until start and retry only during allowed time', async () => {
  const q = createQueue(':memory:')
  const g = empty()
  g.hours = { start: 600, end: 601 }
  g.km = 100
  g.tasks = [
    {
      name: 'Диагностика',
      category: 'Ремонт',
      km: 100,
      id: crypto.randomUUID(),
      before: 0,
      ahead: 0,
    },
  ]
  const delivery = { hours: g.hours, zone: 'Europe/Moscow' }
  const data = {
    token: crypto.randomUUID(),
    device: {
      endpoint: 'https://web.push.apple.com/check',
      keys: { auth: 'a'.repeat(22), p256dh: 'b'.repeat(87) },
    },
    alarms: alarms(g),
    delivery,
  }
  q.sync(data)
  const start = Date.parse('2027-05-01T07:00Z')
  expect(await q.tick(async () => 201, start - 1000)).toEqual(['deferred'])
  expect(
    await q.tick(async (_, body, id, ttl) => {
      expect(ttl).toBe(60)
      return 503
    }, start),
  ).toEqual(['waiting'])
  expect(await q.tick(async () => 201, start + 120000)).toEqual(['deferred'])
  expect(await q.tick(async () => 201, start + 86400000)).toEqual(['sent'])
  q.close()
})
import { createECDH, randomBytes } from 'node:crypto'
test('Push transport signs and encrypts the request before fetch', async () => {
  const q = createQueue(':memory:')
  const token = crypto.randomUUID()
  const send = vi.fn().mockResolvedValue(new Response(null, { status: 201 }))
  vi.stubGlobal('fetch', send)
  try {
    q.sync({
      token,
      test: true,
      alarms: [],
      device: {
        endpoint: 'https://web.push.apple.com/example',
        keys: {
          auth: randomBytes(16).toString('base64url'),
          p256dh: createECDH('prime256v1').generateKeys().toString('base64url'),
        },
      },
    })
    await q.tick()
    expect(q.testStatus(token)).toBe('accepted')
    const options = send.mock.calls[0][1]
    expect(options.redirect).toBe('manual')
    expect(options.headers.get('authorization')).toMatch(/^vapid /)
    expect(options.headers.get('content-encoding')).toBe('aes128gcm')
    expect(Buffer.from(options.body).toString()).not.toContain('AutoMate')
  } finally {
    vi.unstubAllGlobals()
    q.close()
  }
})
