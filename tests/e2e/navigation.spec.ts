import { test, expect } from '@playwright/test'

test('ホーム・本棚・マイページと集中画面を行き来する', async ({
  page,
}, info) => {
  await page.goto('/')
  const nav = page.getByRole('navigation', { name: 'メインナビゲーション' })
  await expect(nav.getByRole('button')).toHaveText([
    'ホーム',
    '本棚',
    'マイページ',
  ])
  await expect(nav.getByRole('button', { name: 'ホーム' })).toHaveAttribute(
    'aria-current',
    'page',
  )
  await expect(page.getByRole('button', { name: '教材を追加' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: '本棚を開く' })).toBeVisible()
  await expect(page.getByText('基数変換')).toHaveCount(0)
  await expect(page.getByRole('button', { name: '学習を始める' })).toHaveCount(0)
  await page.screenshot({ path: info.outputPath('home.png') })

  await nav.getByRole('button', { name: '本棚' }).click()
  await expect(
    page.getByRole('heading', { name: '本棚', exact: true }),
  ).toBeVisible()
  await expect(
    page.getByRole('button', { name: '基本情報技術者', exact: true }),
  ).toHaveCount(0)
  await page.screenshot({ path: info.outputPath('books.png') })
  await page
    .getByRole('button', { name: '情報科学の基礎のサンプルを試す' })
    .click()
  await page.getByRole('button', { name: '追加して開く' }).click()
  await expect(nav).toHaveCount(0)
  await expect(
    page.getByRole('navigation', { name: '教材内のメニュー' }),
  ).toBeVisible()
  await page.getByRole('button', { name: /2進数と情報の単位/ }).click()
  await expect(page.getByRole('navigation')).toHaveCount(0)
  await expect(
    page.getByRole('heading', { name: '2進数と情報の単位', exact: true }),
  ).toBeVisible()

  await page.getByRole('button', { name: 'ホーム', exact: true }).click()
  await expect(page.getByRole('button', { name: '学習を再開' })).toBeVisible()
  await nav.getByRole('button', { name: 'マイページ' }).click()
  await expect(page.getByRole('heading', { name: '学習記録' })).toBeVisible()
  await expect(
    page.getByRole('button', { name: 'バックアップ', exact: true }),
  ).toBeVisible()
  await page.screenshot({ path: info.outputPath('profile.png') })
  await page.goBack()
  await expect(nav.getByRole('button', { name: 'ホーム' })).toHaveAttribute(
    'aria-current',
    'page',
  )

  for (const width of [320, 768, 1280]) {
    await page.setViewportSize({ width, height: 850 })
    for (const label of ['ホーム', '本棚', 'マイページ']) {
      await nav.getByRole('button', { name: label, exact: true }).click()
      await expect(
        page.getByRole('heading', { name: label, exact: true }),
      ).toBeVisible()
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(width)
    }
  }
})
