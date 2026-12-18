import { useEffect, useRef, useState, type ReactNode, type FormEvent } from 'react'
import { hours } from '../lib/window'
import { Camera, FileText, X, Trash2 } from 'lucide-react'
import {
  categories,
  complete,
  entry,
  task,
  today,
  type Entry,
  type Task,
  type Garage,
  type Category,
} from '../lib/care'
import { eventFile } from '../lib/calendar'
import Image from 'next/image'
import { attachment, scan, scanWithQwen, original, download } from '../lib/documents'

export function Modal({
  title,
  close,
  children,
}: {
  title: string
  close: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog ref={ref} aria-label={title} onCancel={close}>
      <div className="dialogBody">
        <div className="spread">
          <h2>{title}</h2>
          <button aria-label="Закрыть" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
export function Form({
  children,
  submit,
  button = 'Сохранить',
  disabled = false,
}: {
  children: ReactNode
  submit: (v: FormData) => Promise<void>
  button?: string
  disabled?: boolean
}) {
  const [busy, wait] = useState(false),
    [error, fail] = useState('')
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    wait(true)
    fail('')
    try {
      await submit(new FormData(e.currentTarget))
    } catch (err) {
      fail(err instanceof Error ? err.message : 'Ошибка сохранения')
    } finally {
      wait(false)
    }
  }
  return (
    <form className="stack" onSubmit={save}>
      {children}
      {error && <p role="alert">{error}</p>}
      <button className="btn primary" disabled={busy || disabled}>
        {busy ? 'Сохранение…' : button}
      </button>
    </form>
  )
}
const str = (f: FormData, k: string) => String(f.get(k) ?? '').trim()
export const num = (f: FormData, k: string) =>
  str(f, k) ? Number(str(f, k).replace(',', '.')) : undefined
export function NumberField({
  name,
  title,
  value,
  max = 9999999,
  min = 0,
}: {
  name: string
  title: string
  value?: number
  max?: number
  min?: number
}) {
  return (
    <label>
      {title}
      <input
        type="number"
        inputMode="numeric"
        name={name}
        defaultValue={value}
        min={min}
        max={max}
      />
    </label>
  )
}
type Props = { g: Garage; save: (g: Garage) => Promise<void> }
function CategoryField({ value, change }: { value: Category; change: (v: Category) => void }) {
  return (
    <label>
      Категория
      <select name="category" value={value} onChange={(e) => change(e.target.value as Category)}>
        {categories.map((c) => (
          <option key={c}>{c}</option>
        ))}
      </select>
    </label>
  )
}
function presetCategory(preset: string): Category {
  if (preset.includes('ОСАГО')) return 'Страховка'
  return preset.toLowerCase().includes('ремонт') ? 'Ремонт' : 'ТО'
}
export function QuickForm({
  preset,
  scanFirst,
  ...props
}: Props & { preset: string; scanFirst: boolean }) {
  const [record, select] = useState(scanFirst)
  return (
    <div className="stack">
      <div className="modes">
        <button aria-pressed={!record} onClick={() => select(false)}>
          Запланировать
        </button>
        <button aria-pressed={record} onClick={() => select(true)}>
          <Camera size={17} /> Сканировать
        </button>
      </div>
      <div hidden={record}>
        <Reminder {...props} preset={scanFirst ? 'Проверить необходимость ремонта' : preset} />
      </div>
      <div hidden={!record}>
        <RecordForm {...props} preset={preset} />
      </div>
    </div>
  )
}
export function Reminder({ g, save, item, preset }: { item?: Task; preset?: string } & Props) {
  const base =
    item?.automatic && g.profile
      ? {
          ...g,
          profile: { ...g.profile, table: undefined, target: undefined, deadline: undefined },
        }
      : g
  const related = g.entries.find((e) => e.id === item?.record)
  const [cat, set] = useState<Category>(item?.category ?? presetCategory(preset ?? ''))
  return (
    <Form
      submit={async (f) => {
        const day = str(f, 'day') || undefined,
          km = num(f, 'km')
        if (!day && km === undefined) throw Error('Укажите дату или пробег')
        const parsed = task.safeParse({
          name: str(f, 'name'),
          category: cat,
          day,
          km,
          id: crypto.randomUUID(),
          record: item?.record,
          months: num(f, 'months'),
          step: num(f, 'step'),
          ahead: num(f, 'ahead') ?? 0,
          before: num(f, 'before') ?? 0,
        })
        if (!parsed.success) throw Error('Проверьте название и сроки')
        await save({ ...base, tasks: [parsed.data, ...g.tasks.filter((t) => t.id !== item?.id)] })
      }}
    >
      {item?.automatic && (
        <small>
          Изменение или удаление этого дела остановит автоматический переход к следующему ТО.
        </small>
      )}
      {related?.file && (
        <button type="button" className="btn white" onClick={() => original(related)}>
          <FileText />
          Скачать · {related.name}
        </button>
      )}
      {item?.day && (
        <>
          <button
            type="button"
            className="btn white"
            onClick={() =>
              download(
                new Blob(
                  [
                    eventFile(
                      item,
                      Math.floor(hours(g).start / 60),
                      undefined,
                      hours(g).start % 60,
                    ),
                  ],
                  { type: 'text/calendar;charset=utf-8' },
                ),
                'AutoMate.ics',
              )
            }
          >
            Добавить в календарь
          </button>
          <small>
            Откройте файл в календаре. Это копия сохранённого срока, изменения не синхронизируются.
          </small>
        </>
      )}
      <label>
        Что сделать
        <input
          name="name"
          required
          maxLength={100}
          defaultValue={item?.name ?? preset}
          placeholder="Например, заменить масло"
        />
      </label>
      <CategoryField value={cat} change={set} />
      <div className="pair">
        <label>
          Срок
          <input type="date" name="day" defaultValue={item?.day} />
        </label>
        <NumberField name="km" title="На пробеге, км" value={item?.km} />
      </div>
      <small>
        Достаточно одного срока. При двух сработает тот, который наступит раньше. Пробег обновляется
        вручную.
      </small>
      <div className="pair">
        <NumberField name="ahead" title="Заранее, дней" max={90} value={item?.ahead ?? 7} />
        <NumberField name="before" title="Заранее, км" value={item?.before ?? 500} />
      </div>
      <div className="pair">
        <NumberField name="months" title="Повтор, мес." min={1} max={120} value={item?.months} />
        <NumberField name="step" title="Повтор, км" min={1} value={item?.step} />
      </div>
      <small>
        Повтор считается от выполнения. Для разового дела оставьте оба интервала пустыми.
      </small>
      {item && (
        <button
          type="button"
          className="danger"
          onClick={async () => {
            if (confirm('Удалить напоминание?'))
              await save({ ...base, tasks: g.tasks.filter((t) => t.id !== item.id) })
          }}
        >
          <Trash2 />
          Удалить напоминание
        </button>
      )}
    </Form>
  )
}

// User edits always win; detaching the file drops only its suggestions.
function useSuggested<T>(suggestion: T) {
  const [manual, set] = useState<T>()
  return [manual ?? suggestion, set] as const
}
export function RecordForm({
  g,
  save,
  done,
  item,
  preset,
}: { preset?: string; done?: Task; item?: Entry } & Props) {
  const [info, suggest] = useState<Awaited<ReturnType<typeof scan>>>()
  const fresh = !item && !done
  const chosen = preset ? presetCategory(preset) : undefined
  const [category, setCat] = useSuggested<Category>(
    item?.category ?? done?.category ?? chosen ?? info?.category ?? 'Прочее',
  )
  const detected = info?.oil ? 'Замена масла' : info?.category
  const mismatch =
    !!info && !!preset && (info.category !== chosen || (info.oil && preset !== 'Замена масла'))
  const defaultName =
    chosen === 'Страховка' ? 'Полис ОСАГО' : chosen === 'Ремонт' ? 'Ремонт' : (preset ?? '')
  const title = detected === 'Страховка' ? 'Страховой полис' : detected
  const [name, setName] = useSuggested(
    item?.name ??
      done?.name ??
      (title && title !== 'Прочее' && !mismatch
        ? title + (info?.number ? ' · № ' + info.number : '')
        : defaultName),
  )
  const [day, setDay] = useSuggested(
    item?.day ?? (info?.day && info.day <= today() ? info.day : today()),
  )
  const [amount, setAmount] = useSuggested(
    String(item?.amount != null ? item.amount / 100 : (info?.amount ?? '')),
  )
  const [km, setKm] = useSuggested(String(item?.km ?? (done ? g.km : undefined) ?? info?.km ?? ''))
  const [expiry, setExpiry] = useSuggested(fresh && !mismatch ? (info?.expiry ?? '') : '')
  const [file, setFile] = useState(item?.file),
    [reading, lock] = useState(false),
    [status, tell] = useState('')
  const [available, setAvailable] = useState(false)
  useEffect(() => {
    if (!file || location.hostname !== '127.0.0.1') return
    fetch('/api/qwen')
      .then((r) => r.json())
      .then((data) => setAvailable(data.enabled === true))
      .catch(() => setAvailable(false))
  }, [file])
  async function secondRead() {
    if (!file || reading) return
    lock(true)
    tell('Qwen читает документ на этом ПК…')
    try {
      const result = await scanWithQwen(file)
      if (result.category === 'Прочее' && !result.amount && !result.km && !result.expiry)
        throw Error()
      suggest(result)
      tell(
        'Qwen · ' +
          (result.oil ? 'Замена масла' : result.category) +
          '. Сверьте результат с оригиналом.' +
          (result.ambiguous ? ' Есть неоднозначные поля.' : ''),
      )
    } catch {
      tell('Qwen не удалось прочитать документ. Прежние данные сохранены.')
    } finally {
      lock(false)
    }
  }
  async function read(f: File) {
    lock(true)
    tell('Читаю документ на устройстве…')
    try {
      const stored = await attachment(f)
      setFile(stored)
      try {
        suggest(await scan(f))
        tell('')
      } catch {
        tell('Файл прикреплён. Текст прочитать не удалось, заполните поля вручную.')
      }
    } catch (err) {
      tell((err as Error).message)
    } finally {
      lock(false)
    }
  }
  return (
    <Form
      disabled={reading}
      button={done ? 'Завершить дело' : 'Сохранить'}
      submit={async (f) => {
        if (amount && !/^\d+([.,]\d{1,2})?$/.test(amount)) throw Error('Проверьте сумму в рублях')
        const parsed = entry.safeParse({
          id: item?.id ?? crypto.randomUUID(),
          name,
          category,
          file,
          day: str(f, 'day'),
          km: km ? Number(km) : undefined,
          note: str(f, 'note'),
          amount: amount ? Math.round(Number(amount.replace(',', '.')) * 100) : undefined,
        })
        if (!parsed.success) throw Error('Проверьте название, дату, пробег и сумму')
        const e = parsed.data
        if (done && g.km !== undefined && e.km !== undefined && e.km < g.km)
          throw Error('Пробег меньше текущего значения')
        const next = done
          ? complete(g, done, e)
          : { ...g, entries: [e, ...g.entries.filter((r) => r.id !== e.id)] }
        const target = num(f, 'target')
        if (expiry || target != null)
          next.tasks = [
            ...next.tasks,
            {
              id: crypto.randomUUID(),
              record: e.id,
              name:
                (category === 'Страховка'
                  ? 'Продлить · '
                  : category === 'Ремонт'
                    ? 'Проверить · '
                    : 'Повторить · ') + name.slice(0, 85),
              category,
              day: expiry || undefined,
              km: target,
              ahead: 7,
              before: 500,
            },
          ]
        await save(next)
      }}
    >
      {file ? (
        <>
          {available && (
            <button type="button" className="btn white" onClick={secondRead} disabled={reading}>
              Прочитать с Qwen на ПК{file.type === 'application/pdf' ? ' · стр. 1' : ''}
            </button>
          )}
          {file.type.startsWith('image/') && (
            <details>
              <summary>Посмотреть фото</summary>
              <Image
                width="600"
                height="800"
                alt="Фото документа"
                unoptimized
                src={'data:' + file.type + ';base64,' + file.data}
                style={{ width: '100%', height: 'auto' }}
              />
            </details>
          )}
          <button
            type="button"
            className="btn white"
            onClick={() => original({ file, name: name || 'Документ' })}
          >
            <FileText />
            Скачать оригинал
          </button>
          <button
            type="button"
            disabled={reading}
            className="link"
            onClick={() => {
              setFile(undefined)
              tell('')
              suggest(undefined)
            }}
          >
            Убрать вложение
          </button>
        </>
      ) : (
        <label className="upload">
          <Camera />
          Фото или PDF
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp,application/pdf"
            disabled={reading}
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) void read(f)
            }}
          />
        </label>
      )}
      <small role="status">
        {status ||
          (info ? (
            <>
              {detected === 'Прочее'
                ? 'Вид документа не определён. Укажите вручную.'
                : 'Похоже на «' + detected + '». Проверьте поля перед сохранением.'}
              {mismatch && ' Проверьте выбранное дело и категорию.'}
              {!amount &&
                (info.category === 'ТО' || info.category === 'Ремонт') &&
                ' Проверьте сумму. Без неё запись не попадёт в расходы.'}
              {info.ambiguous && ' Найдены разные значения. Спорные поля не заполнены.'}
            </>
          ) : (
            'Файл до 12 МБ. Распознавание на устройстве. Документ можно сохранить и без суммы.'
          ))}
      </small>
      <label>
        Название
        <input
          required
          maxLength={100}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Полис, заказ-наряд или работа"
        />
      </label>
      <CategoryField value={category} change={setCat} />
      <label>
        Дата записи
        <input
          name="day"
          type="date"
          required
          max={today()}
          value={day}
          onChange={(e) => setDay(e.target.value)}
        />
      </label>
      <div className="pair">
        <label>
          Сумма, ₽
          <input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </label>
        <label>
          Пробег, км
          <input
            type="number"
            inputMode="numeric"
            min="0"
            max="9999999"
            value={km}
            onChange={(e) => setKm(e.target.value)}
          />
        </label>
      </div>
      {!done && !item && (
        <>
          <label>
            Напомнить к дате
            <input type="date" value={expiry} onChange={(e) => setExpiry(e.target.value)} />
          </label>
          <NumberField name="target" title="Следующее обслуживание, км" />
          <small>
            Если указать срок или пробег, создадим дело с предупреждением за 7 дней или 500 км.
          </small>
        </>
      )}
      <label>
        Заметка
        <input
          name="note"
          maxLength={500}
          defaultValue={item?.note}
          placeholder="Сервис, гарантия, номер полиса"
        />
      </label>
      {item && (
        <button
          type="button"
          className="danger"
          onClick={async () => {
            if (confirm('Удалить запись и файл? Созданные дела сохранятся.'))
              await save({
                ...g,
                entries: g.entries.filter((e) => e.id !== item.id),
                tasks: g.tasks.map((t) => (t.record === item.id ? { ...t, record: undefined } : t)),
              })
          }}
        >
          <Trash2 />
          Удалить запись
        </button>
      )}
    </Form>
  )
}
