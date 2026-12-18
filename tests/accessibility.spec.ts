import { test, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
test('keyboard and accessibility', async ({ page }) => {
  await page.goto('/')
  const add = page.getByRole('button', { name: 'Новое дело', exact: true })
  await add.focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  for (const route of ['home', 'docs', 'log', 'forecast', 'stats']) {
    await page.goto('/#' + route)
    await page.waitForTimeout(300)
    const { violations } = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze()
    expect
      .soft(
        violations.map((v) => [v.id, v.nodes.slice(0, 3).map((n) => n.target)]),
        route,
      )
      .toEqual([])
  }
})
test('Responsive layouts', async ({ page }) => {
  await page.goto('/')
  for (const width of [320, 375, 390, 430, 768, 1024, 1440, 1920]) {
    await page.setViewportSize({ width, height: width < 768 ? 844 : 980 })
    await page.locator('nav a').first().click()
    await expect(page.locator('h1')).toHaveText('Уход за авто')
    await page.evaluate(async () => {
      await document.fonts.ready
    })
    await page.waitForTimeout(200)
    await page.screenshot({ path: 'test-results/screenshots/' + width + '.png' })
    for (const route of ['home', 'log', 'forecast', 'stats']) {
      await page.locator('nav a[href="#' + route + '"]').click()
      await expect(page.locator('nav a[aria-current]')).toHaveAttribute('href', '#' + route)
      expect
        .soft(
          await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
          route + ' ' + width,
        )
        .toBe(0)
    }
  }
})
test('system theme follows OS live and manual settings persist', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' })
  await page.goto('/')
  const theme = page.getByLabel('Тема оформления')
  await expect(theme).toHaveValue('system')
  const color = () => page.locator('body').evaluate((el) => getComputedStyle(el).backgroundColor)
  const light = await color()
  await page.emulateMedia({ colorScheme: 'dark' })
  await expect.poll(color).not.toBe(light)
  const dark = await color()
  await theme.selectOption('light')
  await page.reload()
  await expect(theme).toHaveValue('light')
  expect(await color()).toBe(light)
  await theme.selectOption('dark')
  await page.emulateMedia({ colorScheme: 'light' })
  await expect.poll(color).toBe(dark)
  await theme.selectOption('system')
  await expect.poll(color).toBe(light)
})
test('Mileage scale is based on actual odometer values', async ({ page }) => {
  await page.goto('/')
  const marker = page.locator('.ticks span')
  await expect(page.locator('.ticks')).toBeVisible()
  await expect(marker).toHaveCount(0)
  await page.getByText('Указать пробег').click()
  await page.getByLabel('Текущий пробег, км').fill('78500')
  await page.getByText('Сохранить', { exact: true }).click()
  await expect(marker).toHaveAttribute('style', /62.5%/)
  expect(
    await page
      .locator('.odometer small')
      .evaluateAll((nodes) =>
        nodes.every((el) => el.clientHeight < 25 && el.scrollWidth <= el.clientWidth),
      ),
  ).toBe(true)
  await expect(page.locator('.odometer small')).toHaveText(['76 000', '78 000', '80 000'])
})
