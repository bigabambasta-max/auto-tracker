import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { indexCatalog, search, type Catalog } from '../lib/catalog'
import { carText, books } from '../lib/forecast'
const cars: Catalog = JSON.parse(readFileSync('public/cars.json', 'utf8'))
const index = indexCatalog(cars)
test('Every name fits the profile and garage; no duplicate records', () => {
  expect(cars.length).toBeGreaterThan(1000)
  expect(cars.flatMap(([, m]) => m).length).toBeGreaterThan(30000)
  expect(
    cars.every(
      ([b, m]) =>
        carText.safeParse(b).success &&
        new Set(m).size === m.length &&
        m.every((x) => carText.safeParse(x).success && b.length + x.length < 60),
    ),
  ).toBe(true)
  for (const b of books)
    expect(search(index, 'HAVAL ' + b.model)[0].model).toBe(b.model.toUpperCase())
})
test.each([
  ['форд фок', 'FORD FOCUS'],
  ['тойота рав4', 'TOYOTA RAV4'],
  ['мерседес е класс', 'MERCEDES-BENZ E-CLASS'],
  ['Mercedes-Benz E-Class', 'MERCEDES-BENZ E-CLASS'],
  ['джили монд', 'GEELY MONJARO'],
  ['бмв х5', 'BMW X5'],
  ['мерседес e-класс', 'MERCEDES-BENZ E-CLASS'],
  ['шкода октавия', 'SKODA OCTAVIA'],
  ['Форд F150', 'FORD F-150'],
  ['Tesla Model 3', 'TESLA MODEL 3'],
  ['джили монджаро', 'GEELY MONJARO'],
  ['зикр 001', 'ZEEKR 001'],
  ['лисян L7', 'LI AUTO L7'],
  ['чери тигго 7 про макс', 'CHERY TIGGO 7 PRO MAX'],
  ['ваз 2107', 'LADA 2107'],
  ['лада веста', 'LADA VESTA'],
  ['тойота камри', 'TOYOTA CAMRY'],
  ['хёндай солярис', 'HYUNDAI SOLARIS'],
  ['танк 300', 'TANK 300'],
])('%s', (q, name) => {
  const v = search(index, q)[0]
  expect(v && v.make + ' ' + v.model).toBe(name)
})
