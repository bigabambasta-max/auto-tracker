import { test, expect } from '@playwright/test'
for (const [file, cat, name, sum] of [
  ['policy.png', 'Страховка', 'Страховой полис', '12500'],
  ['work.pdf', 'Ремонт', 'Ремонт', '14681.5'],
]) {
  test('Local recognition and archive ' + file, async ({ page: p }) => {
    const requests: string[] = []
    p.on('request', (r) => {
      if (
        r.method() === 'POST' ||
        (!r.url().startsWith('http://localhost:3000/') &&
          !r.url().startsWith('blob:') &&
          !r.url().startsWith('data:'))
      )
        requests.push(r.url())
    })
    await p.setViewportSize({ width: 375, height: 812 })
    await p.goto('/')
    await p.getByText('Добавить документ').click()
    await p.locator('input[type=file]').setInputFiles('tests/fixtures/' + file)
    await expect(p.locator('dialog [role=status]')).toContainText('Похоже', { timeout: 30000 })
    await expect(p.getByLabel('Категория')).toHaveValue(cat)
    await expect(p.getByLabel('Сумма, ₽')).toHaveValue(sum)
    if (file.endsWith('png'))
      await expect(p.locator('input[type=date]').last()).toHaveValue('2031-05-20')
    else await expect(p.getByLabel('Пробег, км')).toHaveValue('78500')
    await p.getByText('Сохранить', { exact: true }).click()
    if (file.endsWith('png')) await expect(p.locator('.taskItem')).toContainText('20.05.2031')
    await p.getByText('История', { exact: true }).first().click()
    await p.reload()
    await expect(p.locator('.rowCare')).toContainText(name)
    await p.locator('.rowCare').click()
    const download = p.waitForEvent('download')
    await p.getByText('Скачать оригинал').click()
    expect((await download).suggestedFilename()).toContain(name)
    expect(requests).toEqual([])
  })
}
test('A document can set a mileage target and export a calendar reminder', async ({ page: p }) => {
  await p.setViewportSize({ width: 320, height: 740 })
  await p.goto('/')
  await p.getByText('Добавить документ').click()
  await p.locator('input[type=file]').setInputFiles('tests/fixtures/policy.png')
  await expect(p.locator('dialog [role=status]')).toContainText('Похоже', { timeout: 30000 })
  await p.getByText('Посмотреть фото').click()
  await expect(p.getByAltText('Фото документа')).toBeVisible()
  await p.getByLabel('Следующее обслуживание, км').fill('72000')
  expect(await p.locator('dialog').evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0)
  await p.getByText('Сохранить', { exact: true }).click()
  await expect(p.locator('.taskItem')).toContainText('72 000 км')
  await p.locator('.taskItem button').first().click()
  await expect(p.getByText(/Скачать ·/)).toBeVisible()
  const download = p.waitForEvent('download')
  await p.getByText('Добавить в календарь').click()
  expect((await download).suggestedFilename()).toBe('AutoMate.ics')
})
test('Replacing a document clears old suggestions and preserves manual edits', async ({
  page: p,
}) => {
  await p.goto('/')
  await p.getByText('Добавить документ').click()
  const file = p.locator('input[type=file]')
  await file.setInputFiles('tests/fixtures/work.pdf')
  await expect(p.getByLabel('Сумма, ₽')).toHaveValue('14681.5', { timeout: 30000 })
  await p.getByLabel('Название').fill('Моя запись')
  await p.getByText('Убрать вложение').click()
  await expect(p.getByLabel('Сумма, ₽')).toHaveValue('')
  await file.setInputFiles('tests/fixtures/policy.png')
  await expect(p.getByLabel('Сумма, ₽')).toHaveValue('12500', { timeout: 30000 })
  await expect(p.getByLabel('Пробег, км')).toHaveValue('')
  await expect(p.getByLabel('Название')).toHaveValue('Моя запись')
})

test('Scanned order counts once in expenses after saving and reloading', async ({ page: p }) => {
  await p.setViewportSize({ width: 390, height: 844 })
  await p.goto('/')
  const image = await p.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 980
    canvas.height = 360
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = 'white'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.fillStyle = 'black'
    ctx.font = 'bold 32px sans-serif'
    ctx.fillText('Заказ-наряд на ремонт', 40, 50)
    ctx.fillText('Дата оформления: 14.11.2025', 40, 110)
    ctx.fillText('Итого работы: 7 500,00', 40, 170)
    ctx.fillText('Итого материалы: 8 020,00', 40, 230)
    ctx.fillText('Итого по заказу-наряду: 15 520,00', 40, 290)
    return canvas.toDataURL('image/jpeg').split(',')[1]
  })
  await p.getByText('Добавить документ').click()
  await p.locator('input[type=file]').setInputFiles({
    name: 'order.jpg',
    mimeType: 'image/jpeg',
    buffer: Buffer.from(image, 'base64'),
  })
  await expect(p.getByLabel('Сумма, ₽')).toHaveValue('15520', { timeout: 30000 })
  await p.getByRole('button', { name: 'Сохранить', exact: true }).click()
  await expect(p.locator('dialog')).toHaveCount(0)
  await p.reload()
  await p.getByText('Расходы', { exact: true }).first().click()
  await expect(p.locator('.featured strong')).toHaveText('15 520 ₽')
  await expect(p.locator('.cost')).toHaveCount(2)
  await expect(p.locator('.cost').first()).toContainText('ноябрь 2025')
  await expect(p.locator('.cost').last()).toContainText('Ремонт')
  await expect(p.locator('.cost b')).toHaveText(['15 520 ₽', '15 520 ₽'])
})
