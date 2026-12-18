export type Catalog = [string, string[]][]
export type Vehicle = { make: string; model: string }
const aliases: Record<string, string> = {
  бмв: 'bmw',
  сааб: 'saab',
  аэро: 'aero',
  лотус: 'lotus',
  лянча: 'lancia',
  ланча: 'lancia',
  митсуока: 'mitsuoka',
  альпин: 'alpine',
  альфа: 'alfa',
  ромео: 'romeo',
  смарт: 'smart',
  дайхатсу: 'daihatsu',
  исузу: 'isuzu',
  купра: 'cupra',
  понтиак: 'pontiac',
  бьюик: 'buick',
  акура: 'acura',
  ровер: 'rover',
  датсун: 'datsun',
  равон: 'ravon',
  бэха: 'bmw',
  мерседес: 'mercedesbenz',
  мерседесбенц: 'mercedesbenz',
  мерс: 'mercedesbenz',
  benz: 'mercedesbenz',
  mercedes: 'mercedesbenz',
  ауди: 'audi',
  опель: 'opel',
  фольксваген: 'volkswagen',
  фольц: 'volkswagen',
  vw: 'volkswagen',
  шкода: 'skoda',
  вольво: 'volvo',
  порше: 'porsche',
  порш: 'porsche',
  мини: 'mini',
  пежо: 'peugeot',
  ситроен: 'citroen',
  рено: 'renault',
  фиат: 'fiat',
  лендровер: 'landrover',
  ландровер: 'landrover',
  ягуар: 'jaguar',
  форд: 'ford',
  додж: 'dodge',
  шевроле: 'chevrolet',
  шеви: 'chevrolet',
  джип: 'jeep',
  крайслер: 'chrysler',
  кадиллак: 'cadillac',
  кадилак: 'cadillac',
  тесла: 'tesla',
  линкольн: 'lincoln',
  хаммер: 'hummer',
  тойота: 'toyota',
  тоёта: 'toyota',
  лексус: 'lexus',
  хонда: 'honda',
  мазда: 'mazda',
  ниссан: 'nissan',
  нисан: 'nissan',
  субару: 'subaru',
  сузуки: 'suzuki',
  митсубиси: 'mitsubishi',
  митсубиши: 'mitsubishi',
  мицубиси: 'mitsubishi',
  инфинити: 'infiniti',
  киа: 'kia',
  кия: 'kia',
  хундай: 'hyundai',
  хендай: 'hyundai',
  хёндай: 'hyundai',
  хенде: 'hyundai',
  дженезис: 'genesis',
  дэу: 'daewoo',
  лада: 'lada',
  ваз: 'lada',
  автоваз: 'lada',
  vaz: 'lada',
  uaz: 'уаз',
  gaz: 'газ',
  moskvich: 'москвич',
  хавейл: 'haval',
  хавал: 'haval',
  хавэйл: 'haval',
  джили: 'geely',
  джейку: 'jaecoo',
  чери: 'chery',
  черри: 'chery',
  чанган: 'changan',
  эксид: 'exeed',
  эксит: 'exeed',
  омода: 'omoda',
  танк: 'tank',
  джетур: 'jetour',
  лисян: 'liauto',
  лиавто: 'liauto',
  lixiang: 'liauto',
  зикр: 'zeekr',
  зекр: 'zeekr',
  бид: 'byd',
  сяоми: 'xiaomi',
  ксяоми: 'xiaomi',
  белджи: 'belgee',
  хунци: 'hongqi',
  джак: 'jac',
  лиффан: 'lifan',
  лифан: 'lifan',
  тенет: 'tenet',
  вольксваген: 'volkswagen',
  грейтвол: 'greatwall',
  камри: 'camry',
  королла: 'corolla',
  рав: 'rav',
  равчик: 'rav4',
  е: 'e',
  а: 'a',
  с: 'c',
  в: 'b',
  ф: 'f',
  л: 'l',
  к: 'k',
  т: 't',
  м: 'm',
  эс: 's',
  патриот: 'патриот',
  мондео: 'mondeo',
  фиеста: 'fiesta',
  куга: 'kuga',
  акцент: 'accent',
  элантра: 'elantra',
  соренто: 'sorento',
  сид: 'ceed',
  оптима: 'optima',
  каптюр: 'kaptur',
  сандеро: 'sandero',
  таос: 'taos',
  карок: 'karoq',
  кодиак: 'kodiaq',
  суперб: 'superb',
  панамера: 'panamera',
  кайен: 'cayenne',
  каен: 'cayenne',
  макан: 'macan',
  эскалейд: 'escalade',
  чарджер: 'charger',
  челенджер: 'challenger',
  челленджер: 'challenger',
  камаро: 'camaro',
  тахо: 'tahoe',
  джимни: 'jimny',
  форестер: 'forester',
  импреза: 'impreza',
  хайлендер: 'highlander',
  альмера: 'almera',
  лачетти: 'lacetti',
  матиз: 'matiz',
  нексия: 'nexia',
  тугелла: 'tugella',
  эмгранд: 'emgrand',
  ситирей: 'cityray',
  окаванго: 'okavango',
  дашинг: 'dashing',
  джетта: 'jetta',
  прадо: 'prado',
  крузак: 'landcruiser',
  ландкрузер: 'landcruiser',
  поло: 'polo',
  гольф: 'golf',
  пассат: 'passat',
  тигуан: 'tiguan',
  туарег: 'touareg',
  октавия: 'octavia',
  рапид: 'rapid',
  логан: 'logan',
  дастер: 'duster',
  фокус: 'focus',
  мустанг: 'mustang',
  эксплорер: 'explorer',
  грандчероки: 'grandcherokee',
  чероки: 'cherokee',
  круз: 'cruze',
  солярис: 'solaris',
  крета: 'creta',
  рио: 'rio',
  спортейдж: 'sportage',
  кашкай: 'qashqai',
  икстрейл: 'xtrail',
  аутлендер: 'outlander',
  лансер: 'lancer',
  цивик: 'civic',
  аккорд: 'accord',
  веста: 'vesta',
  гранта: 'granta',
  нива: 'niva',
  ларгус: 'largus',
  калина: 'kalina',
  приора: 'priora',
  искра: 'iskra',
  джолион: 'jolion',
  джулион: 'jolion',
  дарго: 'dargo',
  атлас: 'atlas',
  кулрей: 'coolray',
  монджаро: 'monjaro',
  монжаро: 'monjaro',
  тигго: 'tiggo',
  тиго: 'tiggo',
  про: 'pro',
  макс: 'max',
  плюс: 'plus',
  модель: 'model',
  модел: 'model',
  х: 'x',
  икс: 'x',
  класс: 'class',
  серия: 'series',
}
function plain(s: string) {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^\p{L}\p{N}+]/gu, '')
}
export function normalize(s: string) {
  return s
    .toLowerCase()
    .replace(/mercedes[ -]benz/g, 'mercedesbenz')
    .replace(/гранд чероки/g, 'грандчероки')
    .replace(/грейт вол/g, 'грейтвол')
    .replace(/икс[ -]трейл/g, 'икстрейл')
    .replace(/мерседес[ -]бенц/g, 'мерседесбенц')
    .replace(/(?:ленд|ланд) ровер/g, 'лендровер')
    .replace(/ли авто/g, 'лиавто')
    .replace(/ленд крузер/g, 'ландкрузер')
    .replace(/\p{L}+/gu, (w) => (Object.hasOwn(aliases, w) ? aliases[w] : w))
    .split(/\s+/)
    .map(plain)
    .join('')
}
export function indexCatalog(cars: Catalog) {
  return cars.map(([make, models]) => ({
    make,
    key: plain(make),
    models: models.map((model) => ({ model, key: plain(model) })),
  }))
}
export function search(index: ReturnType<typeof indexCatalog>, query: string) {
  const key = normalize(query)
  const found = lookup(index, key)
  const suffix = query.toLowerCase().match(/[а-яё]{3,}$/u)?.[0]
  if (!suffix || Object.hasOwn(aliases, suffix)) return found
  const words = Object.keys(aliases).filter((w) => w.startsWith(suffix))
  const keys = new Set(words.map((word) => normalize(query.slice(0, -suffix.length) + word)))
  const seen = new Set(found.map((v) => JSON.stringify(v)))
  for (const candidate of keys) {
    for (const v of lookup(index, candidate)) {
      const id = JSON.stringify(v)
      if (!seen.has(id)) {
        seen.add(id)
        found.push(v)
      }
    }
  }
  return found
}
function lookup(index: ReturnType<typeof indexCatalog>, key: string) {
  if (!key) return []
  const match: Vehicle[] = [],
    exact: Vehicle[] = [],
    prefix: Vehicle[] = [],
    partial: Vehicle[] = []
  for (const brand of index) {
    const make = brand.make
    const full = key.startsWith(brand.key)
    const rest = full ? key.slice(brand.key.length) : key
    const starts = brand.key.startsWith(key)
    for (const row of brand.models) {
      const m = row.key
      if (full && m === rest) match.push({ make, model: row.model })
      else if (m === key) exact.push({ make, model: row.model })
      else if (full && m.startsWith(rest)) prefix.push({ make, model: row.model })
      else if (m.startsWith(key) || starts || (rest.length >= 3 && m.includes(rest)))
        partial.push({ make, model: row.model })
    }
  }
  return [...match, ...prefix, ...exact, ...partial]
}
