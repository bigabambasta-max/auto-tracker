import { lockLabel } from './labels'
import { hours } from './window'
import { Temporal as T } from '@js-temporal/polyfill'
import { get, set, del } from 'idb-keyval'
import type { Garage } from './care'
import { alarms } from './alerts'
const deviceKey = 'care-push-1'
export const enabled = () => get<string>(deviceKey)
function ready() {
  return Promise.race([
    navigator.serviceWorker.ready,
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(Error('Уведомления пока недоступны. Обновите страницу.')), 10000),
    ),
  ])
}
async function post(data: unknown) {
  const r = await fetch('/api/alerts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
    signal: AbortSignal.timeout(20000),
  })
  if (!r.ok)
    throw Error(
      r.status === 429
        ? 'Проверить отправку можно раз в минуту.'
        : 'Не удалось сохранить уведомления на сервере.',
    )
  if (r.status === 200) return (await r.json()).status as string
}
export async function connect(g: Garage, test = false) {
  if (!('serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window))
    throw Error('Для iPhone добавьте сайт на экран «Домой» и откройте с иконки. Нужен HTTPS.')
  if (test && (await Notification.requestPermission()) !== 'granted')
    throw Error('Разрешите уведомления в настройках устройства.')
  const token = (await enabled()) ?? crypto.randomUUID()
  const worker = await ready()
  let device = await worker.pushManager.getSubscription()
  if (!device) {
    if (!test) throw Error('Подключите уведомления заново')
    const { key } = await (await fetch('/api/alerts')).json()
    device = await worker.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: key,
    })
  }
  // Only short, generic labels for the lock screen. Never copy document data.
  await set('care-alerts-v1', Object.fromEntries(g.tasks.map((t) => [t.id, lockLabel(t)])))
  const status = await post({
    token,
    device,
    alarms: alarms(g),
    test,
    delivery: { hours: hours(g), zone: T.Now.timeZoneId() },
  })
  if (status === 'expired' || status === 'failed') {
    await device.unsubscribe()
    await del(deviceKey)
    throw Error('Сервис отклонил уведомление. Подключите устройство заново.')
  }
  await set(deviceKey, token)
  return status
}
export async function disconnect() {
  const token = await enabled()
  if (token) await post({ token, alarms: [] })
  const worker = await ready()
  await (await worker.pushManager.getSubscription())?.unsubscribe()
  await del(deviceKey)
  await del('care-alerts-v1')
}
