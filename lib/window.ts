import { Temporal as T } from '@js-temporal/polyfill'
import { z } from 'zod'
import type { Garage } from './care'

const minute = z.int().min(0).max(1439)
export const hoursSchema = z.object({ start: minute, end: minute }).refine((v) => v.start !== v.end)
export const deliverySchema = z.object({
  hours: hoursSchema,
  zone: z
    .string()
    .max(80)
    .refine((zone) => {
      try {
        new Intl.DateTimeFormat('en', { timeZone: zone })
        return !!zone
      } catch {
        return false
      }
    }),
})
export type Delivery = z.infer<typeof deliverySchema>
export function hours(g: Garage) {
  return g.hours ?? { start: g.hour * 60, end: ((g.hour + 12) % 24) * 60 }
}
export const clock = (minute: number) =>
  [Math.floor(minute / 60), minute % 60].map((n) => String(n).padStart(2, '0')).join(':')
export const at = (minute: number) => new T.PlainTime(Math.floor(minute / 60), minute % 60)
export function windowAt(now: number, { hours: { start, end }, zone }: Delivery) {
  const current = T.Instant.fromEpochMilliseconds(now).toZonedDateTimeISO(zone)
  const time = current.hour * 60 + current.minute
  const inside = start < end ? time >= start && time < end : time >= start || time < end
  const boundary = inside ? end : start
  const date = current.toPlainDate().add({ days: time >= boundary ? 1 : 0 })
  const until = date.toZonedDateTime({ timeZone: zone, plainTime: at(boundary) }).epochMilliseconds
  return { inside, until }
}
