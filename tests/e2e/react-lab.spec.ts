import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { unzipSync, zipSync, strToU8 } from 'fflate'

test('React部品は自動起動し、オフラインで操作を復元して解答できる', async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' })
  await page.goto('/')
  const button = (name: string) =>
    page.getByRole('button', { name, exact: true })
  await button('本棚').click()
  await page.getByLabel('教材ZIPを選択').setInputFiles('public/genui-react.zip')
  await button('追加して開く').click()
  await page.getByRole('button', { name: /桁の重み/ }).click()
  const lab = page.frameLocator('iframe[title="8ビット変換器"]')
  await expect(button('部品を実行')).toHaveCount(0)
  const slider = lab.getByRole('slider')
  await expect(slider).toHaveValue('10')
  expect(
    await slider.evaluate(async () => {
      let isolated = false
      try {
        void parent.document.body
      } catch {
        isolated = true
      }
      const blocked = await fetch('/index.html', { mode: 'no-cors' }).then(
        () => false,
        () => true,
      )
      return { isolated, blocked }
    }),
  ).toEqual({ isolated: true, blocked: true })
  await slider.press('ArrowRight')
  await expect(lab.getByText('11 = 8 + 2 + 1')).toBeVisible()
  await expect(button('実行を停止')).toHaveCount(0)
  await button('ホーム').click()
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  await page.context().setOffline(true)
  await page.reload()
  await button('学習を再開').click()
  await expect(slider).toHaveValue('11')
  const frame = page.locator('iframe[title="8ビット変換器"]')
  for (const width of [360, 320, 430]) {
    await page.setViewportSize({ width, height: 800 })
    await slider.press('End')
    await expect
      .poll(async () =>
        slider.evaluate((input) => {
          const box = input.getBoundingClientRect()
          return (
            Math.abs(box.width - innerWidth) < 3 &&
            Math.abs(document.body.offsetHeight - innerHeight) <= 1 &&
            document.documentElement.scrollWidth <= innerWidth
          )
        }),
      )
      .toBe(true)
    expect(await frame.evaluate((el) => el.clientWidth)).toBe(
      await frame.evaluate((el) => el.parentElement!.clientWidth),
    )
  }
  await button('確認問題に進む').click()
  await page.getByLabel('数値で回答').fill('12')
  await button('回答を確定').click()
  await expect(
    page.getByRole('heading', { name: '正解', exact: true }),
  ).toBeVisible()
})
test('壊れた部品を停止して本文を残す', async ({ page }) => {
  const files = unzipSync(readFileSync('public/genui-react.zip'))
  files['components/binary.tsx'] = strToU8(
    '// @description 実行エラー\nexport default function Broken(){throw new Error("test")}',
  )
  await page.goto('/')
  await page.getByRole('button', { name: '本棚', exact: true }).click()
  await page.getByLabel('教材ZIPを選択').setInputFiles({
    name: 'error.zip',
    mimeType: 'application/zip',
    buffer: Buffer.from(zipSync(files)),
  })
  await page.getByRole('button', { name: '追加して開く' }).click()
  await page.getByRole('button', { name: /桁の重み/ }).click()
  await expect(page.getByText(/部品を実行できません/)).toBeVisible()
  await expect(page.getByRole('alert')).toContainText('components/binary.tsx')
  await expect(
    page.getByRole('button', { name: '修正プロンプトをコピー' }),
  ).toBeVisible()
  await expect(page.locator('iframe')).toHaveCount(0)
  await expect(page.getByText(/たとえば 10/)).toBeVisible()
  await expect(page.getByRole('button', { name: '再試行' })).toBeVisible()
})

test('本文のすべてのReact部品を個別に隔離して自動起動する', async ({
  page,
}) => {
  const files = unzipSync(readFileSync('public/genui-react.zip'))
  const path = 'textbook/binary.md'
  files[path] = strToU8(
    new TextDecoder().decode(files[path]) +
      '\n:::interactive\nsrc: components/binary.tsx\ntitle: もう一つの変換器\n:::\n',
  )
  await page.goto('/')
  await page.getByRole('button', { name: '本棚', exact: true }).click()
  await page.getByLabel('教材ZIPを選択').setInputFiles({
    name: 'labs.zip',
    mimeType: 'application/zip',
    buffer: Buffer.from(zipSync(files)),
  })
  await expect(page.getByText(/React部品が隔離/)).toBeVisible()
  await expect(page.locator('iframe')).toHaveCount(0)
  await page.getByRole('button', { name: '追加して開く' }).click()
  await expect(page.locator('iframe')).toHaveCount(0)
  await page.getByRole('button', { name: /桁の重み/ }).click()
  const first = page
    .frameLocator('iframe[title="8ビット変換器"]')
    .getByRole('slider')
  const second = page
    .frameLocator('iframe[title="もう一つの変換器"]')
    .getByRole('slider')
  await expect(first).toHaveValue('10')
  await expect(second).toHaveValue('10')
  await expect(page.locator('vite-error-overlay')).toHaveCount(0)
  await first.press('ArrowRight')
  await expect(first).toHaveValue('11')
  await expect(second).toHaveValue('10')
  await first.evaluate(() => location.replace('about:blank'))
  await expect(page.getByRole('alert')).toContainText('部品を実行できません')
  await expect(second).toHaveValue('10')
})

test('360pxで27の全桁とスライダーを表示し、右端を操作できる', async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 360, height: 776 })
  await page.goto('/')
  await page.getByRole('button', { name: '本棚', exact: true }).click()
  await page.getByLabel('教材ZIPを選択').setInputFiles('public/genui-react.zip')
  await page.getByRole('button', { name: '追加して開く' }).click()
  await page.getByRole('button', { name: /桁の重み/ }).click()
  const frame = page.locator('.react-lab iframe')
  const lab = frame.contentFrame()
  const slider = lab.getByRole('slider')
  await expect(slider).toHaveValue('10')
  await slider.evaluate((el) => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )!.set!.call(el, '27')
    el.dispatchEvent(new Event('input', { bubbles: true }))
  })
  await expect(lab.getByText('27 = 16 + 8 + 2 + 1')).toBeVisible()
  const slot = page.locator('.lab-viewport')
  if (info.project.name === 'mobile') {
    const cdp = await page.context().newCDPSession(page)
    const metrics = {
      width: 360,
      height: 776,
      mobile: true,
      deviceScaleFactor: 3,
    }
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      ...metrics,
      scale: 2 / 3,
    })
    await page.screenshot({ path: info.outputPath('devtools.png') })
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      ...metrics,
      scale: 1,
    })
  }
  if (info.project.name === 'desktop') {
    // Force a smaller embedded viewport without changing the surrounding reader.
    const mismatch = await page.addStyleTag({
      content: '.lab-viewport iframe {box-sizing:content-box; zoom: 0.6666667}',
    })
    await expect
      .poll(async () => {
        const outer = (await slot.boundingBox())!
        const inner = (await frame.boundingBox())!
        return (
          Math.abs(outer.width - inner.width) +
          Math.abs(outer.height - inner.height)
        )
      })
      .toBeLessThan(3)
    await page.screenshot({ path: info.outputPath('scaled.png') })
    await mismatch.evaluate((el) => el.parentNode?.removeChild(el))
  }
  await expect
    .poll(async () =>
      Math.abs(
        (await slot.boundingBox())!.width - (await slider.boundingBox())!.width,
      ),
    )
    .toBeLessThan(3)
  await page.screenshot({ path: info.outputPath('lab.png') })
  const bounds = (await frame.boundingBox())!
  const control = (await slider.boundingBox())!
  expect(control.width).toBeGreaterThanOrEqual(bounds.width - 2)
  expect(control.y + control.height).toBeLessThanOrEqual(
    bounds.y + bounds.height + 1,
  )
  await page.mouse.click(
    bounds.x + bounds.width - 4,
    control.y + control.height / 2,
  )
  await expect(slider).toHaveValue('255')
})

test('共通部品でビット数を比較し、再読み込みで選択位置を復元する', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 800 })
  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' })
  await page.goto('/')
  await page.getByRole('button', { name: '本棚', exact: true }).click()
  await page.getByLabel('教材ZIPを選択').setInputFiles('public/genui-react.zip')
  await page.getByRole('button', { name: '追加して開く' }).click()
  await page.getByRole('button', { name: /1ビット増やすと/ }).click()
  const steps = page.frameLocator('iframe[title="先頭に1桁足してみよう"]')
  const graph = page.frameLocator('iframe[title="ビット数とパターンの数"]')
  const choice = page.frameLocator('iframe[title="負の数も表すには"]')
  await steps.getByText('次へ').click()
  await expect(steps.getByText('2ビットなら4通り')).toBeVisible()
  await steps.getByText('なぜ2倍になる？').click()
  await expect(steps.getByText(/元の並び/)).toBeVisible()
  const slider = graph.getByRole('slider')
  await expect(slider).toHaveValue('3')
  await slider.press('ArrowRight')
  await expect(graph.getByText(/0 から 31/)).toBeVisible()
  await choice.getByText('2の補数').click()
  await expect(choice.getByText('128通り')).toHaveCount(2)
  await expect(choice.locator('.lab-track > div').first()).toHaveAttribute(
    'style',
    /50%/,
  )
  for (const lab of [steps, graph, choice]) {
    await expect
      .poll(() =>
        lab
          .locator('body')
          .evaluate(
            (body) =>
              body.scrollWidth <= innerWidth + 1 &&
              document.body.offsetHeight <= innerHeight + 1,
          ),
      )
      .toBe(true)
  }
  await page.reload()
  await expect(steps.getByText('2ビットなら4通り')).toBeVisible()
  await expect(slider).toHaveValue('4')
  await expect(choice.getByText('2の補数')).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await graph.getByRole('img').click({ position: { x: 12, y: 30 } })
  await expect(slider).toHaveValue('0')
})

test('オフラインでTSX教材を取り込み、ビット操作と論理ゲートを使う', async ({
  page,
}) => {
  const files = unzipSync(readFileSync('public/genui-react.zip'))
  files['components/binary.tsx'] =
    strToU8(`// @description ビットと論理を試しましょう
import { Playground, BitLab, LogicGate } from '@reflectio/ui'
export default function Example(){
  const initial:number=1
  return <Playground><BitLab width={4} initial={initial} signed/><LogicGate op="XOR"/></Playground>
}`)
  await page.goto('/')
  await page.waitForFunction(() => !!navigator.serviceWorker.controller)
  await page.context().setOffline(true)
  await page.reload()
  await page.getByRole('button', { name: '本棚', exact: true }).click()
  await page.getByLabel('教材ZIPを選択').setInputFiles({
    name: 'source.zip',
    mimeType: 'application/zip',
    buffer: Buffer.from(zipSync(files)),
  })
  await page.getByRole('button', { name: '追加して開く' }).click()
  await page.getByRole('button', { name: /桁の重み/ }).click()
  const lab = page.frameLocator('iframe')
  await lab.getByRole('button', { name: '重み-8' }).click()
  await expect(lab.getByText(/10進数 -7/)).toBeVisible()
  await lab.getByText('左シフト').click()
  await expect(lab.getByText(/10進数 2/)).toBeVisible()
  await lab.getByText('A = 0').click()
  await expect(lab.getByText('XOR の出力：1')).toBeVisible()
  await lab.getByText('B = 0').click()
  await expect(lab.getByText('XOR の出力：0')).toBeVisible()
})
