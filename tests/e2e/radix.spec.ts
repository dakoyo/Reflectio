import { test, expect } from '@playwright/test'

test('基数変換を中断し、オフラインで再開して結果を保存する', async ({
  page,
  context,
}, info) => {
  await page.goto('/')
  await page.getByRole('button', { name: '本棚を開く' }).click()
  await page.getByLabel('教材ZIPを選択').setInputFiles('public/fe.zip')
  await page.getByRole('button', { name: '追加して開く' }).click()
  await page.getByRole('button', { name: 'ホーム', exact: true }).click()
  await page.getByRole('button', { name: '学習を始める' }).click()
  await expect(
    page.getByRole('heading', { name: '基数変換', exact: true }),
  ).toBeVisible()
  const bit = page.getByRole('button', { name: '4の位' })
  await bit.click()
  await expect(page.getByRole('status')).toContainText('8 + 4 + 2 = 14')
  await page.screenshot({ path: info.outputPath('bits.png') })
  await page.getByRole('button', { name: 'ホーム', exact: true }).click()
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  await context.setOffline(true)
  const next = await context.newPage()
  await page.close()
  await next.goto('/')
  await next.getByRole('button', { name: '学習を再開' }).click()
  await expect(next.getByRole('button', { name: '4の位' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await next.getByRole('button', { name: '確認問題に進む' }).click()
  await next.getByLabel('数値で回答').fill('0')
  await next.getByRole('button', { name: '回答を確定' }).click()
  await expect(next.getByRole('heading', { name: '不正解' })).toBeVisible()
  await next.getByRole('button', { name: '保存して戻る' }).click()
  await next.reload()
  await next.getByRole('button', { name: '学習を再開' }).click()
  await expect(next.getByLabel('数値で回答')).toHaveValue('0')
  await expect(next.getByLabel('数値で回答')).toBeDisabled()
  await next.getByRole('button', { name: '次の問題' }).click()
  await next.getByLabel('1011').check()
  await next.reload()
  await expect(next.getByLabel('1011')).toBeChecked()
  await next.getByRole('button', { name: '回答を確定' }).click()
  await expect(
    next.getByRole('heading', { name: '正解', exact: true }),
  ).toBeVisible()
  await next.getByRole('button', { name: '結果を見る' }).click()
  await expect(
    next.getByRole('heading', { name: 'レッスン完了' }),
  ).toBeVisible()
  await next.getByRole('button', { name: 'ホームに戻る' }).click()
  await next.getByRole('button', { name: '学習結果を見る' }).click()
  await expect(next.getByText('1 / 2 問正解')).toBeVisible()
  expect(
    await next.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true)
})
