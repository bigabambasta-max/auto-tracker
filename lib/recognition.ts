import { z } from 'zod'
import type { Category } from './care'
const order = /заказ[ -]?наряд|акт выполненных работ/
const policy = /[оo0][сc][аa]г[оo0]|[кk][аa][сc][кk][оo0]|страховой полис|страховая премия/
const oil = /замен[аы] (?:моторного |трансмиссионного )?масла|масло моторное [- ]*замена/
function classify(text: string): Category {
  if (policy.test(text) && !order.test(text)) return 'Страховка'
  if (
    oil.test(text) ||
    /техническ[а-я]+ обслуживан|техобслуживан|(?:^| )[тt][оo][- №]?\d+(?![а-я\d])|плановое то(?![а-я])/.test(
      text,
    )
  )
    return 'ТО'
  if (/шиномонтаж|балансировк|замена шин/.test(text)) return 'Шины'
  if (order.test(text) || /ремонт|замена|восстановление/.test(text)) return 'Ремонт'
  if (/налоговое уведомление|транспортный налог/.test(text)) return 'Налог'
  if (/автомой|мойк[аиу]|химчистк/.test(text)) return 'Мойка'
  if (/страхование|страхователь|страховщик/.test(text)) return 'Страховка'
  return 'Прочее'
}
export function recognize(input: string) {
  const source = input
    .normalize('NFKC')
    .replace(/[‐‑–—−]/g, '-')
    .replace(/\s+/g, ' ')
  const text = source.toLowerCase().replace(/ё/g, 'е')
  const category = classify(text)
  let ambiguous = false
  function unique<T>(values: T[]) {
    const set = new Set(values)
    if (set.size > 1) ambiguous = true
    return set.size === 1 ? values[0] : undefined
  }
  const totals = Array.from(
    text.matchAll(
      /(?:итого(?: к оплате)?|(?:всего |сумма )?к оплате|страховая премия)\s*[:=]?\s*(\d{1,3}(?: \d{3})+|\d+)([.,]\d{1,2})?(?![\d]|[.,]\d| \d{3})/g,
    ),
  )
  const priority = totals.filter((m) => /к оплате|премия/.test(m[0]))
  const amount = unique(
    (priority.length ? priority : totals).map((m) =>
      Number(m[1].replaceAll(' ', '') + (m[2] ?? '').replace(',', '.')),
    ),
  )
  const km = unique(
    Array.from(
      text.matchAll(
        /(?:пробег|одометр)(?:,? км)?\s*[:=]?\s*(\d{1,3}(?: \d{3})+|\d{1,7})\s*(?:км|km)/g,
      ),
      (m) => Number(m[1].replaceAll(' ', '')),
    ),
  )
  function dates(pattern: RegExp) {
    return unique(
      Array.from(
        text.matchAll(pattern),
        (m) => z.iso.date().safeParse([m[3], m[2], m[1]].join('-')).data,
      ),
    )
  }
  const day = dates(
    /(?:дата (?:заказа|оформления|выдачи|открытия)|заказ[ -]?наряд (?:no|n|#)?\s*[а-яa-z0-9/-]+ от)\s*:?\s*(\d\d)[./-](\d\d)[./-](20\d\d)/g,
  )
  const expiry =
    category === 'Страховка'
      ? dates(
          /(?:^| )(?:окончани[ея](?: действия)?|по|до)\s*[:.]?\s*(?:\d{1,2}[: ]\d\d\s*)?(\d\d)[./-](\d\d)[./-](20\d\d)/g,
        )
      : undefined
  const number = unique(
    Array.from(
      source.matchAll(/заказ[ -]?наряд\s*(?:No|N|#)\s*([а-яa-z0-9/-]{1,40})/gi),
      (m) => m[1],
    ).filter((x) => /\d/.test(x)),
  )
  return {
    category,
    expiry,
    amount: amount !== undefined && amount <= 1e9 ? amount : undefined,
    km: km !== undefined && km <= 9999999 ? km : undefined,
    day,
    number,
    oil: oil.test(text) || undefined,
    ambiguous: ambiguous || undefined,
  }
}
