'use client'
import { useMemo, useEffect, useRef, useState } from 'react'
import { Search, ChevronRight } from 'lucide-react'
import { indexCatalog, search, type Vehicle } from '../lib/catalog'
import { recordMileage } from '../lib/motion'
import { today, type Garage } from '../lib/care'
import { profile } from '../lib/forecast'
import { Form, NumberField, num } from './forms'

type Index = ReturnType<typeof indexCatalog>
let pending: Promise<Index> | undefined
function load() {
  return (pending ??= fetch('/cars.json')
    .then(async (response) => {
      if (!response.ok) throw Error()
      return indexCatalog(await response.json())
    })
    .catch((e) => {
      pending = undefined
      throw e
    }))
}
export function CatalogPicker({ choose }: { choose: (v: Vehicle) => void }) {
  const [cars, setCars] = useState<Index>([]),
    [query, setQuery] = useState(''),
    [brand, setBrand] = useState(''),
    [open, setOpen] = useState(false),
    [limit, more] = useState(12),
    [error, fail] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => {
    load()
      .then(setCars)
      .catch(() => fail(true))
  }, [])
  const options = useMemo(
    () =>
      cars.map((b) => (
        <option key={b.make} value={b.make}>
          {b.make}
        </option>
      )),
    [cars],
  )
  const group = cars.find((b) => b.make === brand)
  const results = !open
    ? []
    : group && !query.trim()
      ? group.models.map((m) => ({ model: m.model, make: brand }))
      : search(group ? [group] : cars, query)
  const select = (v: Vehicle) => {
    choose(v)
    setOpen(false)
    setQuery('')
    setBrand('')
    more(12)
  }
  const show = open && !!(query.trim() || brand)
  return (
    <div className="picker">
      <div className="lookup">
        <Search size={19} aria-hidden />
        <input
          ref={input}
          type="search"
          autoComplete="off"
          maxLength={70}
          aria-label="Поиск по каталогу"
          placeholder={brand ? 'Модель ' + brand : 'Марка или модель'}
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value)
            more(12)
            setOpen(true)
          }}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return
            if (e.key === 'Escape' && open) {
              e.preventDefault()
              e.stopPropagation()
              setOpen(false)
            }
            if (e.key === 'Enter') {
              e.preventDefault()
              if (results.length === 1) select(results[0])
            }
          }}
        />
      </div>
      {error ? (
        <small>Каталог недоступен. Введите машину вручную.</small>
      ) : (
        <>
          <div className="pickBar">
            <select
              aria-label="Все марки"
              value={brand}
              onChange={(e) => {
                setBrand(e.target.value)
                setQuery('')
                setOpen(true)
                more(12)
                input.current?.focus()
              }}
            >
              <option value="">
                Все марки{cars.length ? ' · ' + cars.length.toLocaleString('ru-RU') : ''}
              </option>
              {options}
            </select>
            {show ? (
              <button
                type="button"
                className="link"
                onClick={() => {
                  setOpen(false)
                  setBrand('')
                  setQuery('')
                }}
              >
                Свернуть
              </button>
            ) : (
              <a href="/catalog.txt" target="_blank" rel="noreferrer">
                Источники
              </a>
            )}
          </div>
          {show && (
            <>
              <small role="status">
                {!cars.length
                  ? 'Загрузка…'
                  : results.length
                    ? 'Найдено ' + results.length
                    : 'Совпадений нет. Измените запрос или заполните поля вручную.'}
              </small>
              <div className="vehicleList" key={brand + '|' + query}>
                {results.slice(0, limit).map((v) => (
                  <button type="button" key={JSON.stringify(v)} onClick={() => select(v)}>
                    <span>
                      <b>{v.make}</b> {v.model}
                    </span>
                    <ChevronRight size={17} aria-hidden />
                  </button>
                ))}
                {results.length > limit && (
                  <button type="button" className="link" onClick={() => more(limit + 24)}>
                    Показать ещё
                  </button>
                )}
              </div>
            </>
          )}
        </>
      )}
    </div>
  )
}

export function CarForm({ g, save }: { g: Garage; save: (g: Garage) => Promise<void> }) {
  const [selected, select] = useState<Vehicle>(),
    [name, setName] = useState(g.name)
  const max = Number(today().slice(0, 4))
  const same =
    selected &&
    g.profile &&
    selected.make === g.profile.make.toUpperCase() &&
    selected.model === g.profile.model.toUpperCase()
  return (
    <Form
      submit={async (f) => {
        const km = num(f, 'km')
        if (g.km !== undefined && (km === undefined || km < g.km))
          throw Error('Укажите пробег не меньше текущего')
        let next = g.profile
        if (selected && !same) {
          const built = num(f, 'built')
          next = profile.parse({
            ...selected,
            built,
            year: num(f, 'year') ?? built,
            market: f.get('market'),
          })
        }
        await save(
          recordMileage(
            {
              ...g,
              name,
              profile: next,
              readings: next === g.profile ? g.readings : undefined,
              km,
              start: g.start ?? km,
              since: g.start == null ? today() : g.since,
            },
            today(),
          ),
        )
      }}
    >
      <CatalogPicker
        choose={(v) => {
          select(v)
          if (
            name === 'Мой автомобиль' ||
            name === g.profile?.make + ' ' + g.profile?.model ||
            name === selected?.make + ' ' + selected?.model
          )
            setName(v.make + ' ' + v.model)
        }}
      />
      <label>
        Автомобиль
        <input
          required
          name="name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={60}
        />
      </label>
      {selected && !same && (
        <div className="stack" key={JSON.stringify(selected)}>
          <small>
            Для прогноза выбрана машина {selected.make} {selected.model}. Если модельный год
            совпадает с годом выпуска, второе поле можно пропустить.
          </small>
          {g.profile && (
            <small>
              Сроки прогноза нужно будет указать заново. Дела, пробег и история останутся в этом
              журнале.
            </small>
          )}
          <div className="pair">
            <label>
              Год выпуска
              <input name="built" type="number" inputMode="numeric" min={1950} max={max} required />
            </label>
            <NumberField name="year" title="Модельный год" min={1950} max={max + 1} />
          </div>
          <label>
            Рынок поставки
            <select name="market">
              <option value="ru">Россия</option>
              <option value="us">США</option>
              <option value="other">Другой</option>
            </select>
          </label>
          <button
            type="button"
            className="link"
            onClick={() => {
              select(undefined)
              setName(g.name)
            }}
          >
            Отменить выбор
          </button>
        </div>
      )}
      <NumberField name="km" title="Текущий пробег, км" value={g.km} />
      <small>Обновляйте показания, чтобы видеть остаток до следующего обслуживания.</small>
    </Form>
  )
}
