import { test, expect } from '@playwright/test'
test('Encrypted archive roundtrip after clearing a record', async ({ page: p }) => {
  await p.goto('/')
  await p.locator('nav').getByText('История').click()
  await p.getByText('Добавить', { exact: true }).click()
  await p.getByLabel('Название').fill('Полировка')
  await p.getByText('Сохранить', { exact: true }).click()
  await expect(p.locator('.rowCare')).toContainText('Полировка')
  async function dialog() {
    await p.getByText('Резервная копия', { exact: true }).click()
    await p.getByLabel('Пароль копии').fill('care-test-copy')
  }
  await dialog()
  const dl = p.waitForEvent('download')
  await p.getByText('Продолжить').click()
  const file = await dl
  await p.locator('.rowCare').click()
  p.once('dialog', (d) => d.accept())
  await p.getByText('Удалить запись').click()
  await expect(p.locator('.rowCare')).toHaveCount(0)
  await dialog()
  await p.locator('dialog input[type=file]').setInputFiles(await file.path())
  p.once('dialog', (d) => d.accept())
  await p.getByText('Продолжить').click()
  await expect(p.locator('.rowCare')).toContainText('Полировка')
})
