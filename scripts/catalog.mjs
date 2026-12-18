import { getModels } from '@meterapp/vehicle-db'
import { readFileSync, writeFileSync } from 'node:fs'
const catalog = new Map()
const valid = /^[\p{L}\p{N} .+&#'()/-]{1,35}$/u
function add(brand, name, boost = 1) {
  const make = brand.trim().toUpperCase().replace(/\s+/g, ' ')
  const model = name.trim().toUpperCase().replace(/\s+/g, ' ')
  if (
    !valid.test(make) ||
    !valid.test(model) ||
    make.length + model.length > 59 ||
    !/[\p{L}\p{N}]/u.test(model)
  )
    return
  if (!catalog.has(make)) catalog.set(make, new Map())
  const models = catalog.get(make)
  models.set(model, (models.get(model) ?? 0) + boost)
}
for (const row of getModels()) {
  if ([2, 3, 7].includes(row.vehicleTypeId))
    add(row.makeName, row.modelName, row.vehicleTypeId === 3 ? 1 : 3)
}
const extra = JSON.parse(readFileSync('scripts/regional.json', 'utf8'))
for (const [make, models] of Object.entries(extra)) for (const model of models) add(make, model, 60)
for (const book of JSON.parse(readFileSync('lib/haval.json', 'utf8'))) add('HAVAL', book.model, 60)
const sort = ([a], [b]) => a.localeCompare(b, 'en', { numeric: true })
const result = [...catalog]
  .sort(sort)
  .map(([make, models]) => [
    make,
    [...models].sort((a, b) => b[1] - a[1] || sort(a, b)).map(([model]) => model),
  ])
const count = result.reduce((a, [, m]) => a + m.length, 0)
if (count < 10000) throw Error('Unexpected catalog size')
writeFileSync('public/cars.json', JSON.stringify(result))
console.log(result.length, 'makes,', count, 'make/model names')
writeFileSync(
  'public/catalog.txt',
  `AutoMate · Каталог автомобилей
Международные названия легковых автомобилей, пикапов, грузовых и многоцелевых машин. Объединены годы, изменён регистр, добавлены названия для российского рынка. Отдельные модификации и обозначения для разных стран могут относиться к одной модели. Наличие названия не подтверждает год, комплектацию или регламент ТО.
Vehicle data from @meterapp/vehicle-db 2.161.0 (https://github.com/MeterApp/vehicle-db), © MeterApp and contributors, CC BY 4.0, which includes data from the sources listed in its DATA-LICENSE.md, each under its own terms.
https://unpkg.com/@meterapp/vehicle-db@2.161.0/DATA-LICENSE.md
https://creativecommons.org/licenses/by/4.0/
Регламенты HAVAL для России — https://haval.ru/owners/regulations-to/
`,
)
