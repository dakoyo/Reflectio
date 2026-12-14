import { test, expect, type Page } from '@playwright/test'
import { importSample, openCheckpoint } from './helpers'
async function clearFirst(page: Page) {
  await page.getByRole('button', { name: /2進数と情報の単位/ }).click()
  await openCheckpoint(page)
  await page.getByLabel('数値で回答').fill('10')
  await page.getByRole('button', { name: '次の問題' }).click()
  await expect(page.getByText('1バイトは何ビットですか？')).toBeVisible()
  await page.getByLabel('数値で回答').fill('8')
  await page.getByRole('button', { name: '提出する' }).click()
  await page.getByRole('button', { name: '提出して採点' }).click()
  await expect(
    page.getByRole('heading', { name: '合格', exact: true }),
  ).toBeVisible()
  await page.getByRole('button', { name: 'ステージマップへ' }).click()
}
test('オフラインで読解・回答・攻略・再読込と連続日数を保存', async ({
  page,
  context,
}) => {
  await importSample(page)
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  await context.setOffline(true)
  await page.reload()
  await clearFirst(page)
  await page.reload()
  await expect(
    page.getByRole('button', { name: /2進数と情報の単位 攻略済み/ }),
  ).toBeVisible()
  await page.getByRole('button', { name: '演習・復習', exact: true }).click()
  await expect(page.getByText('対象 4 問から 4 問を出題')).toBeVisible()
  await page.getByRole('button', { name: '演習を始める' }).click()
  await page.getByLabel('数値で回答').fill('0')
  await page.getByRole('button', { name: '回答を確定' }).click()
  await expect(page.getByRole('heading', { name: '不正解' })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('heading', { name: '不正解' })).toBeVisible()
  await page.getByRole('button', { name: 'ホーム', exact: true }).click()
  await expect(
    page.getByText('連続学習', { exact: true }).locator('..'),
  ).toContainText('1 日')
  await page.getByRole('button', { name: '学習を再開' }).click()
  await expect(page.getByRole('heading', { name: '不正解' })).toBeVisible()
  await expect(page.getByRole('navigation')).toHaveCount(0)
})
test('演習範囲・再開・確定・解説・集計', async ({ page }) => {
  await importSample(page)
  await page.getByRole('button', { name: '演習・復習', exact: true }).click()
  await expect(
    page.getByText('この範囲には演習問題がありません。'),
  ).toBeVisible()
  await page.getByRole('button', { name: '教材全体から選ぶ' }).click()
  await expect(page.getByText('対象 10 問から 10 問を出題')).toBeVisible()
  await page.getByLabel('出題数').selectOption('5')
  await expect(page.getByText('対象 10 問から 5 問を出題')).toBeVisible()
  await page.getByLabel('ステージを選ぶ').check()
  await page.getByLabel('2進数と情報の単位').check()
  await page.getByRole('switch').uncheck()
  await page.getByRole('button', { name: '演習を始める' }).click()
  await page.getByLabel('数値で回答').fill('99')
  await page.getByRole('button', { name: '保存して戻る' }).click()
  await page.getByRole('button', { name: '演習を再開' }).click()
  await expect(page.getByLabel('数値で回答')).toHaveValue('99')
  for (let i = 0; i < 4; i++) {
    await page.getByLabel('数値で回答').fill('99')
    await page.getByRole('button', { name: '回答を確定' }).click()
    await expect(page.getByRole('heading', { name: '不正解' })).toBeVisible()
    await page
      .getByRole('button', { name: i === 3 ? '結果を見る' : '次の問題' })
      .click()
  }
  await expect(page.getByRole('heading', { name: '演習完了' })).toBeVisible()
  await expect(page.getByText('0 / 4 問正解')).toBeVisible()
})
test('試験の配点・見直し・再開・提出・履歴から範囲指定演習', async ({
  page,
}, info) => {
  await importSample(page)
  await page.getByRole('button', { name: '模擬試験', exact: true }).click()
  await page.getByRole('button', { name: '受験する' }).first().click()
  await page.getByLabel('数値で回答').fill('6')
  await page.getByRole('button', { name: '見直しに追加' }).click()
  await page.getByRole('button', { name: '次の問題' }).click()
  await page.getByLabel('正しい', { exact: true }).check()
  await expect(
    page.getByRole('button', { name: '第2問へ 回答済み' }),
  ).toBeVisible()
  await page.reload()
  await expect(page.getByLabel('正しい', { exact: true })).toBeChecked()
  await expect(
    page.getByRole('button', { name: '第1問へ 見直し 回答済み' }),
  ).toBeVisible()
  await expect(page.getByText('正答', { exact: false })).toHaveCount(0)
  await page.getByRole('button', { name: '提出する' }).click()
  await expect(page.getByText(/未回答は 1 問/)).toBeVisible()
  await page.getByRole('button', { name: '提出して採点' }).click()
  await expect(
    page.getByRole('heading', { name: '合格', exact: true }),
  ).toBeVisible()
  await expect(page.locator('.score-box strong')).toHaveText('3 / 4 点')
  await page.screenshot({
    path: info.outputPath('exam-result.png'),
    fullPage: true,
  })
  await page
    .getByRole('button', { name: '模擬試験に戻る', exact: true })
    .click()
  await page.getByRole('button', { name: /基礎理解テスト.*75%/ }).click()
  await page.getByRole('button', { name: 'この範囲を演習' }).last().click()
  await expect(page.getByLabel('探索アルゴリズム')).toBeChecked()
})
test('試験を離れて期限をまたぐと前回の回答で自動採点', async ({ page }) => {
  await page.clock.install()
  await importSample(page)
  await page.getByRole('button', { name: '模擬試験', exact: true }).click()
  await page.getByRole('button', { name: '受験する' }).first().click()
  await page.getByLabel('数値で回答').fill('6')
  await page.getByRole('button', { name: '保存して戻る' }).click()
  await page.clock.fastForward(301000)
  await page.reload()
  await page.getByRole('button', { name: /基礎理解テスト.*50%/ }).click()
  await expect(page.getByRole('heading', { name: '不合格' })).toBeVisible()
})
