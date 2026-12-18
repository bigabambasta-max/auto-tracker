import { Temporal as T } from '@js-temporal/polyfill'
import type { Garage, Task } from './care'

const daysInMonth = 365.2425 / 12
const days = (a: string, b: string) => T.PlainDate.from(a).until(b).days

// Only dated readings of the current odometer count. A document can describe an old visit.
export function recordMileage(g: Garage, day: string): Garage {
  if (g.km == null) return g
  const km = g.km
  const previous = (g.readings ?? []).filter(
    (r) => r.day < day && r.km <= km && days(r.day, day) <= 90,
  )
  return { ...g, readings: [...previous, { day, km }] }
}
export function pace(g: Garage) {
  const last = g.readings?.at(-1)
  if (!last || last.km !== g.km) return
  if (g.profile?.monthly)
    return { day: last.day, monthly: g.profile.monthly, source: 'manual' as const }
  const base = g.readings?.find(
    (r) => r.km <= last.km && days(r.day, last.day) >= 7 && days(r.day, last.day) <= 90,
  )
  if (!base || base.km === last.km) return
  const monthly = ((last.km - base.km) * daysInMonth) / days(base.day, last.day)
  if (monthly > 100000) return
  return { day: last.day, monthly, source: 'measured' as const }
}
export function reach(day: string, left: number, monthly: number) {
  const offset = Math.ceil((Math.max(0, left) * daysInMonth) / monthly - 1e-9)
  if (offset > 3653) return
  return T.PlainDate.from(day).add({ days: offset }).toString()
}
export function prediction(g: Garage, t: Task) {
  if (
    g.predict === false ||
    t.km == null ||
    g.km == null ||
    t.km <= g.km ||
    !['ТО', 'Ремонт'].includes(t.category)
  )
    return
  const speed = pace(g)
  if (!speed) return
  const left = t.km - g.km
  const eta = reach(speed.day, left, speed.monthly)
  if (!eta) return
  const byDistance = reach(speed.day, left - t.before, speed.monthly)!
  const byTime = T.PlainDate.from(eta).subtract({ days: t.ahead }).toString()
  const notice = [byDistance, byTime].sort()[0]
  if (t.day) {
    const calendar = T.PlainDate.from(t.day).subtract({ days: t.ahead }).toString()
    if (calendar <= notice) return
  }
  return { eta, notice: notice < speed.day ? speed.day : notice }
}
