import { prediction } from './motion'
import { at as timeOfDay, hours } from './window'
import { Temporal as T } from '@js-temporal/polyfill'
import { type Garage, due, today } from './care'
export type Alarm = { id: string; when: number; kind: 'soon' | 'due' }
export function alarms(g: Garage, now = today(), zone = T.Now.timeZoneId()): Alarm[] {
  const result: Alarm[] = []
  for (const t of g.tasks) {
    const at = (d: string) =>
      T.PlainDate.from(d).toZonedDateTime({ timeZone: zone, plainTime: timeOfDay(hours(g).start) })
        .epochMilliseconds
    const { left } = due(t, g.km, now)
    if (left !== undefined && left <= 0) {
      result.push({ id: t.id + '-due', when: 0, kind: 'due' })
      continue
    }
    if (t.day) result.push({ id: t.id + '-due', when: at(t.day), kind: 'due' })
    if (t.day && t.day <= now) continue
    const predicted = prediction(g, t)
    let soon = predicted ? at(predicted.notice) : Infinity
    if (t.day && t.ahead)
      soon = Math.min(soon, at(T.PlainDate.from(t.day).subtract({ days: t.ahead }).toString()))
    if (left !== undefined && left <= t.before) soon = 0
    if (Number.isFinite(soon)) result.push({ id: t.id + '-soon', when: soon, kind: 'soon' })
  }
  return result
}
