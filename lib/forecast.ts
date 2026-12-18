import { z } from 'zod'
import { Temporal as T } from '@js-temporal/polyfill'
import { reach } from './motion'
import toyota from './toyota.json'
import schedules from './haval.json'
export const books = schedules
export const campaign =
  'https://haval.ru/about/media/haval-nachinaet-otzyvnuyu-kampaniyu-dlya-modelej-f7-i-f7x/'
export const carText = z
  .string()
  .trim()
  .min(1)
  .max(35)
  .regex(/^[\p{L}\p{N} .+&#'()/-]+$/u)
const year = z.int().min(1950).max(2100)
const km = z.int().min(0).max(9999999)
export const profile = z.object({
  make: carText,
  model: carText,
  built: year,
  year,
  market: z.enum(['ru', 'us', 'other']),
  monthly: z.int().min(1).max(100000).optional(),
  table: z.string().max(120).optional(),
  manual: z.boolean().optional(),
  target: km.positive().optional(),
  deadline: z.iso.date().optional(),
  brakeKm: km.optional(),
  brakeDay: z.iso.date().optional(),
})
export type Profile = z.infer<typeof profile>
export const bookFor = (p: Profile) =>
  p.market === 'ru' && p.make.toLowerCase() === 'haval'
    ? books.find((b) => b.model.toLowerCase() === p.model.toLowerCase() && b.year === p.year)
    : undefined
export function warning(p: Profile) {
  return (
    p.market === 'ru' &&
    /^haval$/i.test(p.make) &&
    /^f7x?$/i.test(p.model) &&
    [2022, 2023].includes(p.built)
  )
}
export function schedule(b: (typeof books)[number]) {
  const regular = (b.model === 'F7' && b.year === 2022) || (b.model === 'F7x' && b.year === 2025)
  const rows: { km: number; months: number; name: string }[] = []
  if (b.year === 2026 && b.model !== 'Dargo') rows.push({ name: 'ТО-0', km: 3000, months: 2 })
  for (let n = 1, k = 10; k <= b.limit; n++, k += regular ? 10 : 15) {
    const jobs = ['Моторное масло и фильтр']
    if (regular) {
      if (n % 2 === 0) jobs.push('топливный фильтр')
      if (n % 3 === 0) jobs.push('воздушный фильтр')
      if (n % 6 === 0) jobs.push('свечи зажигания')
    }
    rows.push({ km: k * 1000, months: n * 12, name: 'ТО-' + n + ' · ' + jobs.join(', ') })
  }
  return rows
}
const tank = [
  ['300', '300', 250, 'd8crhrobeucc73ceq8fg'],
  ['400', '400 E20NA', 145, 'd8cri7gbeucc73ceq8g0'],
  ['500', '500 Бизнес / Премиум', 235, 'd8crig8beucc73ceq8gg'],
  ['500', '500 Сити Премиум', 235, 'd8crim8beucc73ceq8h0'],
  ['500', '500 Техно Премиум', 235, 'd8critgbeucc73ceq8hg'],
  ['700', '700 Техно Премиум + Е1', 145, 'd8crjbgbeucc73ceq8i0'],
  ['700', '700 Премиум / Бизнес', 145, 'd8crjhgbeucc73ceq8ig'],
] as const
function grid(limit: number, step: number) {
  return Array.from({ length: 1 + (limit - 10) / step }, (_, i) => ({
    km: (10 + i * step) * 1000,
    name: 'Плановое ТО-' + (i + 1),
  }))
}
export type Table = { key: string; url: string; rows: { km: number; name: string }[]; note: string }
const norm = (s: string) => s.toLowerCase().replace(/[ -]/g, '')
export function tables(p: Profile): Table[] {
  if (p.market !== 'ru') return []
  const book = bookFor(p)
  if (book)
    return [
      {
        key: 'HAVAL ' + book.model + ' ' + book.year + ' ' + book.engine,
        url: book.url,
        rows: schedule(book),
        note: 'Проверьте двигатель и сроки в месяцах с начала эксплуатации.',
      },
    ]
  if (norm(p.make) === 'toyota')
    return toyota
      .filter((t) => norm(t.model) === norm(p.model) && p.year >= t.start && p.year <= t.end)
      .map((t) => ({
        key: 'Toyota ' + t.model + ' · ' + t.engine + ' · ' + t.start + '–' + t.end,
        rows: grid(160, 10),
        url: 'https://www.toyota.ru/owners/service/maintenance',
        note: 'Плановые ТО до 160 000 км. Первый осмотр через месяц учитывайте отдельно.',
      }))
  if (norm(p.make) === 'tank')
    return tank
      .filter(([m]) => m === norm(p.model).replace(/^tank/, ''))
      .map(([, label, limit, id]) => ({
        key: 'TANK ' + label,
        rows: grid(limit, 15),
        url: 'https://cdn.perxis.ru/originals/' + id + '/original',
        note: 'Без разбивки по годам. Сверьте издание, ТО-0 и сроки в месяцах по книжке.',
      }))
  return []
}
export function nearest(table: Table, km?: number) {
  return km == null ? undefined : table.rows.find((row) => row.km >= km)
}
function stagesFor(p: Profile) {
  if (p.manual) return []
  if (p.table) return tables(p).find((t) => t.key === p.table)?.rows ?? []
  const book = bookFor(p)
  return book ? schedule(book) : []
}
export function forecast(p: Profile, current: number | undefined, now: string, anchor = now) {
  const book = bookFor(p)
  const stage = stagesFor(p).find((r) => r.km === p.target)
  const checks: { name: string; km?: number; day?: string }[] = []
  if (p.target || p.deadline)
    checks.push({ name: stage?.name ?? 'Плановое ТО', km: p.target, day: p.deadline })
  if (book && (p.brakeDay || p.brakeKm != null))
    checks.push({
      name: 'Замена тормозной жидкости',
      km: p.brakeKm == null ? undefined : p.brakeKm + 40000,
      day: p.brakeDay ? T.PlainDate.from(p.brakeDay).add({ months: 24 }).toString() : undefined,
    })
  return checks.map((c) => {
    const left = c.km != null && current != null ? c.km - current : undefined
    const overdue = (left != null && left <= 0) || !!(c.day && c.day <= now)
    const projected =
      left != null && left > 0 && p.monthly ? reach(anchor, left, p.monthly) : undefined
    return {
      ...c,
      left,
      overdue,
      projected: !overdue && projected && (!c.day || projected < c.day) ? projected : undefined,
    }
  })
}
export function advance(
  p: Profile,
  task: { km?: number; day?: string; name: string },
  entry: { day: string; km?: number },
): Profile {
  const match = forecast(p, undefined, entry.day).find(
    (c) => c.name === task.name && c.km === task.km && c.day === task.day,
  )
  if (!match) return p
  if (match.name === 'Замена тормозной жидкости')
    return { ...p, brakeDay: entry.day, brakeKm: entry.km }
  const stages = stagesFor(p)
  const index = stages.findIndex((row) => row.km === task.km)
  const next = index >= 0 ? stages[index + 1] : undefined
  // Calendar anchors can differ after an early service. Never invent the next deadline.
  return { ...p, target: next?.km, table: next ? p.table : undefined, deadline: undefined }
}
