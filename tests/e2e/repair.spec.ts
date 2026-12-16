import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { unzipSync, strToU8, zipSync } from 'fflate'

test('エラー箇所と修正指示をコピーし、拒否時には手動選択できる', async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 320, height: 760 })
  await page.addInitScript(() => {
    let copied = ''
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async (text: string) => {
          if (copied) throw Error('denied')
          copied = text
        },
        readText: async () => copied,
      },
    })
  })
  await page.goto('/')
  await page.getByRole('button', { name: '本棚', exact: true }).click()
  const files = unzipSync(readFileSync('public/genui-react.zip'))
  files['components/binary.tsx'] = strToU8(
    '// @description private-sentinel\nexport default () => <div>',
  )
  const upload = () =>
    page.getByLabel('教材ZIPを選択').setInputFiles({
      name: 'broken.zip',
      mimeType: 'application/zip',
      buffer: Buffer.from(zipSync(files)),
    })
  await upload()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('alert')).toContainText(
    'components/binary.tsx · 2行',
  )
  await expect(dialog.getByRole('alert')).toContainText(
    '<div> の閉じタグがありません',
  )
  expect(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  )
  await page.screenshot({ path: info.outputPath('repair.png') })
  const copy = dialog.getByRole('button', { name: '修正プロンプトをコピー' })
  await copy.click()
  await expect(dialog.getByText('コピーしました')).toBeVisible()
  const text = await page.evaluate(() => navigator.clipboard.readText())
  expect(text).toContain('components/binary.tsx')
  expect(text).toContain('default export')
  expect(text).not.toContain('private-sentinel')
  await dialog.getByRole('button', { name: '閉じる' }).click()
  files['manifest.json'] = strToU8('{}')
  await upload()
  await copy.click()
  await expect(dialog.getByRole('textbox')).toHaveValue(
    /manifest.json.*schemaVersion/,
  )
  await expect(page.locator('iframe')).toHaveCount(0)
})
