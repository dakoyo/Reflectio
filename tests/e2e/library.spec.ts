import { test, expect } from '@playwright/test'
import { importSample } from './helpers'
test('ZIPからステージを開き、変換器で2進数を確認', async ({ page }, info) => {
  await page.goto('/')
  await page.screenshot({
    path: info.outputPath('library.png'),
    fullPage: true,
  })
  await importSample(page)
  await page.screenshot({ path: info.outputPath('map.png'), fullPage: true })
  await page.getByRole('button', { name: /2進数と情報の単位/ }).click()
  await expect(
    page.getByRole('heading', { name: '0 と 1 で数を表す' }),
  ).toBeVisible()
  await page
    .getByRole('heading', { name: '2進数変換シミュレーター' })
    .scrollIntoViewIfNeeded()
  const frame = page.frameLocator('iframe')
  await frame.getByRole('slider').focus()
  await frame.getByRole('slider').press('ArrowRight')
  await expect(frame.locator('output')).toHaveText('11 → 1011')
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true)
})

test('読書位置・部品の値を復元し、互換更新後も学習を続けられる', async ({
  page,
}, info) => {
  await importSample(page)
  await page.getByRole('button', { name: /2進数と情報の単位/ }).click()
  const box = page.getByRole('heading', { name: '2進数変換シミュレーター' })
  await box.scrollIntoViewIfNeeded()
  const range = page.frameLocator('iframe').getByRole('slider')
  await range.focus()
  await range.press('ArrowRight')
  await expect(page.frameLocator('iframe').locator('output')).toHaveText(
    '11 → 1011',
  )
  await page
    .getByRole('button', { name: '章末問題に挑戦' })
    .scrollIntoViewIfNeeded()
  const position = await page.evaluate(() => scrollY)
  expect(position).toBeGreaterThan(100)
  await page.reload()
  await expect(
    page.getByRole('heading', { name: '2進数と情報の単位', exact: true }),
  ).toBeVisible()
  await expect
    .poll(() => page.evaluate(() => scrollY))
    .toBeGreaterThan(position - 70)
  await box.scrollIntoViewIfNeeded()
  await expect(page.frameLocator('iframe').locator('output')).toHaveText(
    '11 → 1011',
  )
  await page.screenshot({ path: info.outputPath('reader.png') })
  await page.getByRole('button', { name: 'ホーム', exact: true }).click()
  await page.getByRole('button', { name: '本棚', exact: true }).click()
  await page.getByLabel('教材ZIPを選択').setInputFiles('public/information.zip')
  await expect(
    page.getByRole('dialog', { name: '教材の更新を確認' }),
  ).toBeVisible()
  await page.getByRole('button', { name: '更新する' }).click()
  await expect(
    page.getByRole('button', { name: /2進数と情報の単位 学習中/ }),
  ).toBeVisible()
  await page.getByRole('button', { name: /2進数と情報の単位 学習中/ }).click()
  await expect(box).toBeVisible()
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true)
})

test('教材を追加モーダルからプロンプトを作成してコピーできる', async ({
  page,
}) => {
  await page.addInitScript(() => {
    let copiedText = ''
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: async (text: string) => {
          copiedText = text
          ;(window as unknown as { __copiedPrompt?: string }).__copiedPrompt =
            copiedText
        },
      },
    })
  })
  await page.goto('/')
  await page.getByRole('button', { name: '本棚', exact: true }).click()
  await page.getByRole('button', { name: '教材を追加' }).click()

  const menuDialog = page.getByRole('dialog', { name: '教材を追加' })
  await expect(menuDialog).toBeVisible()
  await expect(
    menuDialog.getByRole('button', { name: 'プロンプトを作成' }),
  ).toBeVisible()
  await expect(
    menuDialog.getByRole('button', { name: 'ZIPをアップロード' }),
  ).toBeVisible()

  await menuDialog.getByRole('button', { name: 'プロンプトを作成' }).click()
  const promptDialog = page.getByRole('dialog', { name: 'プロンプトを作成' })
  await expect(promptDialog).toBeVisible()

  await promptDialog.getByLabel('教材の内容').fill('2の補数と負の数の表現')
  await promptDialog
    .getByLabel('追加の指示（任意）')
    .fill('初心者向けに具体例を多く')
  await promptDialog
    .getByRole('button', { name: 'プロンプトをコピー' })
    .click()

  await expect(
    promptDialog.getByRole('button', { name: 'コピーしました' }),
  ).toBeVisible()
  const copied = await page.evaluate(
    () => (window as unknown as { __copiedPrompt?: string }).__copiedPrompt,
  )
  expect(copied).toContain('2の補数と負の数の表現')
  expect(copied).toContain('初心者向けに具体例を多く')
  expect(copied).toContain('manifest.json')
})

test('サンプル教材を削除すると本棚から消え、再表示されない', async ({
  page,
}) => {
  await page.goto('/')
  await page.getByRole('button', { name: '本棚', exact: true }).click()
  await expect(
    page.getByRole('button', { name: '基本情報技術者', exact: true }),
  ).toHaveCount(0)
  await page
    .getByRole('button', { name: '情報科学の基礎のサンプルを試す' })
    .click()
  await page.getByRole('button', { name: '追加して開く' }).click()
  await page.getByRole('button', { name: '本棚', exact: true }).click()
  await page.getByRole('button', { name: '情報科学の基礎の管理' }).click()
  await page.getByRole('button', { name: '教材を削除' }).click()
  await page.getByRole('button', { name: '教材を削除する' }).click()

  await expect(
    page.getByRole('button', { name: '情報科学の基礎', exact: true }),
  ).toHaveCount(0)
  await expect(
    page.getByRole('button', { name: '情報科学の基礎のサンプルを試す' }),
  ).toHaveCount(0)

  await page.reload()
  await expect(
    page.getByRole('button', { name: '情報科学の基礎のサンプルを試す' }),
  ).toHaveCount(0)
  await page.getByRole('button', { name: 'ホーム', exact: true }).click()
  await expect(page.getByRole('button', { name: '本棚を開く' })).toBeVisible()
  await expect(page.getByText('基数変換')).toHaveCount(0)
})
