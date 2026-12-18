import { test, expect } from 'vitest'
import { tables, nearest, books, type Profile } from '../lib/forecast'
const p: Profile = { make: 'Toyota', model: 'Camry', year: 2018, built: 2018, market: 'ru' }
test('Russian version and market filtering, inclusive boundaries and no extrapolation', () => {
  const list = tables(p)
  expect(list).toHaveLength(3)
  expect(nearest(list[0], 59000)?.km).toBe(60000)
  expect(nearest(list[0], 60000)?.km).toBe(60000)
  expect(nearest(list[0], 160001)).toBeUndefined()
  expect(nearest(list[0])).toBeUndefined()
  expect(tables({ ...p, year: 2009 })).toEqual([])
  expect(tables({ ...p, market: 'us' })).toEqual([])
  expect(tables({ ...p, model: 'RAV-4', year: 2017 })).toHaveLength(3)
  expect(tables({ ...p, model: 'Corolla', year: 2015 }).some((t) => t.key.includes('1.6'))).toBe(
    false,
  )
})
test('TANK trim specific limits and HAVAL editions', () => {
  const list = tables({ ...p, make: 'Tank', model: '500', year: 2025 })
  expect(list).toHaveLength(3)
  expect(nearest(list[0], 10001)?.km).toBe(25000)
  expect(list[0].rows.at(-1)?.km).toBe(235000)
  for (const b of books)
    expect(tables({ ...p, make: 'Haval', model: b.model, year: b.year })[0].url).toBe(b.url)
})
import { complete, empty, type Task } from '../lib/care'
import { forecast, advance } from '../lib/forecast'
test('Completion advances exactly one row and stops at the last verified milestone', () => {
  const profile = { ...p, table: tables(p)[0].key, target: 150000 }
  const t: Task = {
    id: crypto.randomUUID(),
    automatic: true,
    fromPlan: true,
    category: 'ТО',
    ahead: 7,
    before: 500,
    ...forecast(profile, 149000, '2026-01-01')[0],
  }
  const e = {
    id: crypto.randomUUID(),
    note: '',
    day: '2026-02-01',
    name: t.name,
    category: t.category,
    km: 150000,
  }
  const next = complete({ ...empty(), profile, tasks: [t] }, t, e)
  expect(next.tasks).toHaveLength(1)
  expect(next.tasks[0].km).toBe(160000)
  expect(next.entries[0]).toEqual(e)
  expect(complete(next, next.tasks[0], { ...e, km: 160000 }).tasks).toEqual([])
})
test('Manual HAVAL does not enable automatic recurrence at matching km', () => {
  const profile = { ...p, make: 'HAVAL', model: 'F7', year: 2022, target: 10000, manual: true }
  const row = forecast(profile, 9900, '2026-01-01')[0]
  expect(row.name).toBe('Плановое ТО')
  expect(advance(profile, row, { day: '2026-01-01' }).target).toBeUndefined()
})
