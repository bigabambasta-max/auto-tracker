'use client'
import { CatalogPicker } from './catalog'
import { useEffect, useState } from 'react'
import {
  tables,
  nearest,
  bookFor,
  books,
  campaign,
  forecast,
  profile,
  schedule,
  warning,
  type Profile,
} from '../lib/forecast'
import { pace, recordMileage } from '../lib/motion'
import { type Garage } from '../lib/care'
import {
  areas,
  custom,
  limit,
  parseChecks,
  localOptions,
  type Check,
  ask,
  question,
  type Recall,
} from '../lib/insight'
import { Form, num } from './forms'

type Props = { g: Garage; save: (g: Garage) => Promise<void>; day: string }
const fmt = (n: number) => n.toLocaleString('ru-RU')
const date = (v: string) => v.split('-').reverse().join('.')
const symptoms = [...Object.keys(areas), custom]
function Setup({ g, save, day, finish }: Props & { finish: () => void }) {
  const p = g.profile
  const [make, setMake] = useState(p?.make ?? ''),
    [model, setModel] = useState(p?.model ?? ''),
    [year, setYear] = useState(String(p?.year ?? '')),
    [market, setMarket] = useState<Profile['market']>(p?.market ?? 'ru')
  const book = bookFor({ make, model, year: Number(year), market, built: 0 })
  const [built, setBuilt] = useState(String(p?.built ?? ''))
  const max = Number(day.slice(0, 4))
  const same =
    make === p?.make && model === p.model && year === String(p.year) && market === p.market
  return (
    <Form
      button="Показать прогноз"
      submit={async (f) => {
        const value = (key: string) => String(f.get(key) || '') || undefined
        const parsed = profile.safeParse({
          make,
          model,
          year: Number(year),
          built: Number(built),
          market,
          monthly: num(f, 'monthly'),
          target: num(f, 'custom') ?? num(f, 'target'),
          manual: !!num(f, 'custom') || (!book && !!num(f, 'target') && !p?.table),
          table:
            same && !num(f, 'custom') && p.table && p.target === num(f, 'target')
              ? p.table
              : undefined,
          deadline: value('deadline'),
          brakeKm: num(f, 'brakeKm'),
          brakeDay: value('brakeDay'),
        })
        if (!parsed.success) throw Error('Проверьте марку, модель и значения пробега.')
        const km = num(f, 'km')
        if (g.km != null && (km == null || km < g.km))
          throw Error('Показание одометра меньше текущего.')
        if (km != null && (parsed.data.brakeKm ?? 0) > km)
          throw Error('Пробег при замене больше текущего.')
        const updated = {
          ...g,
          tasks:
            parsed.data.table && parsed.data.deadline !== p?.deadline
              ? g.tasks.map((t) =>
                  t.automatic ? { ...t, id: crypto.randomUUID(), day: parsed.data.deadline } : t,
                )
              : g.tasks,
          readings: same || !p ? g.readings : undefined,
          name:
            g.name === 'Мой автомобиль' || g.name === p?.make + ' ' + p?.model
              ? parsed.data.make + ' ' + parsed.data.model
              : g.name,
          profile: parsed.data,
          km,
          start: g.start ?? km,
          since: g.start == null ? day : g.since,
        }
        await save(!updated.readings?.length || km !== g.km ? recordMileage(updated, day) : updated)
        finish()
      }}
    >
      <h2>Профиль автомобиля</h2>
      <CatalogPicker
        choose={(v) => {
          if (make.toUpperCase() !== v.make || model.toUpperCase() !== v.model) {
            setYear('')
            setBuilt('')
          }
          setMake(v.make)
          setModel(v.model)
        }}
      />
      <small>
        Выберите машину в каталоге или введите её вручную. Модельный год может отличаться от года
        выпуска.
      </small>
      <div className="pair">
        <label>
          Марка
          <input required maxLength={35} value={make} onChange={(e) => setMake(e.target.value)} />
        </label>
        <label>
          Модель
          <input required maxLength={35} value={model} onChange={(e) => setModel(e.target.value)} />
        </label>
      </div>
      {make.trim().toUpperCase() === 'HAVAL' && market === 'ru' && (
        <label>
          Регламент HAVAL
          <select
            value={book?.url ?? ''}
            onChange={(e) => {
              const b = books.find((x) => x.url === e.target.value)
              if (b) setMake('HAVAL')
              if (b) setModel(b.model)
              setYear(String(b?.year ?? ''))
              if (b && model.toUpperCase() !== b.model.toUpperCase()) setBuilt('')
              if (b) setMarket('ru')
            }}
          >
            <option value="">Свои сроки</option>
            {books.map((b) => (
              <option key={b.url} value={b.url}>
                HAVAL {b.model} · {b.year} {b.engine}
              </option>
            ))}
          </select>
        </label>
      )}
      <div className="pair">
        <label>
          Год выпуска
          <input
            type="number"
            inputMode="numeric"
            min={1950}
            max={max}
            required
            value={built}
            onChange={(e) => {
              setBuilt(e.target.value)
              if (!year || built === year) setYear(e.target.value)
            }}
          />
        </label>
        <label>
          Модельный год
          <input
            type="number"
            inputMode="numeric"
            min={1950}
            max={max + 1}
            required
            value={year}
            onChange={(e) => setYear(e.target.value)}
          />
        </label>
      </div>
      <label>
        Рынок поставки
        <select value={market} onChange={(e) => setMarket(e.target.value as Profile['market'])}>
          <option value="ru">Россия</option>
          <option value="us">США</option>
          <option value="other">Другой</option>
        </select>
      </label>
      <div className="pair">
        <label>
          Текущий пробег, км
          <input
            name="km"
            type="number"
            inputMode="numeric"
            min={0}
            max={9999999}
            defaultValue={g.km}
          />
        </label>
        <label>
          Км в месяц
          <input
            name="monthly"
            type="number"
            min={1}
            max={100000}
            inputMode="numeric"
            defaultValue={p?.monthly}
          />
        </label>
      </div>
      <small>
        Укажите км в месяц для прогноза сразу или оставьте пустым. Тогда используем показания
        одометра за 7–90 дней. Для автоподбора оставьте сроки пустыми.
      </small>
      {p?.table && (
        <small>Изменение машины или порога в км отключит автоплан и уберёт его напоминание.</small>
      )}
      <div className="stack" key={book?.url ?? String(same)}>
        {book ? (
          <>
            <a href={book.url} target="_blank" rel="noreferrer">
              Открыть регламент HAVAL {book.engine}
            </a>
            <label>
              Ближайшее ТО по книжке
              <select name="target" defaultValue={same && !p.manual ? (p.target ?? '') : ''}>
                <option value="">Подобрать автоматически</option>
                {schedule(book).map((r) => (
                  <option key={r.km} value={r.km}>
                    {r.name.split(' ·')[0]} · {fmt(r.km)} км / {r.months} мес.
                  </option>
                ))}
              </select>
            </label>
            <small>
              Выберите первое непройденное ТО. Месяцы считаются с начала эксплуатации. Учитывайте
              двигатель и тяжёлые условия.
            </small>
            <label>
              Свой порог вместо таблицы, км
              <input
                name="custom"
                type="number"
                min={1}
                max={9999999}
                defaultValue={same && p.manual ? p.target : undefined}
              />
            </label>
          </>
        ) : (
          <label>
            Порог ТО из вашей книжки, км
            <input
              type="number"
              name="target"
              min={1}
              max={9999999}
              defaultValue={same ? p.target : undefined}
            />
          </label>
        )}
        <label>
          Крайняя дата ТО по книжке
          <input type="date" name="deadline" defaultValue={same ? p.deadline : undefined} />
        </label>
        {book && (
          <details>
            <summary>Когда меняли тормозную жидкость?</summary>
            <label>
              Дата замены
              <input
                name="brakeDay"
                type="date"
                max={day}
                defaultValue={same ? p.brakeDay : undefined}
              />
            </label>
            <label>
              Пробег при замене, км
              <input
                name="brakeKm"
                type="number"
                min={0}
                max={9959999}
                defaultValue={same ? p.brakeKm : undefined}
              />
            </label>
          </details>
        )}
      </div>
    </Form>
  )
}

function Analysis({ p, km, day, rows }: { p: Profile; km?: number; day: string; rows: Recall[] }) {
  const [local, setLocal] = useState(false),
    [symptom, pick] = useState(symptoms[0]),
    [result, show] = useState(''),
    [checks, setChecks] = useState<Check[]>([]),
    [text, write] = useState(''),
    [desktop, setDesktop] = useState(false),
    [busy, wait] = useState(false)
  useEffect(() => {
    if (location.hostname === '127.0.0.1') {
      setDesktop(true)
      fetch('/api/qwen')
        .then((r) => r.json())
        .then((d) => setLocal(d.enabled === true))
        .catch(() => setLocal(false))
    }
  }, [])
  const own = symptom === custom
  const description = own ? text.trim() : undefined
  const disabled = busy || (own && text.trim().length < 5)
  const prompt = question(p, km, day, symptom, rows, description, desktop)
  function clear() {
    show('')
    setChecks([])
  }
  async function run(cloud = false) {
    if (disabled) return
    if (!cloud && own && !localOptions(description).length) {
      show(
        'Локальная модель не нашла подходящую группу. Уточните узел или попробуйте облачный анализ на сайте AutoMate.',
      )
      return
    }
    wait(true)
    clear()
    try {
      const answer = await ask(
        cloud
          ? {
              profile: p,
              km,
              day,
              symptom,
              description,
              components: rows.slice(0, 12).map((r) => r.Component.slice(0, 90)),
            }
          : { prompt, custom: own, count: own ? localOptions(description).length : undefined },
        cloud,
      )
      const list = parseChecks(answer, symptom, !cloud, description)
      setChecks(list)
      show(
        list.length
          ? cloud
            ? 'Три проверки для обсуждения с мастером'
            : 'Три проверки · Qwen на ПК'
          : 'Уточните, что происходит, когда начинается и как меняется при движении.',
      )
    } catch (error) {
      show(
        own
          ? error instanceof Error && error.message === '429'
            ? 'Лимит запросов. Повторите позже.'
            : 'Не удалось получить три проверки. Уточните описание или попробуйте позже.'
          : cloud
            ? error instanceof Error && error.message === '429'
              ? 'Лимит запросов. Повторите позже.'
              : 'Сервер анализа недоступен. Откройте список проверок без ИИ.'
            : 'Qwen недоступна. Проверьте запуск версии с моделью.',
      )
    } finally {
      wait(false)
    }
  }
  return (
    <section className="panel">
      <h2>Что проверить в сервисе</h2>
      <label>
        Что вы заметили?
        <select
          disabled={busy}
          value={symptom}
          onChange={(e) => {
            pick(e.target.value)
            clear()
          }}
        >
          {symptoms.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </label>
      {own && (
        <label>
          Опишите симптом
          <textarea
            disabled={busy}
            rows={4}
            maxLength={limit}
            value={text}
            placeholder="Например, на холостых печка дует холодным, а в движении салон прогревается."
            onChange={(e) => {
              write(e.target.value)
              clear()
            }}
          />
          <small>
            От 5 символов. Без VIN, номера машины и личных данных. {text.length} / {limit}
          </small>
        </label>
      )}
      {symptom !== symptoms[0] && (
        <p>
          Запишитесь на диагностику. При проблемах с тормозами, управлением, утечке топлива или дыме
          безопасно остановитесь и вызовите помощь.
        </p>
      )}
      {!own && (
        <details>
          <summary>Все проверки без ИИ</summary>
          {areas[symptom].map((x) => (
            <p key={x}>{x}</p>
          ))}
        </details>
      )}
      <small>
        ИИ предложит три проверки с учётом автомобиля и симптома. Он может ошибаться. Не используйте
        ответ для решения о безопасности поездки.
      </small>
      {local && (
        <button className="btn white" disabled={disabled} onClick={() => run()}>
          Разобрать с Qwen на ПК
        </button>
      )}
      {desktop && !local && (
        <small>
          Для локального анализа запустите AutoMate-Qwen.exe. Облачный анализ доступен на сайте
          AutoMate.
        </small>
      )}
      {!desktop && (
        <small>
          При анализе сервер и поставщик ИИ получат данные автомобиля, сроки ТО, симптом и узлы из
          отзывов. Документы и записи истории остаются на устройстве.
        </small>
      )}
      <details>
        <summary>Что получит модель</summary>
        <small>{prompt}</small>
      </details>
      {!desktop && (
        <button disabled={disabled} className="btn white" onClick={() => run(true)}>
          Выбрать три проверки с ИИ
        </button>
      )}
      <div role="status" className="analysis">
        {busy ? 'Анализируем…' : result}
        {checks.length > 0 && (
          <ol>
            {checks.map((c) => (
              <li key={c.title}>
                <b>{c.title}</b>
                <p>{c.why}</p>
              </li>
            ))}
          </ol>
        )}
      </div>
    </section>
  )
}

export function Forecast({ g, save, day }: Props) {
  const p = g.profile
  const [edit, setEdit] = useState(false),
    [status, tell] = useState(''),
    [rows, setRows] = useState<Recall[]>([]),
    [loading, wait] = useState(false),
    [error, fail] = useState('')
  function reset() {
    setEdit(false)
    setRows([])
    tell('')
    fail('')
    window.scrollTo(0, 0)
  }
  if (!p || edit)
    return (
      <div className="predict setup">
        <Setup g={g} save={save} day={day} finish={reset} />
        {p && (
          <button className="link" onClick={() => setEdit(false)}>
            Отмена
          </button>
        )}
      </div>
    )
  const book = bookFor(p),
    speed = pace(g),
    options = tables(p),
    active = options.find((t) => t.key === p.table),
    checks = forecast({ ...p, monthly: speed?.monthly }, g.km, day, speed?.day)
  async function search(car: Profile) {
    wait(true)
    tell('')
    setRows([])
    try {
      const r = await fetch(
        '/api/recalls?' +
          new URLSearchParams({ make: car.make, model: car.model, modelYear: String(car.year) }),
      )
      if (!r.ok) throw Error()
      const list: Recall[] = await r.json()
      setRows(list)
      tell(
        list.length
          ? 'Кампаний в США: ' + list.length + '. Применимость проверяется по VIN.'
          : 'Записей не найдено. Проверьте VIN у дилера.',
      )
    } catch {
      tell('Реестр недоступен. Повторите позже.')
    } finally {
      wait(false)
    }
  }
  function plan(name: string, km?: number, date?: string): Garage['tasks'] {
    if (g.tasks.some((t) => t.name === name && t.km === km && t.day === date)) return g.tasks
    return [
      ...g.tasks,
      {
        id: crypto.randomUUID(),
        fromPlan: true,
        category: name.startsWith('Проверить') ? 'Ремонт' : 'ТО',
        name,
        km,
        day: date,
        before: 500,
        ahead: 7,
      },
    ]
  }
  function reminder(name: string, km?: number, date?: string) {
    const exists = g.tasks.some(
      (t) => t.name === name && t.km === km && (name.startsWith('Проверить') || t.day === date),
    )
    return (
      <button
        className="btn white"
        disabled={exists}
        onClick={async () => {
          try {
            await save({
              ...g,
              tasks: plan(name, km, date),
            })
            fail('')
          } catch (e) {
            fail((e as Error).message)
          }
        }}
      >
        {exists ? 'Уже в делах' : 'Добавить в дела'}
      </button>
    )
  }
  return (
    <div className="predict work">
      <div className="stack">
        <section className="panel">
          <h2>
            {p.make} {p.model} · {p.built}
          </h2>
          <small>
            Модельный год {p.year} · {g.km == null ? 'Пробег неизвестен' : fmt(g.km) + ' км'}
          </small>
          <button className="btn white" disabled={loading} onClick={() => setEdit(true)}>
            Изменить данные и сроки
          </button>
          {error && <p role="alert">{error}</p>}
        </section>
        {warning(p) && (
          <section className="panel">
            <h2>Проверить отзыв HAVAL</h2>
            <p>
              У части F7 и F7x, изготовленных с декабря 2022 по декабрь 2023 года, в разъём под
              водительским сиденьем может попасть влага. Есть риск короткого замыкания и оплавления.
            </p>
            <b>Уточните у дилера по VIN, нужна ли бесплатная доработка.</b>
            <a target="_blank" rel="noreferrer" href={campaign}>
              Сообщение HAVAL · 29.01.2024
            </a>
            {reminder('Проверить отзыв HAVAL у дилера', undefined, day)}
          </section>
        )}
        <section className="panel">
          <h2>План обслуживания</h2>
          {book ? (
            <>
              <a href={book.url} target="_blank" rel="noreferrer">
                Регламент HAVAL {book.model} {book.year} {book.engine}
              </a>
              <small>
                Часть операций для обычных условий. Жидкость тормозов — 40 000 км или 24 месяца от
                замены. Введите её дату или пробег в профиле.
              </small>
            </>
          ) : !options.length ? (
            <small>
              Регламент для этой версии пока недоступен. Сверьте сроки с сервисной книжкой.
            </small>
          ) : null}
          <small>
            {speed
              ? fmt(Math.round(speed.monthly)) +
                ' км/мес. · ' +
                (speed.source === 'manual' ? 'задано вручную' : 'по одометру') +
                ' · показание от ' +
                date(speed.day)
              : 'Для расчёта даты подтвердите пробег и укажите км в месяц или обновите одометр ещё раз через неделю.'}
          </small>
          {active && (
            <>
              <a href={active.url} target="_blank" rel="noreferrer">
                {active.key}
              </a>
              <small>
                Автоплан включён. После выполнения добавим следующее ТО по таблице. Проверяйте
                календарные ограничения отдельно.
              </small>
              <Form
                button="Отключить автоплан"
                submit={async () =>
                  save({
                    ...g,
                    profile: { ...p, table: undefined, target: undefined, deadline: undefined },
                  })
                }
              >
                <small>Уберёт только текущее автоматическое напоминание.</small>
              </Form>
            </>
          )}
          {!p.target && !p.deadline && options.length > 0 && (
            <AutoPlan key={JSON.stringify(p)} g={g} save={save} day={day} p={p} />
          )}
          {!p.target && !p.deadline && (
            <Form
              button="Напомнить о ТО"
              submit={async (f) => {
                const target = num(f, 'target')
                const deadline = String(f.get('deadline') || '') || undefined
                if (!target && !deadline) throw Error('Укажите пробег или дату.')
                await save({
                  ...g,
                  profile: { ...p, manual: true, target, deadline },
                  tasks: plan('Плановое ТО', target, deadline),
                })
              }}
            >
              <div className="pair">
                <label>
                  Следующее ТО, км
                  <input name="target" type="number" inputMode="numeric" min={1} max={9999999} />
                </label>
                <label>
                  Дата ТО
                  <input type="date" name="deadline" />
                </label>
              </div>
              <small>
                Достаточно одного поля. Напоминание за 500 км или 7 дней. Для push включите
                уведомления. Пробег обновляется вручную.
              </small>
            </Form>
          )}
          {checks.map((c) => (
            <article className="stack" key={c.name}>
              <h3>{c.name}</h3>
              <b>
                {c.overdue
                  ? 'Срок наступил'
                  : c.left != null
                    ? 'Осталось ' + fmt(c.left) + ' км'
                    : 'Проверить срок'}
              </b>
              <span>
                {[c.km != null ? fmt(c.km) + ' км' : '', c.day ? date(c.day) : '']
                  .filter(Boolean)
                  .join(' или ')}
              </span>
              {c.projected && (
                <small>
                  Ориентировочно {date(c.projected)} при {fmt(Math.round(speed!.monthly))} км/мес.
                  от {date(speed!.day)}. {c.projected <= day ? 'Обновите пробег.' : ''}
                </small>
              )}
              {reminder(c.name, c.km, c.day)}
            </article>
          ))}
          {!!checks.length && (
            <small>
              Если указаны и дата, и пробег, сработает первый из сроков. Уже созданное дело можно
              изменить на вкладке «Дела».{' '}
              {book &&
                !p.manual &&
                !active &&
                'После выполнения неизменённого дела из прогноза обновим пробег следующего ТО по таблице. Новую дату уточните по книжке.'}
            </small>
          )}
        </section>
      </div>
      <div className="stack">
        <section className="panel">
          <h2>Отзывные кампании</h2>
          {p.market === 'us' ? (
            <>
              <small>
                Поиск в NHTSA передаёт марку, модель и модельный год. Ответы на английском.
              </small>
              <button className="btn white" disabled={loading} onClick={() => search(p)}>
                {loading ? 'Поиск…' : 'Проверить в NHTSA'}
              </button>
              <p role="status">{status}</p>
              {rows.map((r) => (
                <details key={r.NHTSACampaignNumber}>
                  <summary>
                    {r.Component} · {r.NHTSACampaignNumber}
                  </summary>
                  {r.parkIt && <b>Не эксплуатировать до проверки</b>}
                  {r.parkOutSide && <b>Парковать на улице</b>}
                  <p>{r.Summary}</p>
                  <p>{r.Remedy}</p>
                </details>
              ))}
              <a href="https://www.nhtsa.gov/recalls" target="_blank" rel="noreferrer">
                Проверить VIN в США
              </a>
            </>
          ) : (
            <>
              <p>
                Охват справочника ограничен. Уточните у официального дилера по VIN, есть ли открытые
                кампании.
              </p>
              {p.market === 'ru' && /^haval$/i.test(p.make) && <HavalSearch p={p} />}
              {p.market === 'ru' && (
                <a href="https://www.rst.gov.ru/" target="_blank" rel="noreferrer">
                  Росстандарт
                </a>
              )}
            </>
          )}
        </section>
        <Analysis key={JSON.stringify([rows, p, g.km])} p={p} km={g.km} day={day} rows={rows} />
      </div>
    </div>
  )
}

function HavalSearch({ p }: { p: Profile }) {
  const [manual, setManual] = useState(''),
    [news, setNews] = useState<string[]>([]),
    [message, tell] = useState(''),
    [busy, wait] = useState(false)
  async function check() {
    wait(true)
    setManual('')
    setNews([])
    tell('')
    try {
      const response = await fetch('/api/haval')
      if (!response.ok) throw Error()
      const data: { manuals: { url: string; model: string; year: number }[]; articles: string[] } =
        await response.json()
      const latest = data.manuals.find(
        (x) => x.year === p.year && x.model.toLowerCase() === p.model.toLowerCase(),
      )
      if (latest) setManual(latest.url)
      setNews(data.articles.filter((url) => url.split(/[-/]/).includes(p.model.toLowerCase())))
      tell(
        (latest
          ? latest.url === bookFor(p)?.url
            ? 'Ссылка на регламент совпадает.'
            : 'На сайте есть регламент. Сверьте сроки вручную.'
          : 'Точное издание не найдено.') +
          ' Публикации подобраны по модели без проверки года и VIN.',
      )
    } catch {
      tell('Сайт производителя недоступен. Попробуйте позже.')
    } finally {
      wait(false)
    }
  }
  return (
    <div className="stack">
      <button className="btn white" onClick={check} disabled={busy}>
        {busy ? 'Проверяем…' : 'Найти на сайте HAVAL'}
      </button>
      <small role="status">{message}</small>
      {manual && (
        <a href={manual} target="_blank" rel="noreferrer">
          PDF с сайта производителя
        </a>
      )}
      {news.map((url, i) => (
        <a key={url} href={url} target="_blank" rel="noreferrer">
          Сообщение об отзыве · {p.model} № {i + 1}
        </a>
      ))}
    </div>
  )
}

function AutoPlan({ p, g, save }: Props & { p: Profile }) {
  const options = tables(p)
  const [key, choose] = useState(options.length === 1 ? options[0].key : '')
  const table = options.find((t) => t.key === key)
  const common = table ?? options[0]
  const near = nearest(common, g.km)
  return (
    <div className="stack">
      <h3>ТО по регламенту</h3>
      {near && <b>Ближайшая отметка · {fmt(near.km)} км</b>}
      {options.length > 1 && (
        <label>
          Регламент для этой версии
          <select value={key} onChange={(e) => choose(e.target.value)}>
            <option value="">Выберите двигатель или комплектацию</option>
            {options.map((t) => (
              <option key={t.key}>{t.key}</option>
            ))}
          </select>
        </label>
      )}
      {table && (
        <a href={table.url} target="_blank" rel="noreferrer">
          {table.key} · источник
        </a>
      )}
      <small>
        {common.note} Проверьте, что предыдущие ТО пройдены. При тяжёлых условиях укажите свой срок.
      </small>
      {g.km == null ? (
        <p>Для подбора укажите текущий пробег в профиле.</p>
      ) : !near ? (
        <p>Пробег выше последней отметки. Укажите срок вручную.</p>
      ) : (
        table && (
          <Form
            button="Включить автоплан"
            submit={async (f) => {
              const deadline = String(f.get('limitDate') || '') || undefined
              const row = table.rows.find((r) => r.km === num(f, 'stage'))
              if (!row) throw Error('Выберите ТО')
              if (g.tasks.some((t) => t.category === 'ТО' && t.km === row.km))
                throw Error(
                  'На этот пробег уже есть дело ТО. Проверьте его перед включением автоплана.',
                )
              await save({
                ...g,
                profile: { ...p, manual: false, table: table.key, target: row.km, deadline },
                tasks: [
                  ...g.tasks,
                  {
                    id: crypto.randomUUID(),
                    category: 'ТО',
                    day: deadline,
                    automatic: true,
                    fromPlan: true,
                    name: row.name,
                    km: row.km,
                    ahead: 7,
                    before: 500,
                  },
                ],
              })
            }}
          >
            <label>
              Первое непройденное ТО
              <select name="stage" defaultValue={near.km}>
                {table.rows.map((r) => (
                  <option key={r.km} value={r.km}>
                    {r.name.split(' ·')[0]} · {fmt(r.km)} км
                  </option>
                ))}
              </select>
            </label>
            <label>
              Крайняя дата этого ТО, если известна
              <input type="date" name="limitDate" />
            </label>
            <small>
              За 500 км или 7 дней до более ранней из дат. Следующее ТО добавим после отметки о
              выполнении. Для push включите уведомления.
            </small>
          </Form>
        )
      )}
      <h3>Указать вручную</h3>
    </div>
  )
}
