import { test, expect, type Page } from '@playwright/test'
test('Offline app and private local history after restart', async ({ page, context }) => {
  await page.goto('/')
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
  })
  await page.getByText('История', { exact: true }).click()
  await page.getByText('Добавить', { exact: true }).click()
  await page.getByLabel('Название').fill('Личная запись')
  await page.getByText('Сохранить', { exact: true }).click()
  await expect(page.locator('.rowCare')).toContainText('Личная запись')
  await context.setOffline(true)
  await page.reload()
  await expect(page.locator('.rowCare')).toContainText('Личная запись')
  expect(
    await page.evaluate(async () =>
      (
        await Promise.all(
          (await caches.keys()).map(async (k) =>
            (await (await caches.open(k)).keys()).map((r) => new URL(r.url).pathname),
          ),
        )
      )
        .flat()
        .filter((p) => p.startsWith('/api/')),
    ),
  ).toEqual([])
  await context.setOffline(false)
})
// Chromium dispatches an actual service worker event, without contacting Apple or Google.
async function deliver(page: Page, tag: string, body: string) {
  const client = await page.context().newCDPSession(page)
  let registrationId = ''
  client.on('ServiceWorker.workerRegistrationUpdated', ({ registrations }) => {
    for (const reg of registrations)
      if (!reg.isDeleted && reg.scopeURL === locationUrl) registrationId = reg.registrationId
  })
  const locationUrl = new URL('/', page.url()).href
  await client.send('ServiceWorker.enable')
  await expect.poll(() => registrationId).not.toBe('')
  await expect
    .poll(() => page.evaluate(async () => (await navigator.serviceWorker.ready).active?.state))
    .toBe('activated')
  // Wait for Chromium to finish persisting the notification before querying it.
  const worker = page.context().serviceWorkers()[0]
  await worker.evaluate(() => {
    const scope = self as unknown as {
      registration: ServiceWorkerRegistration
      shown: Promise<void>
    }
    const show = scope.registration.showNotification.bind(scope.registration)
    scope.shown = new Promise((resolve, reject) => {
      scope.registration.showNotification = (title, options) => {
        const result = show(title, options)
        result.then(resolve, reject)
        return result
      }
    })
  })
  await client.send('ServiceWorker.deliverPushMessage', {
    origin: new URL(locationUrl).origin,
    registrationId,
    data: JSON.stringify({ tag, body }),
  })
  await worker.evaluate(() => (self as unknown as { shown: Promise<void> }).shown)
  await client.detach()
}
test('PWA shows a notification for a received push event', async ({ page, context }) => {
  await context.grantPermissions(['notifications'])
  await page.goto('/')
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
  })
  await deliver(page, 'check', 'Пора на ТО')
  await deliver(page, 'test', 'Уведомления AutoMate подключены.')
  await expect
    .poll(() =>
      page.evaluate(async () =>
        (await (await navigator.serviceWorker.ready).getNotifications()).map((n) => n.body),
      ),
    )
    .toEqual(expect.arrayContaining(['🔔 Пора на ТО', '✅ Уведомления AutoMate подключены.']))
})
test('Alert configuration and invalid subscription', async ({ request }) => {
  const r = await request.get('/api/alerts')
  expect((await r.json()).key.length).toBe(87)
  expect((await request.post('/api/alerts', { data: { token: 'invalid' } })).status()).toBe(400)
})
test('Repair push resolves a local label without sending task text (simulated push provider)', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['notifications'])
  await page.addInitScript(() => {
    Object.defineProperty(PushManager.prototype, 'getSubscription', {
      value: async () => ({ endpoint: 'https://web.push.apple.com/example' }),
    })
  })
  await page.route('**/api/alerts', (route) => route.fulfill({ json: { status: 'accepted' } }))
  await page.goto('/')
  await page.getByText('Новое дело').click()
  await page.getByLabel('Что сделать').fill('Личное название')
  await page.getByLabel('Категория').selectOption('Ремонт')
  await page.getByLabel('Срок', { exact: true }).fill('2025-01-01')
  await page.getByText('Сохранить', { exact: true }).click()
  await page.getByText('Подключить', { exact: true }).click()
  const posted = page.waitForRequest('**/api/alerts')
  await page.getByText('Включить и проверить').click()
  const request = await posted
  expect(request.postData()).not.toContain('Личное')
  const data = request.postDataJSON()
  expect(data.delivery.hours).toEqual({ start: 540, end: 1260 })
  await deliver(page, data.alarms[0].id, 'Общее сообщение')
  await expect
    .poll(() =>
      page.evaluate(async () =>
        (await (await navigator.serviceWorker.ready).getNotifications()).map((n) => n.body),
      ),
    )
    .toContain('🔧 Проверьте, нужен ли ремонт автомобиля.')
})
