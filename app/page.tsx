'use client'
import Image from 'next/image'
import { CarForm } from './catalog'
import { Forecast } from './forecast'
import { useEffect, useRef, useState } from 'react'
import { hours, clock } from '../lib/window'
import { Theme } from './theme'
import { get, update } from 'idb-keyval'
import {
  Bell,
  Activity,
  CalendarDays,
  ChartNoAxesColumn,
  Check,
  ChevronRight,
  CloudDownload,
  FileText,
  Hammer,
  Gauge,
  History,
  Plus,
  ShieldCheck,
  Wrench,
  ScanLine,
  CalendarCheck,
  Repeat2,
} from 'lucide-react'
import { prediction, recordMileage } from '../lib/motion'
import {
  categories,
  empty,
  garage,
  due,
  stats,
  today,
  type Entry,
  type Task,
  type Garage,
} from '../lib/care'
import { connect, disconnect, enabled } from '../lib/device'
import { backup, download, restore } from '../lib/documents'
import { Form, Modal, Reminder, RecordForm, QuickForm } from './forms'

const key = 'care-garage-v1'
type Snapshot = { revision: string; garage: Garage }
const tabs = [
  ['home', 'Дела', CalendarDays],

  ['log', 'История', History],
  ['forecast', 'Прогноз', Activity],
  ['stats', 'Расходы', ChartNoAxesColumn],
] as const
const templates = [
  ['Замена масла', Wrench],
  ['Продлить ОСАГО', ShieldCheck],
  ['Плановое ТО', CalendarCheck],
  ['Ремонт по заказ-наряду', Hammer],
] as const
const fmt = (x: number) => x.toLocaleString('ru-RU', { maximumFractionDigits: 2 })
const money = (x: number) => fmt(x / 100) + ' ₽'
function Estimate({ result, day }: { result: ReturnType<typeof prediction>; day: string }) {
  if (!result) return null
  return (
    <small>
      {result.eta <= day
        ? 'Проверьте пробег — расчётная дата наступила'
        : 'По пробегу ≈ ' + date(result.eta)}{' '}
      · {result.notice <= day ? 'пора проверить' : 'предупреждение с ' + date(result.notice)}
    </small>
  )
}
const date = (d: string) => d.split('-').reverse().join('.')
const titles = {
  task: 'Новое дело',
  done: 'Отметить выполнение',
  entry: 'Новая запись',
  car: 'Автомобиль',
  settings: 'Уведомления',
  backup: 'Резервная копия',
}
type Popup = { type: keyof typeof titles; task?: Task; entry?: Entry; preset?: string }

function Navigation({ tab }: { tab: string }) {
  const index = tabs.findIndex(([id]) => id === tab)
  const gesture = useRef<{ x: number; id: number; dragging: boolean } | null>(null)
  const suppress = useRef(false)
  function position(e: React.PointerEvent<HTMLElement>) {
    const { left, width } = e.currentTarget.getBoundingClientRect()
    return Math.min(
      tabs.length - 1,
      Math.max(0, ((e.clientX - left - 5) / (width - 10)) * tabs.length - 0.5),
    )
  }
  function release(nav: HTMLElement) {
    gesture.current = null
    nav.removeAttribute('data-drag')
    nav.style.removeProperty('--drag')
  }
  return (
    <nav
      aria-label="Разделы"
      style={{ '--active': index } as React.CSSProperties}
      onPointerDown={(e) => {
        suppress.current = false
        if (e.button !== 0 || !e.isPrimary || !matchMedia('(max-width: 800px)').matches) return
        gesture.current = { x: e.clientX, id: e.pointerId, dragging: false }
      }}
      onPointerMove={(e) => {
        const g = gesture.current
        if (!g || g.id !== e.pointerId) return
        if (!g.dragging) {
          if (Math.abs(e.clientX - g.x) < 7) return
          g.dragging = true
          e.currentTarget.setPointerCapture(e.pointerId)
          e.currentTarget.dataset.drag = 'true'
        }
        e.currentTarget.style.setProperty('--drag', String(position(e)))
      }}
      onPointerUp={(e) => {
        const g = gesture.current
        if (!g || g.id !== e.pointerId) return
        // A tap after a swipe can end without a synthesized click on touch screens.
        const tapped =
          e.pointerType === 'touch' && e.target instanceof Element && e.target.closest('a')
        if (g.dragging || tapped) {
          suppress.current = true
          const next = g.dragging
            ? tabs[Math.round(position(e))][0]
            : tapped && tapped.hash.slice(1)
          if (next && location.hash !== '#' + next) location.hash = next
        }
        release(e.currentTarget)
      }}
      onPointerCancel={(e) => release(e.currentTarget)}
      onLostPointerCapture={(e) => {
        if (e.target === e.currentTarget) release(e.currentTarget)
      }}
      onPointerLeave={(e) => {
        if (e.pointerType === 'mouse' && !gesture.current?.dragging) release(e.currentTarget)
      }}
      onClickCapture={(e) => {
        if (suppress.current && e.detail) {
          e.preventDefault()
          suppress.current = false
        }
      }}
    >
      <span className="lens" aria-hidden />
      {tabs.map(([k, label, Icon]) => (
        <a key={k} href={'#' + k} draggable={false} aria-current={tab === k ? 'page' : undefined}>
          <Icon aria-hidden />
          {label}
        </a>
      ))}
    </nav>
  )
}
function Odometer({ km }: { km?: number }) {
  const start = Math.max(0, Math.floor((km ?? 0) / 2000) * 2000 - 2000)
  return (
    <div className="odometer" aria-hidden="true">
      <div className="ticks">
        {Array.from({ length: 41 }, (_, i) => (
          <i key={i} />
        ))}
        {km != null && <span style={{ width: ((km - start) / 4000) * 100 + '%' }} />}
      </div>
      {km != null && (
        <div className="spread">
          {[start, start + 2000, start + 4000].map((n) => (
            <small key={n}>{fmt(n)}</small>
          ))}
        </div>
      )}
    </div>
  )
}
function Totals({ g }: { g: Garage }) {
  const { months, amounts, per, sum } = stats(g)
  function bars(records: [string, number][]) {
    return records.map(([label, value]) => (
      <div key={label} className="cost">
        <div className="spread">
          <span>{label}</span>
          <b>{money(value)}</b>
        </div>
        <div>
          <i style={{ width: (100 * value) / Math.max(...records.map((r) => r[1])) + '%' }} />
        </div>
      </div>
    ))
  }
  return (
    <div className="work">
      <div className="stack">
        <section className="panel featured">
          <span>Учтено за всё время</span>
          <strong>{money(sum)}</strong>
          <span>
            {per === null
              ? 'Для расчёта на км обновите пробег дважды.'
              : money(per) + ' / км с ' + date(g.since) + ' · ' + fmt(g.km! - g.start!) + ' км'}
          </span>
          <small>Без топлива. Учитываем только внесённые суммы.</small>
        </section>
        <section className="panel">
          <h2>По месяцам</h2>
          {months.size ? (
            bars(
              [...months]
                .sort(([a], [b]) => b.localeCompare(a))
                .map(([m, v]) => [
                  new Date(m + '-01T12:00:00').toLocaleString('ru-RU', {
                    month: 'long',
                    year: 'numeric',
                  }),
                  v,
                ]),
            )
          ) : (
            <p>Добавьте сумму в историю, чтобы увидеть график.</p>
          )}
        </section>
      </div>
      <section className="panel">
        <h2>По категориям</h2>
        {amounts.size ? bars([...amounts].sort((a, b) => b[1] - a[1])) : <p>Пока нет расходов.</p>}
      </section>
    </div>
  )
}
function HistoryPanel({
  docs,
  toggle,
  entries,
  edit,
}: {
  docs: boolean
  toggle: (value: boolean) => void
  entries: Entry[]
  edit: (entry: Entry) => void
}) {
  const [query, search] = useState('')
  const [category, chooseCategory] = useState('')
  const [feature, chooseFeature] = useState('')
  const [format, chooseFormat] = useState('')
  const active = query || category || feature || docs
  const term = query.trim().toLowerCase()
  const matches = entries
    .filter((e) => {
      if (category && e.category !== category) return false
      if (docs && !e.file) return false
      if (docs && format && !e.file?.type.startsWith(format)) return false
      if (feature === 'cost' && e.amount == null) return false
      if (feature === 'missing' && e.amount != null) return false
      if (feature === 'km' && e.km == null) return false
      if (feature === 'noKm' && e.km != null) return false
      return [e.name, e.note, e.day, date(e.day), e.category].join(' ').toLowerCase().includes(term)
    })
    .sort((a, b) => b.day.localeCompare(a.day))
  function reset() {
    search('')
    chooseCategory('')
    chooseFeature('')
    chooseFormat('')
    toggle(false)
  }
  return (
    <section className="panel">
      <input
        aria-label="Поиск"
        placeholder="Название, дата или заметка"
        value={query}
        onChange={(e) => search(e.target.value)}
      />
      <div className="historyFilters">
        <select
          aria-label="Категория записи"
          value={category}
          onChange={(e) => chooseCategory(e.target.value)}
        >
          <option value="">Все категории</option>
          {categories.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <select
          aria-label="Признак записи"
          value={feature}
          onChange={(e) => chooseFeature(e.target.value)}
        >
          <option value="">Любые записи</option>
          <option value="cost">С суммой</option>
          <option value="missing">Без суммы</option>
          <option value="km">С пробегом</option>
          <option value="noKm">Без пробега</option>
        </select>
      </div>
      <div className="spread historyFiles">
        <label className="fileOnly">
          <input
            type="checkbox"
            checked={docs}
            onChange={(e) => {
              chooseFormat('')
              toggle(e.target.checked)
            }}
          />
          Только с файлами
        </label>
        {docs && (
          <select
            aria-label="Формат файла"
            value={format}
            onChange={(e) => chooseFormat(e.target.value)}
          >
            <option value="">Все файлы</option>
            <option value="application/pdf">PDF</option>
            <option value="image/">Фото</option>
          </select>
        )}
      </div>
      {active && (
        <div className="spread">
          <small role="status">
            Найдено {matches.length} из {entries.length}
          </small>
          <button className="link" onClick={reset}>
            Сбросить
          </button>
        </div>
      )}
      {!matches.length && (
        <p>{active ? 'Ничего не найдено' : 'Отмечайте выполненные дела или добавьте запись.'}</p>
      )}
      {matches.map((e) => (
        <button className="rowCare" key={e.id} onClick={() => edit(e)}>
          {e.file ? <FileText /> : <Wrench />}
          <span>
            <b>{e.name}</b>
            <small>
              {date(e.day)} · {e.category}
              {e.file && (e.file.type === 'application/pdf' ? ' · PDF' : ' · Фото')}
              {e.km != null ? ' · ' + fmt(e.km) + ' км' : ''}
            </small>
          </span>
          {e.amount != null && <b>{money(e.amount)}</b>}
          <ChevronRight />
        </button>
      ))}
    </section>
  )
}

export default function App() {
  const [docs, setDocs] = useState(false),
    [tab, go] = useState('home'),
    [modal, open] = useState<Popup>(),
    [data, load] = useState<Snapshot>()
  const [notice, tell] = useState(''),
    [push, setPush] = useState(false),
    [busy, wait] = useState(false),
    [day, setDay] = useState('')
  const sync = useRef(Promise.resolve())
  function synchronize(g: Garage) {
    sync.current = sync.current
      .then(async () => {
        if (await enabled()) {
          await connect(g)
          setPush(true)
          tell('')
        }
      })
      .catch(() =>
        tell(
          'Сроки сохранены на устройстве. Сервер не обновлён. Проверьте подключение и уведомления.',
        ),
      )
  }
  useEffect(() => {
    function home() {
      location.hash = 'home'
    }
    function change() {
      setDocs(location.hash === '#docs')
      go(
        location.hash === '#docs'
          ? 'log'
          : (tabs.find(([s]) => '#' + s === location.hash)?.[0] ?? 'home'),
      )
      open(undefined)
      scrollTo(0, 0)
    }
    function init() {
      setDay(today())
      get<Snapshot>(key)
        .then(async (s) => {
          const current = s
            ? { revision: s.revision, garage: garage.parse(s.garage) }
            : { revision: '', garage: empty() }
          load(current)
          setPush(!!(await enabled()))
          synchronize(current.garage)
        })
        .catch(() => tell('Не удалось открыть хранилище. Проверьте доступ к данным сайта.'))
    }
    change()
    init()
    window.addEventListener('hashchange', change)
    window.addEventListener('online', init)
    const timer = setInterval(() => setDay(today()), 60000)
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker
        .register('/sw.js', { updateViaCache: 'none' })
        .catch(() => tell('Сервис уведомлений недоступен. Проверьте HTTPS и соединение.'))
      navigator.serviceWorker.addEventListener('message', home)
    }
    return () => {
      clearInterval(timer)
      window.removeEventListener('hashchange', change)
      window.removeEventListener('online', init)
      navigator.serviceWorker?.removeEventListener('message', home)
    }
  }, [])
  function close() {
    open(undefined)
  }
  if (!data)
    return (
      <main className="shell">
        <p role="status">{notice || 'Открываем AutoMate…'}</p>
      </main>
    )
  const g = data.garage
  async function save(next: Garage, restoring = false) {
    if (!restoring && next.km != null && next.km !== g.km) next = recordMileage(next, today())
    if (!restoring && g.profile?.table && !next.profile?.table)
      next = { ...next, tasks: next.tasks.filter((t) => !t.automatic) }
    const parsed = garage.safeParse(next)
    if (!parsed.success) throw Error('Проверьте значения и количество дел (до 150).')
    const snapshot = { revision: crypto.randomUUID(), garage: parsed.data }
    try {
      await update<Snapshot>(key, (old) => {
        if ((old?.revision ?? '') !== data?.revision) throw Error('conflict')
        return snapshot
      })
    } catch {
      const other = await get<Snapshot>(key).catch(() => undefined)
      const msg =
        other && other.revision !== data?.revision
          ? 'Данные изменились в другой вкладке. Обновите страницу.'
          : 'Запись не сохранена. Проверьте свободное место и доступ к хранилищу.'
      tell(msg)
      throw Error(msg)
    }
    load(snapshot)
    close()
    synchronize(next)
  }
  async function toggle(off = false) {
    wait(true)
    tell('')
    try {
      const status = off ? await disconnect() : await connect(g, true)
      setPush(!off)
      tell(
        off
          ? 'Уведомления отключены'
          : status === 'pending'
            ? 'Тест стоит в очереди, сервис пока не подтвердил отправку.'
            : 'Сервис принял тест. Проверьте центр уведомлений.',
      )
    } catch (err) {
      setPush(!!(await enabled()))
      tell(err instanceof Error ? err.message : 'Ошибка подключения')
    } finally {
      wait(false)
    }
  }
  const tasks = g.tasks
    .map((t) => {
      const state = due(t, g.km, day)
      const estimate = prediction(g, t)
      if (state.urgency === 2 && estimate && estimate.notice <= day) state.urgency = 1
      return { ...state, t, estimate }
    })
    .sort(
      (a, b) =>
        a.urgency - b.urgency ||
        (a.days ?? Infinity) - (b.days ?? Infinity) ||
        (a.left ?? Infinity) - (b.left ?? Infinity),
    )

  const newTask = () => open({ type: 'task' }),
    add = () => open({ type: 'entry' }),
    settings = () => open({ type: 'settings' })
  const archive = (
    <button className="btn white" onClick={() => open({ type: 'backup' })}>
      <CloudDownload />
      Резервная копия
    </button>
  )
  return (
    <>
      <header>
        <div className="shell">
          <a href="#home" className="brand">
            <Image src="/dial.svg" alt="" width={32} height={32} unoptimized />
            AutoMate
          </a>
          <Navigation tab={tab} />
          <div className="tools">
            <Theme />
            <button className="alertsButton" aria-label="Уведомления" onClick={settings}>
              <Bell />
            </button>
            {tab !== 'stats' && tab !== 'forecast' && (
              <button className="newButton" onClick={tab === 'home' ? newTask : add}>
                <Plus />
                <span>{tab === 'home' ? 'Новое дело' : 'Добавить'}</span>
              </button>
            )}
          </div>
        </div>
      </header>
      <main className="shell" key={tab}>
        <div className="heading">
          <h1>{tab === 'home' ? 'Уход за авто' : tabs.find(([s]) => s === tab)?.[1]}</h1>
        </div>
        {notice && (
          <p className="noticeCare" role="status">
            {notice}
          </p>
        )}
        {tab === 'home' ? (
          <div className="work">
            <div className="stack">
              <section className="vehicle">
                <div>
                  <small>
                    <button
                      type="button"
                      className="vehicleName"
                      onClick={() => open({ type: 'car' })}
                    >
                      {g.name} <ChevronRight size={16} aria-hidden />
                    </button>
                  </small>
                  <h2 className={g.km == null ? 'empty' : ''}>
                    {g.km == null ? 'Пробег не указан' : fmt(g.km) + ' км'}
                  </h2>
                  <button className="btn white" onClick={() => open({ type: 'car' })}>
                    <Gauge />
                    {g.km == null ? 'Указать пробег' : 'Обновить'}
                  </button>
                </div>
                <Odometer km={g.km} />
                {g.profile && !g.tasks.length && (
                  <a href="#forecast" className="carPlan">
                    План обслуживания <ChevronRight />
                  </a>
                )}
              </section>
              <section className="panel">
                <div className="spread">
                  <h2>Ближайшие дела</h2>
                  {tasks.length > 0 && <b className="badge">{tasks.length}</b>}
                </div>
                {!tasks.length && (
                  <p>Выберите дело, чтобы задать срок или отсканировать документ.</p>
                )}
                {tasks.map(({ t, urgency, days, left, estimate }) => (
                  <div key={t.id} className={'taskItem urgency' + urgency}>
                    <button onClick={() => open({ type: 'task', task: t })}>
                      <span>
                        <small className="eventTag">
                          {t.category} · {['Пора', 'Скоро', 'По плану'][urgency]}{' '}
                          {t.step || t.months ? <Repeat2 size={14} /> : null}
                        </small>
                        <b>{t.name}</b>
                        <Estimate result={estimate} day={day} />
                        {t.day && (
                          <small>
                            {date(t.day)} ·{' '}
                            {days === 0
                              ? 'сегодня'
                              : days! < 0
                                ? 'просрочено на ' + -days! + ' дн.'
                                : 'через ' + days + ' дн.'}
                          </small>
                        )}
                        {t.km !== undefined && (
                          <small>
                            {fmt(t.km)} км ·{' '}
                            {left === undefined
                              ? 'укажите пробег'
                              : left > 0
                                ? 'осталось ' + fmt(left) + ' км'
                                : left < 0
                                  ? 'сверх срока ' + fmt(-left) + ' км'
                                  : 'срок наступил'}
                          </small>
                        )}
                      </span>
                      <ChevronRight />
                    </button>
                    <button
                      className="finish"
                      aria-label={'Выполнено · ' + t.name}
                      onClick={() => open({ type: 'done', task: t })}
                    >
                      <Check />
                    </button>
                  </div>
                ))}
                {!!tasks.length && g.km == null && tasks.some((x) => x.t.km !== undefined) && (
                  <small>Укажите текущий пробег для проверки интервалов.</small>
                )}
                {!!tasks.length && <h3>Добавить</h3>}
                {templates.map(([name, Icon]) => (
                  <button
                    key={name}
                    className="template"
                    onClick={() =>
                      open({ type: name.startsWith('Ремонт') ? 'entry' : 'task', preset: name })
                    }
                  >
                    <span>
                      <Icon />
                      {name}
                    </span>
                    <Plus />
                  </button>
                ))}
              </section>
            </div>
            <div className="stack">
              <section className="panel featured">
                <h2>
                  <Bell />
                  Уведомления
                </h2>
                <p>
                  {push
                    ? 'Отправка с ' +
                      clock(hours(g).start) +
                      ' до ' +
                      clock(hours(g).end) +
                      ' по местному времени.'
                    : 'Получайте напоминания, даже когда приложение закрыто.'}
                </p>
                <button className="btn white" onClick={settings}>
                  {push ? 'Настроить' : 'Подключить'}
                  <ChevronRight />
                </button>
                <small>
                  Для ТО и ремонта дата предупреждения рассчитывается по темпу езды. Обновляйте
                  одометр или задайте км в месяц в «Прогнозе».
                </small>
              </section>
              <section className="panel">
                <h2>
                  <ScanLine />
                  Сканер
                </h2>
                <p>
                  Сфотографируйте полис или заказ-наряд. Приложение предложит категорию и найденные
                  данные.
                </p>
                <button className="btn primary" onClick={add}>
                  <Plus />
                  Добавить документ
                </button>
                <a href="#docs" className="link">
                  Записи с файлами · {g.entries.filter((x) => x.file).length}
                </a>
              </section>
            </div>
          </div>
        ) : tab === 'forecast' ? (
          <Forecast g={g} save={save} day={day} />
        ) : tab === 'stats' ? (
          <Totals g={g} />
        ) : (
          <div className="work">
            <HistoryPanel
              entries={g.entries}
              docs={docs}
              toggle={(checked) => {
                setDocs(checked)
                window.history.replaceState(window.history.state, '', checked ? '#docs' : '#log')
              }}
              edit={(entry) => open({ type: 'entry', entry })}
            />
            <section className="panel">
              <h2>
                <ShieldCheck />
                На этом устройстве
              </h2>
              <p>
                Сохраните копию в «Файлы» или на другой носитель. При удалении данных сайта
                оригиналы в браузере пропадут.
              </p>
              {archive}
            </section>
          </div>
        )}
      </main>
      {modal && (
        <Modal
          close={close}
          title={
            modal.entry
              ? 'Запись'
              : (modal.preset ??
                (modal.type === 'task' && modal.task ? 'Изменить дело' : titles[modal.type]))
          }
        >
          {modal.preset ? (
            <QuickForm g={g} save={save} preset={modal.preset} scanFirst={modal.type === 'entry'} />
          ) : modal.type === 'car' ? (
            <CarForm g={g} save={save} />
          ) : modal.type === 'task' ? (
            <Reminder g={g} save={save} item={modal.task} />
          ) : modal.type === 'entry' || modal.type === 'done' ? (
            <RecordForm g={g} save={save} item={modal.entry} done={modal.task} />
          ) : modal.type === 'settings' ? (
            <div className="stack">
              <p>
                На iPhone с iOS 16.4 или новее откройте Safari → «Поделиться» → «На экран Домой».
                Запустите с иконки и разрешите уведомления. На Android выберите «Установить
                приложение» в меню Chrome.
              </p>
              <small>
                Сервер получает расписание и подписку устройства. Названия дел, файлы и пробег
                остаются здесь.
              </small>
              <button className="btn primary" disabled={busy} onClick={() => toggle()}>
                <Bell />
                {push ? 'Отправить тест' : 'Включить и проверить'}
              </button>
              {notice && <p role="status">{notice}</p>}
              {push && (
                <button className="link" disabled={busy} onClick={() => toggle(true)}>
                  Отключить уведомления
                </button>
              )}
              <Form
                submit={async (f) => {
                  function minutes(field: string) {
                    const [h, m] = String(f.get(field)).split(':').map(Number)
                    return h * 60 + m
                  }
                  const start = minutes('start'),
                    end = minutes('end')
                  if (start === end) throw Error('Выберите разное время начала и окончания.')
                  await save({
                    ...g,
                    predict: f.has('predict'),
                    hour: Math.floor(start / 60),
                    hours: { start, end },
                  })
                }}
                button="Сохранить время"
              >
                <h3>Когда отправлять напоминания</h3>
                <label className="fileOnly">
                  <input type="checkbox" name="predict" defaultChecked={g.predict !== false} />{' '}
                  Предупреждать по темпу езды
                </label>
                <small>
                  Для ТО и ремонта выбираем более ранний срок по дням или километрам. Отключение
                  сохранит напоминания по дате и фактическому пробегу.
                </small>
                <div className="pair">
                  <label>
                    С
                    <input type="time" required name="start" defaultValue={clock(hours(g).start)} />
                  </label>
                  <label>
                    До
                    <input type="time" required name="end" defaultValue={clock(hours(g).end)} />
                  </label>
                </div>
                <small>
                  Местное время. Можно выбрать интервал через полночь. Вне интервала отправка
                  переносится на его начало. Тест отправляется сразу.
                </small>
              </Form>
            </div>
          ) : (
            <Form
              button="Продолжить"
              submit={async (f) => {
                const password = String(f.get('password')),
                  file = f.get('file') as File
                if (file.name) {
                  let restored: Garage
                  try {
                    restored = await restore(file, password)
                  } catch {
                    throw Error('Неверный пароль или файл повреждён')
                  }
                  if (confirm('Заменить текущие записи копией «' + restored.name + '»?'))
                    await save(restored, true)
                } else {
                  download(await backup(g, password), 'AutoMate-' + today() + '.care')
                  close()
                }
              }}
            >
              <p>
                Оставьте выбор файла пустым для создания зашифрованной копии. Для восстановления
                выберите файл .care и введите его пароль.
              </p>
              <label>
                Пароль копии
                <input name="password" type="password" minLength={10} required autoComplete="off" />
              </label>
              <small>
                Минимум 10 символов. Сохраните пароль отдельно. Восстановить его нельзя.
              </small>
              <label>
                Файл для восстановления
                <input type="file" name="file" accept=".care" />
              </label>
            </Form>
          )}
        </Modal>
      )}
    </>
  )
}
