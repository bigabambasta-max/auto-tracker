import { test, expect } from 'vitest'
import { empty, type Task, type Garage } from '../lib/care'
import { alarms } from '../lib/alerts'
import { pace, recordMileage, prediction } from '../lib/motion'
import { createQueue } from '../lib/queue'
const task: Task = {
  id: crypto.randomUUID(),
  km: 12000,
  ahead: 7,
  before: 500,
  category: 'ТО',
  name: 'Масло',
}
const start = recordMileage({ ...empty(), tasks: [task], km: 9000 }, '2026-03-01')
const g = recordMileage({ ...start, km: 10000 }, '2026-03-11')
const schedule = (garage: Garage, now = '2026-03-11') => alarms(garage, now, 'Europe/Moscow')
test('Anchored estimate survives reopening and only produces a warning', () => {
  expect(prediction(g, task)).toEqual({ eta: '2026-03-31', notice: '2026-03-24' })
  expect(schedule(g)).toEqual([
    { id: task.id + '-soon', when: Date.parse('2026-03-24T06:00Z'), kind: 'soon' },
  ])
  expect(schedule(g, '2026-03-27')).toEqual(schedule(g))
  expect(schedule({ ...g, km: 12000 })).toEqual([{ id: task.id + '-due', when: 0, kind: 'due' }])
  expect(schedule({ ...g, predict: false })).toEqual([])
  expect(schedule({ ...g, tasks: [{ ...task, category: 'Страховка' }] })).toEqual([])
})
test('Short, stagnant or missing history never creates a false pace; manual rates work immediately', () => {
  expect(pace(start)).toBeUndefined()
  expect(pace(recordMileage(start, '2026-03-12'))).toBeUndefined()
  expect(pace(recordMileage({ ...start, km: 9800 }, '2026-03-05'))).toBeUndefined()
  const g2 = {
    ...g,
    profile: {
      make: 'Saab',
      model: '9-3',
      market: 'ru' as const,
      built: 2008,
      year: 2008,
      monthly: 1000,
    },
  }
  expect(prediction(g2, task)?.notice).toBe('2026-04-26')
  expect(recordMileage(g, '2026-03-11').readings).toHaveLength(2)
})
test('Earlier hard deadline and due time retained with one advance alert', () => {
  const jobs = schedule({ ...g, tasks: [{ ...task, day: '2026-03-25' }] })
  expect(jobs.map((x) => x.when)).toEqual([
    Date.parse('2026-03-25T06:00Z'),
    Date.parse('2026-03-18T06:00Z'),
  ])
  expect(schedule({ ...g, tasks: [{ ...task, day: '2026-03-10' }] })).toHaveLength(1)
})
test('Real SQLite queue reschedules the pending estimate and deduplicates sent alerts', async () => {
  const q = createQueue(':memory:')
  const owner = {
    token: crypto.randomUUID(),
    device: {
      endpoint: 'https://web.push.apple.com/check',
      keys: { auth: 'a'.repeat(22), p256dh: 'b'.repeat(87) },
    },
  }
  try {
    const slower = recordMileage({ ...g, km: 10200 }, '2026-03-21')
    const old = schedule(g)[0].when
    const next = schedule(slower)[0].when
    expect(next).toBeGreaterThan(old)
    for (const vehicle of [g, slower]) q.sync({ ...owner, alarms: schedule(vehicle) })
    expect(await q.tick(async () => 201, old)).toEqual([])
    expect(await q.tick(async () => 201, next)).toEqual(['sent'])
    q.sync({ ...owner, alarms: schedule(slower) })
    expect(await q.tick(async () => 201, next + 1000)).toEqual([])
  } finally {
    q.close()
  }
})
