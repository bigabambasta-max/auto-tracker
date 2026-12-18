import { test, expect } from 'vitest'
import { complete, empty, stats, recognize, due, type Task } from '../lib/care'
const t: Task = {
  id: crypto.randomUUID(),
  category: 'ТО',
  name: 'Масло',
  day: '2027-01-31',
  km: 10000,
  ahead: 7,
  before: 500,
  step: 10000,
  months: 1,
}
test('earliest limit, missing mileage, repeat after actual work', () => {
  expect(due(t, 9500, '2026-01-01').urgency).toBe(1)
  expect(due(t, 10001, '2026-01-01').urgency).toBe(0)
  expect(due(t, undefined, '2027-01-31').urgency).toBe(0)
  const g = complete(empty(), t, { ...t, day: '2027-01-31', km: 10200, note: '', amount: 120099 })
  expect(g.tasks[0]).toMatchObject({ km: 20200, day: '2027-02-28' })
  expect(stats(g).per).toBeNull()
  expect(stats({ ...g, km: 10300 }).per).toBe(1200.99)
})
test('extract only labelled numbers and distinguish document categories', () => {
  expect(
    recognize('Страховой полис ОСАГО с 01.04.2026 по 31.03.2027 Страховая премия 12 300,50'),
  ).toMatchObject({ category: 'Страховка', expiry: '2027-03-31', amount: 12300.5 })
  expect(recognize('Заказ-наряд замена масла Пробег: 45 100 км')).toMatchObject({
    category: 'ТО',
    km: 45100,
  })
  expect(recognize('Ремонт АКПП').category).toBe('Ремонт')
  expect(recognize('Автомойка Итого: 850').category).toBe('Мойка')
  expect(recognize('90000 до 31.02.2027')).toEqual({
    category: 'Прочее',
    amount: undefined,
    km: undefined,
    expiry: undefined,
  })
})
import { backup, restore } from '../lib/documents'
test('authenticated encrypted backup includes original file', async () => {
  const g = empty()
  g.entries.push({
    id: crypto.randomUUID(),
    category: 'ТО',
    day: '2025-01-01',
    name: 'Акт',
    note: '',
    file: { type: 'application/pdf', data: 'YWJjZA==' },
  })
  const blob = await backup(g, 'test-password')
  expect(await restore(blob, 'test-password')).toEqual(g)
  await expect(restore(blob, 'not-the-password')).rejects.toThrow()
})
import { eventFile } from '../lib/calendar'
test('calendar has a time, early and due alarms, no injected lines', () => {
  const data = eventFile({ ...t, name: 'Полис, ОСАГО\nEND:VEVENT' }, 9, 'Europe/Moscow')
  expect(data).toContain('DTSTART:20270131T060000Z')
  expect(data).toContain('TRIGGER:-P7D')
  expect(data).toContain('TRIGGER:PT0S')
  expect(data.match(/\nEND:VEVENT/g)).toHaveLength(1)
})
test('Work order, priority total, date, and service types', () => {
  expect(
    recognize(
      'Заказ–наряд № АС-72 от 05.01.2025 Страховая компания Итого 2500 Всего к оплате: 3 400,50',
    ),
  ).toMatchObject({ category: 'Ремонт', number: 'АС-72', day: '2025-01-05', amount: 3400.5 })
  expect(recognize('Заказ-наряд замена моторного масла')).toMatchObject({
    category: 'ТО',
    oil: true,
  })
  expect(recognize('ТО-2. АКТ ВЫПОЛНЕННЫХ РАБОТ').category).toBe('ТО')
  expect(recognize('OCAГO по 24.05.2029').expiry).toBe('2029-05-24')
})
test('Do not silently pick between competing totals, dates or odometer readings', () => {
  expect(recognize('Пробег 20 км Пробег 30 км Итого 200 Итого 300 до 01.01.2028')).toMatchObject({
    ambiguous: true,
    km: undefined,
    amount: undefined,
    expiry: undefined,
  })
  expect(recognize('ОСАГО по 01.01.2029 по 02.01.2029').expiry).toBeUndefined()
  expect(recognize('Итого 100.456').amount).toBeUndefined()
})
