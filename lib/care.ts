import { profile, advance, forecast } from './forecast'
import { hoursSchema } from './window'
import { z } from 'zod'
import { Temporal as T } from '@js-temporal/polyfill'

export const categories = ['ТО', 'Ремонт', 'Страховка', 'Мойка', 'Налог', 'Шины', 'Прочее'] as const
export type Category = (typeof categories)[number]
const km = z.int().min(0).max(9999999)
const date = z.iso.date()
const info = { id: z.uuid(), name: z.string().trim().min(1).max(100), category: z.enum(categories) }
export const task = z
  .object({
    ...info,
    day: date.optional(),
    km: km.optional(),
    months: z.int().min(1).max(120).optional(),
    step: km.positive().optional(),
    ahead: z.int().min(0).max(90),
    before: km,
    record: z.uuid().optional(),
    automatic: z.boolean().optional(),
    fromPlan: z.boolean().optional(),
  })
  .refine((t) => !!t.day || t.km !== undefined)
export const fileTypes = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'] as const
export const entry = z.object({
  ...info,
  day: date,
  km: km.optional(),
  amount: z.int().nonnegative().max(1e11).optional(),
  note: z.string().max(500),
  file: z.object({ type: z.enum(fileTypes), data: z.base64() }).optional(),
})
export const garage = z.object({
  profile: profile.optional(),
  readings: z
    .array(z.object({ day: date, km }))
    .max(91)
    .optional(),
  predict: z.boolean().optional(),
  name: z.string().trim().min(1).max(60),
  km: km.optional(),
  start: km.optional(),
  since: date,
  tasks: z.array(task).max(150),
  entries: z.array(entry),
  hours: hoursSchema.optional(),
  hour: z.int().min(0).max(23),
  version: z.literal(1),
})
export type Garage = z.infer<typeof garage>
export type Task = z.infer<typeof task>
export type Entry = z.infer<typeof entry>
export function today() {
  return T.Now.plainDateISO().toString()
}
export function empty(): Garage {
  return { name: 'Мой автомобиль', tasks: [], entries: [], since: today(), hour: 9, version: 1 }
}
export function due(t: Task, current?: number, now = today()) {
  const days = t.day ? T.PlainDate.from(now).until(t.day).days : undefined
  const left = t.km !== undefined && current !== undefined ? t.km - current : undefined
  const urgency =
    (days !== undefined && days <= 0) || (left !== undefined && left <= 0)
      ? 0
      : (days !== undefined && days <= t.ahead) || (left !== undefined && left <= t.before)
        ? 1
        : 2
  return { days, left, urgency }
}
export function complete(g: Garage, t: Task, e: Entry): Garage {
  const tasks = g.tasks.filter((x) => x.id !== t.id)
  if (t.step && e.km === undefined) throw Error('Для повтора укажите текущий пробег')
  if (t.months || t.step)
    tasks.push({
      ...t,
      id: crypto.randomUUID(),
      record: e.id,
      day: t.months ? T.PlainDate.from(e.day).add({ months: t.months }).toString() : undefined,
      km: t.step ? e.km! + t.step : undefined,
    })
  const updated = g.profile && t.fromPlan ? advance(g.profile, t, e) : g.profile
  if (
    t.automatic &&
    updated?.table &&
    updated.target &&
    updated.target !== t.km &&
    !t.step &&
    !t.months
  ) {
    const row = forecast(updated, undefined, e.day)[0]
    if (!tasks.some((x) => x.name === row.name && x.km === row.km))
      tasks.push({
        ...t,
        id: crypto.randomUUID(),
        record: e.id,
        name: row.name,
        km: row.km,
        day: row.day,
      })
  }
  return {
    ...g,
    profile: updated,
    tasks,
    entries: [e, ...g.entries],
    km: e.km ?? g.km,
    start: g.start ?? e.km,
    since: g.start === undefined ? e.day : g.since,
  }
}
export function stats(g: Garage) {
  const amounts = new Map<Category, number>(),
    months = new Map<string, number>()
  let sum = 0,
    period = 0
  for (const e of g.entries) {
    if (!e.amount) continue
    const m = e.day.slice(0, 7)
    months.set(m, (months.get(m) ?? 0) + e.amount)
    amounts.set(e.category, (amounts.get(e.category) ?? 0) + e.amount)
    sum += e.amount
    if (e.day >= g.since && (e.km === undefined || e.km >= g.start!)) period += e.amount
  }
  const distance = (g.km ?? 0) - (g.start ?? 0)
  return { amounts, months, sum, per: distance > 0 ? period / distance : null }
}
export { recognize } from './recognition'
