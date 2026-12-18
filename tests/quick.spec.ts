import { test, expect } from '@playwright/test'
for (const [action, file, category, amount] of [
  ['Замена масла', 'oil.png', 'ТО', '8500'],
  ['Плановое ТО', 'to.png', 'ТО', '9400'],
  ['Продлить ОСАГО', 'policy.png', 'Страховка', '12500'],
  ['Ремонт по заказ-наряду', 'work.pdf', 'Ремонт', '14681.5'],
]) {
  test('Quick scan ' + action, async ({ page: p }) => {
    await p.setViewportSize({ width: 320, height: 740 })
    await p.goto('/')
    await p.getByRole('button', { name: action, exact: true }).click()
    const dialog = p.locator('dialog')
    if (category === 'Ремонт') {
      await dialog.getByText('Запланировать').click()
      await expect(dialog.locator('select:visible')).toHaveValue('Ремонт')
    }
    await dialog.getByText('Сканировать', { exact: true }).click()
    await dialog.locator('input[type=file]').setInputFiles('tests/fixtures/' + file)
    await expect(dialog.locator('[role=status]')).toContainText('Похоже', { timeout: 30000 })
    await expect(dialog.locator('select:visible')).toHaveValue(category)
    await expect(dialog.getByLabel('Сумма, ₽')).toHaveValue(amount)
    if (category === 'Ремонт') await dialog.getByLabel('Следующее обслуживание, км').fill('82000')
    expect(await dialog.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0)
    await dialog.getByRole('button', { name: 'Сохранить', exact: true }).click()
    if (category === 'Ремонт')
      await expect(p.locator('.taskItem')).toContainText('Проверить · Ремонт')
    await expect(p.locator('.template')).toHaveCount(4)
    await p.getByText(/Записи с файлами/).click()
    await expect(p.getByLabel('Только с файлами')).toBeChecked()
    await expect(p.locator('.rowCare')).toContainText(category)
    await p.getByLabel('Только с файлами').uncheck()
    await expect(p).toHaveURL(/#log$/)
  })
}
test('Time range validates and persists across restart', async ({ page: p }) => {
  await p.goto('/')
  await p.getByText('Подключить', { exact: true }).click()
  const start = p.locator('[name=start]'),
    end = p.locator('[name=end]')
  await start.fill('22:15')
  await end.fill('22:15')
  await p.getByText('Сохранить время').click()
  await expect(p.locator('dialog')).toContainText('разное время')
  await end.fill('07:05')
  await p.getByText('Сохранить время').click()
  await expect(p.locator('dialog')).toHaveCount(0)
  await p.reload()
  await p.getByText('Подключить', { exact: true }).click()
  await expect(start).toHaveValue('22:15')
  await expect(end).toHaveValue('07:05')
})
