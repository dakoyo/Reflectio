import { test, expect } from '@playwright/test'
import { strToU8, zipSync } from 'fflate'
import { importSample, openCheckpoint } from './helpers'
test('不正ZIPを拒否し、サンプル経路でGenUIを隔離する', async ({ page }) => {
  const remote: string[] = []
  page.on('request', (r) => {
    if (/^https?:/.test(r.url()) && !r.url().startsWith('http://127.0.0.1:'))
      remote.push(r.url())
  })
  await page.goto('/')
  await page.getByRole('button', { name: '本棚', exact: true }).click()
  await page.getByLabel('教材ZIPを選択').setInputFiles({
    name: 'invalid.zip',
    mimeType: 'application/zip',
    buffer: Buffer.from(
      zipSync({
        'manifest.json': strToU8('{}'),
        'unsupported.js': strToU8(''),
      }),
    ),
  })
  await expect(page.getByRole('alert')).toContainText('manifest.json / schemaVersion')
  await page.getByRole('button', { name: '閉じる' }).click()
  await page
    .getByRole('button', { name: '情報科学の基礎のサンプルを試す' })
    .click()
  await page.getByRole('button', { name: '追加して開く' }).click()
  await page.getByRole('button', { name: /2進数と情報の単位/ }).click()
  await page
    .getByRole('heading', { name: '2進数変換シミュレーター' })
    .scrollIntoViewIfNeeded()
  const el = page.locator('iframe')
  await expect(el).toHaveAttribute('sandbox', 'allow-scripts')
  const frame = page.frameLocator('iframe')
  const output = frame.locator('output')
  await expect(output).toHaveText('10 → 1010')
  expect(
    await output.evaluate(() => {
      try {
        return Boolean(parent.document)
      } catch {
        return false
      }
    }),
  ).toBe(false)
  expect(
    await output.evaluate(() => {
      try {
        return Boolean(window.localStorage)
      } catch {
        return false
      }
    }),
  ).toBe(false)
  await output.evaluate(() =>
    parent.postMessage({ v: 1, type: 'grade', value: 100 }, '*'),
  )
  await page
    .getByRole('button', { name: 'ステージマップ', exact: true })
    .click()
  await expect(
    page.getByRole('button', { name: /2進数と情報の単位 学習中/ }),
  ).toBeVisible()
  expect(remote).toEqual([])
})
test('バックアップを新規ブラウザに復元し、競合時は既存記録を維持', async ({
  page,
  browser,
  baseURL,
}, info) => {
  await importSample(page)
  await page.getByRole('button', { name: /2進数と情報の単位/ }).click()
  await openCheckpoint(page)
  await page.getByLabel('数値で回答').fill('10')
  await page.getByRole('button', { name: 'ホーム', exact: true }).click()
  await page.getByRole('button', { name: 'マイページ', exact: true }).click()
  await page.getByRole('button', { name: 'バックアップ', exact: true }).click()
  const pending = page.waitForEvent('download')
  await page.getByRole('button', { name: 'バックアップを保存' }).click()
  const saved = info.outputPath('backup.zip')
  await (await pending).saveAs(saved)
  const clean = await browser.newContext({
    baseURL,
    viewport: { width: 390, height: 844 },
  })
  try {
    const fresh = await clean.newPage()
    await fresh.goto('/')
    await fresh.getByRole('button', { name: 'マイページ', exact: true }).click()
    await fresh
      .getByRole('button', { name: 'バックアップ', exact: true })
      .click()
    await fresh.getByLabel('バックアップZIP').setInputFiles(saved)
    await fresh.getByRole('button', { name: '復元する' }).click()
    await expect(fresh.getByRole('status')).toHaveText('1 件を復元しました。')
    await fresh.getByLabel('バックアップZIP').setInputFiles(saved)
    await fresh.getByRole('button', { name: '復元する' }).click()
    await expect(fresh.getByRole('status')).toHaveText('0 件を復元しました。')
    await fresh.getByRole('button', { name: '閉じる' }).click()
    await fresh.getByRole('button', { name: 'ホーム', exact: true }).click()
    await fresh.getByRole('button', { name: '学習を再開' }).click()
    await expect(fresh.getByLabel('数値で回答')).toHaveValue('10')
  } finally {
    await clean.close()
  }
})
