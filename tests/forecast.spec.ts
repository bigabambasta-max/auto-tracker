import { test, expect } from '@playwright/test'
test('Forecast, recall, optional cloud and odometer reminder', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 760 })
  await page.goto('/#forecast')
  const fits = async () =>
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0)
  await page.getByLabel('Марка').fill('HAVAL')
  await page.getByLabel('Регламент').selectOption({ index: 1 })
  await page.getByLabel('Год выпуска').fill('2023')
  await page.getByLabel('Текущий пробег, км').fill('59000')
  await page.getByLabel('Км в месяц').fill('1200')
  await page.getByLabel('Ближайшее ТО по книжке').selectOption('60000')
  await fits()
  await page.getByText('Показать прогноз').click()
  await expect(page.getByText('Проверить отзыв HAVAL')).toBeVisible()
  await expect(page.locator('article')).toContainText('Осталось 1 000 км')
  await expect(page.locator('article')).toContainText('свечи зажигания')
  await fits()
  await page.locator('article button').click()
  await expect(page.locator('article button')).toBeDisabled()
  await page.reload()
  await expect(page.locator('article button')).toBeDisabled()
  await page.route('**/api/analyze', async (route) => {
    const post = route.request().postDataJSON()
    expect(Object.keys(post).sort()).toEqual(['components', 'day', 'km', 'profile', 'symptom'])
    expect(route.request().headers().authorization).toBeUndefined()
    await route.fulfill({ json: { text: '[2,1,3]' } })
  })
  await page.getByLabel('Что вы заметили?').selectOption({ index: 1 })
  await expect(page.locator('input[type=password]')).toHaveCount(0)
  await page.getByText('Выбрать три проверки с ИИ').click()
  await expect(page.locator('.analysis')).toContainText('Стабилизатор')

  await page.locator('nav a[href="#home"]').click()
  await expect(page.locator('.taskItem')).toContainText('60 000 км')
})
test('Unsupported version has no invented repair schedule', async ({ page }) => {
  await page.goto('/#forecast')
  await page.getByLabel('Марка').fill('Toyota')
  await page.getByLabel('Модель', { exact: true }).fill('Camry')
  await page.getByLabel('Год выпуска').fill('2018')
  await page.getByLabel('Модельный год').fill('2018')
  await page.getByText('Показать прогноз').click()
  await expect(page.getByText(/Регламент для этой версии/)).toBeVisible()
  await expect(page.locator('article')).toHaveCount(0)
})
test('Camry version, automatic threshold, predictive push payload and next service', async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 320, height: 740 })
  await context.grantPermissions(['notifications'])
  await page.addInitScript(() =>
    Object.defineProperty(PushManager.prototype, 'getSubscription', {
      value: async () => ({ endpoint: 'https://web.push.apple.com/example' }),
    }),
  )
  await page.route('**/api/alerts', (route) => route.fulfill({ json: { status: 'accepted' } }))
  await page.goto('/#forecast')
  await page.getByLabel('Марка').fill('Toyota')
  await page.getByLabel('Модель', { exact: true }).fill('Camry')
  await page.getByLabel('Год выпуска').fill('2018')
  await page.getByLabel('Модельный год').fill('2018')
  await page.getByLabel('Текущий пробег, км').fill('58000')
  await page.getByLabel('Км в месяц').fill('1500')
  await page.getByText('Показать прогноз').click()
  await expect(page.getByText(/Ближайшая отметка/)).toContainText('60 000 км')
  await page.getByLabel('Регламент для этой версии').selectOption({ index: 2 })
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0)
  await page.getByText('Включить автоплан').click()
  await expect(page.locator('article')).toContainText('Осталось 2 000 км')
  await page.reload()
  await expect(page.getByText(/Автоплан включён/)).toBeVisible()
  await page.locator('nav a[href="#home"]').click()
  await expect(page.locator('.taskItem')).toContainText('предупреждение с')
  await page.locator('.alertsButton').click()
  const post = page.waitForRequest('**/api/alerts')
  await page.getByText('Включить и проверить').click()
  const data = (await post).postDataJSON()
  expect(data.alarms).toHaveLength(1)
  expect(data.alarms[0].kind).toBe('soon')
  expect(Math.round((data.alarms[0].when - Date.now()) / 86400000)).toBeGreaterThanOrEqual(30)
  expect(data.alarms[0].when - Date.now()).toBeLessThan(32 * 86400000)
  expect(JSON.stringify(data)).not.toContain('Camry')
  await page.getByText('Отключить уведомления').waitFor()
  await page.getByLabel('Предупреждать по темпу езды').uncheck()
  const cancel = page.waitForRequest('**/api/alerts')
  await page.getByText('Сохранить время').click()
  expect((await cancel).postDataJSON().alarms).toEqual([])
  await page.locator('.finish').click()
  await page.getByText('Завершить дело').click()
  await expect(page.locator('.taskItem')).toContainText('70 000 км')
})
test('TANK plan uses the earlier date, preserves the table on date edit and can be stopped', async ({
  page,
}) => {
  await page.goto('/#forecast')
  for (const [label, value] of [
    ['Марка', 'TANK'],
    ['Модель', '300'],
    ['Год выпуска', '2024'],
    ['Модельный год', '2024'],
    ['Текущий пробег, км', '12000'],
    ['Км в месяц', '1000'],
  ]) {
    await page.getByLabel(label, { exact: true }).fill(value)
  }
  await page.getByText('Показать прогноз').click()
  await page.getByLabel(/Крайняя дата этого ТО/).fill('2025-01-01')
  await page.getByText('Включить автоплан').click()
  await expect(page.locator('article')).toContainText('25 000 км или 01.01.2025')
  await page.getByText('Изменить данные и сроки', { exact: true }).click()
  await page.getByLabel('Крайняя дата ТО по книжке').fill('2025-01-03')
  await page.getByText('Показать прогноз').click()
  await expect(page.locator('article button')).toBeDisabled()
  await expect(page.locator('article')).toContainText('03.01.2025')
  await page.getByText('Отключить автоплан', { exact: true }).click()
  await expect(page.getByText('Включить автоплан')).toBeVisible()
  await page.locator('nav a[href="#home"]').click()
  await expect(page.locator('.taskItem')).toHaveCount(0)
})
test('Free text is opt-in, shows reasons, resets on edit and requests clarification', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 740 })
  let calls = 0
  const checks = ['Термостат', 'Радиатор отопителя', 'Уровень антифриза'].map((title) => ({
    title,
    why: 'Температура зависит от циркуляции антифриза.',
  }))
  const text = 'Печка плохо греет на холостом ходу'
  await page.route('**/api/analyze', async (route) => {
    expect(route.request().postDataJSON().description).toBe(text)
    await route.fulfill({ json: { text: JSON.stringify(calls++ ? [] : checks) } })
  })
  await page.goto('/#forecast')
  await page.getByLabel('Марка').fill('HAVAL')
  await page.getByLabel('Регламент').selectOption({ index: 1 })
  await page.getByLabel('Год выпуска').fill('2023')
  await page.getByText('Показать прогноз').click()
  const select = page.getByLabel('Что вы заметили?')
  await select.selectOption('Свой вариант')
  const button = page.getByText('Выбрать три проверки с ИИ')
  await expect(button).toBeDisabled()
  const field = page.getByLabel(/Опишите симптом/)
  await field.fill(text)
  expect(calls).toBe(0)
  await button.click()
  await expect(page.locator('.analysis li p')).toHaveCount(3)
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0)
  await field.fill('Другой симптом')
  await expect(page.locator('.analysis li')).toHaveCount(0)
  await field.fill(text)
  await button.click()
  await expect(page.locator('.analysis')).toContainText('Уточните')
  await select.selectOption('Гул при движении')
  await expect(field).toHaveCount(0)
  await expect(page.locator('.analysis')).toBeEmpty()
})
test('Blank profile and other brands never show the HAVAL selector', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/#forecast')
  const brand = page.getByLabel('Марка', { exact: true })
  const book = page.getByLabel('Регламент HAVAL')
  await expect(brand).toBeVisible()
  await expect(book).toHaveCount(0)
  await brand.fill('haval')
  await expect(book).toBeVisible()
  await brand.fill('Toyota')
  await expect(book).toHaveCount(0)
  await brand.clear()
  await expect(book).toHaveCount(0)
})
