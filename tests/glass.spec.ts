import { test, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
test('Mobile dock follows touch, snaps to tab and respects reduced motion', async ({ page }) => {
  await page.goto('/')
  const nav = page.locator('nav')
  const lens = nav.locator('.lens')
  const active = nav.locator('[aria-current]')
  await expect(active).toHaveText('Дела')
  await expect(lens).toBeVisible()
  const a = (await nav.locator('a').first().boundingBox())!
  const center = a.y + a.height / 2
  const cdp = await page.context().newCDPSession(page)
  const touch = async (type: 'touchStart' | 'touchMove' | 'touchEnd', index: number) =>
    cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: type === 'touchEnd' ? [] : [{ x: a.x + a.width * (index + 0.5), y: center }],
    })
  await touch('touchStart', 0)
  await touch('touchMove', 1)
  await expect(nav).toHaveAttribute('data-drag', 'true')
  await touch('touchMove', 2)
  await touch('touchEnd', 2)
  await expect(active).toHaveText('Прогноз')
  await expect
    .poll(async () => Math.abs((await lens.boundingBox())!.x - (a.x + 2 * a.width)))
    .toBeLessThan(1)
  await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'dark' })
  await nav.locator('a').last().tap()
  await expect(active).toHaveText('Расходы')
  await expect(lens).toHaveCSS('transition-duration', '0s')
  await expect(page.locator('main')).toHaveCSS('animation-name', 'none')
  await nav.locator('a').first().tap()
  await expect(active).toHaveText('Дела')
  await page.getByRole('button', { name: 'Уведомления', exact: true }).tap()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.getByRole('button', { name: 'Закрыть' }).tap()
  await page.getByRole('button', { name: 'Новое дело', exact: true }).tap()
  await expect(page.getByRole('dialog')).toContainText('Новое дело')
  await page.getByRole('button', { name: 'Закрыть' }).tap()
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze()
  expect(violations.map((v) => [v.id, v.nodes.map((n) => n.target)])).toEqual([])
})
test('iOS and Android install metadata', async ({ page, request }) => {
  await page.goto('/')
  await expect(page).toHaveTitle('AutoMate')
  await expect(page.locator('meta[name=apple-mobile-web-app-title]')).toHaveAttribute(
    'content',
    'AutoMate',
  )
  const icon = await page.locator('link[rel=apple-touch-icon]').getAttribute('href')
  expect(icon).toBeTruthy()
  const manifest = await (await request.get('/manifest.webmanifest')).json()
  expect(manifest.short_name).toBe('AutoMate')
  for (const [src, size] of [
    [icon!, 180],
    ...manifest.icons.map((i: { src: string; sizes: string }) => [i.src, parseInt(i.sizes)]),
  ]) {
    const r = await request.get(src)
    expect(r.ok()).toBe(true)
    const png = await r.body()
    expect(png.readUInt32BE(16)).toBe(size)
    expect(png.readUInt32BE(20)).toBe(size)
  }
})
