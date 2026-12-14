import { expect, type Page } from '@playwright/test'
export async function importSample(page: Page, legacy = false) {
  await page.goto('/')
  if (!legacy)
    await page.getByRole('button', { name: '本棚', exact: true }).click()
  await page.getByLabel('教材ZIPを選択').setInputFiles('public/information.zip')
  await page.getByRole('button', { name: '追加して開く' }).click()
  await expect(
    page.getByRole('heading', { name: 'ステージマップ' }),
  ).toBeVisible()
}

export async function openCheckpoint(page: Page) {
  const action = page.getByRole('button', { name: '章末問題に挑戦' })
  await action.scrollIntoViewIfNeeded()
  await expect(action).toBeInViewport()
  await action.click()
  await expect(page.getByRole('button', { name: '保存して戻る' })).toBeVisible()
}
