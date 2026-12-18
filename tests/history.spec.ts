import { test, expect } from '@playwright/test'

test('History combines search, category, file format and missing data without changing records', async ({
  page: p,
}) => {
  await p.setViewportSize({ width: 390, height: 844 })
  await p.goto('/#log')
  const rows = p.locator('.rowCare')
  for (const file of ['work.pdf', 'policy.png', '']) {
    await p.getByText('Добавить', { exact: true }).click()
    const dialog = p.locator('dialog')
    if (file) {
      await dialog.locator('input[type=file]').setInputFiles('tests/fixtures/' + file)
      await expect(dialog.getByRole('status')).toContainText('Похоже', { timeout: 30000 })
    } else {
      await dialog.getByLabel('Название').fill('Ремонт двери')
      await dialog.getByLabel('Категория').selectOption('Ремонт')
    }
    await dialog.getByRole('button', { name: 'Сохранить', exact: true }).click()
    await expect(dialog).toHaveCount(0)
  }
  await expect(rows).toHaveCount(3)
  const category = p.getByLabel('Категория записи')
  const feature = p.getByLabel('Признак записи')
  const search = p.getByLabel('Поиск', { exact: true })
  const docs = p.getByLabel('Только с файлами')
  await category.selectOption({ label: 'Ремонт' })
  await expect(rows).toHaveCount(2)
  await feature.selectOption('missing')
  await expect(rows).toHaveText([/Ремонт двери/])
  await feature.selectOption('km')
  await expect(rows).toHaveText([/PDF/])
  await feature.selectOption('cost')
  await search.fill('ремонт')
  await docs.check()
  await expect(p).toHaveURL(/#docs$/)
  await expect(search).toHaveValue('ремонт')
  await expect(category).toHaveValue('Ремонт')
  await expect(rows).toHaveCount(1)
  await p.getByLabel('Формат файла').selectOption('image/')
  await expect(rows).toHaveCount(0)
  await expect(p.getByText('Ничего не найдено')).toBeVisible()
  await p.getByText('Сбросить', { exact: true }).click()
  await expect(p).toHaveURL(/#log$/)
  await expect(rows).toHaveCount(3)
  await docs.check()
  await expect(rows).toHaveCount(2)
  await p.getByLabel('Формат файла').selectOption('image/')
  await expect(rows).toHaveText([/Фото/])
  await p.getByLabel('Формат файла').selectOption('application/pdf')
  await expect(rows).toHaveText([/PDF/])
  for (const width of [320, 375, 390, 768, 1280, 1920]) {
    await p.setViewportSize({ width, height: 844 })
    await expect
      .poll(() => p.evaluate(() => document.documentElement.scrollWidth))
      .toBeLessThanOrEqual(width)
  }
  await p.reload()
  await expect(docs).toBeChecked()
  await expect(rows).toHaveCount(2)
  await docs.uncheck()
  await expect(rows).toHaveCount(3)
})
