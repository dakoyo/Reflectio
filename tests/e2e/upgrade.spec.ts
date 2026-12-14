import { test, expect } from '@playwright/test'
import { resolve } from 'node:path'
import { importSample } from './helpers'

// Point this optional test at an actual previous release, including its assets.
test.use({ serviceWorkers: 'block' })
test('旧配布物で作成した学習履歴を同じオリジンの新版で開く', async ({
  page,
  context,
  baseURL,
}) => {
  const prior = process.env.REFLECTIO_PRIOR_BUILD
  test.skip(!prior, '旧版の配布ディレクトリを指定して実行')
  const origin = new URL(baseURL!).origin
  await context.route(origin + '/**', async (route) => {
    const path = new URL(route.request().url()).pathname
    const file = resolve(prior!, '.' + (path === '/' ? '/index.html' : path))
    await route.fulfill({ path: file })
  })
  await importSample(page, true)
  await page.getByRole('button', { name: '学習を始める' }).click()
  await page
    .getByRole('button', { name: 'ステージマップ', exact: true })
    .click()
  await page.getByRole('button', { name: '演習', exact: true }).click()
  await page.getByRole('button', { name: '教材全体から選ぶ' }).click()
  await page.getByRole('button', { name: '演習を始める' }).click()
  const input = page.locator('.question input').first()
  if (
    (await input.getAttribute('type')) === 'radio' ||
    (await input.getAttribute('type')) === 'checkbox'
  ) {
    await input.check()
  } else {
    await input.fill('8')
  }
  await page.getByRole('button', { name: '回答を確定' }).click()
  await expect(page.locator('.feedback')).toBeVisible()
  const feedback = await page.locator('.feedback .prose').innerText()
  const sessionUrl = page.url()
  await context.unrouteAll({ behavior: 'wait' })
  await page.goto('about:blank')
  await page.goto('/')
  await expect(
    page.getByRole('heading', { name: '演習', exact: true }),
  ).toBeVisible()
  await page.getByRole('button', { name: '本棚', exact: true }).click()
  await expect(
    page.getByRole('button', { name: '情報科学の基礎', exact: true }),
  ).toBeVisible()
  await page.goto(sessionUrl)
  await expect(page.locator('.feedback .prose')).toHaveText(
    feedback.replace(/\s+/g, ' ').trim(),
  )
  await expect(page.getByRole('button', { name: '次の問題' })).toBeVisible()
})
