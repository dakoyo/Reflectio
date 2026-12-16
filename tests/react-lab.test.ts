import { unzipSync, zipSync, strToU8 } from 'fflate'
import { compileTsx } from '../src/rpf/compile-tsx'
import { readBackup } from '../src/storage/backup-format'
import 'fake-indexeddb/auto'
import { readFileSync } from 'node:fs'
import { it, expect } from 'vitest'
import { componentSchema } from '../src/rpf/schema'
import { readPackage } from '../src/rpf/read'
import { commitBook, db } from '../src/storage/db'
import { parseChange, saveLab, readLab } from '../src/storage/reactLab'
import { exportBackup, restoreBackup } from '../src/storage/backup'

it('未対応のSDK、空のコード、過大なコード、余分な権限を拒否する', () => {
  const valid = {
    type: 'react',
    sdk: 1,
    description: '操作',
    code: 'module.exports = {}',
  }
  expect(componentSchema.safeParse(valid).success).toBe(true)
  for (const patch of [
    { sdk: 2 },
    { code: ' ' },
    { code: 'x'.repeat(131073) },
    { allow: 'camera' },
  ])
    expect(componentSchema.safeParse({ ...valid, ...patch }).success).toBe(
      false,
    )
})
it('有限な数値の操作だけを受け付ける', () => {
  for (const input of [
    null,
    { key: '__proto__', value: 1 },
    { key: 'x', value: Infinity },
    { key: 'x', value: 0, ok: true },
    { key: 'x', value: '1' },
    { key: 'x', value: NaN },
  ])
    expect(parseChange(input)).toBeUndefined()
  expect(parseChange({ key: 'x', value: 2 })).toEqual({ key: 'x', value: 2 })
})
it('配置別に保存し、更新前のタブの書き込みを拒否してバックアップを復元する', async () => {
  const data = new Uint8Array(readFileSync('public/genui-react.zip'))
  const book = readPackage(data, compileTsx),
    blob = new Blob([data])
  const p = {
    packageId: book.manifest.id,
    stageId: 'weights',
    src: 'components/binary.json',
    instance: 1,
  }
  await commitBook(book, blob, null)
  const generation = (await db.books.get(p.packageId))!.generation
  await Promise.all(
    ['x', 'y'].map((key) => saveLab(p, generation, { key, value: 5 })),
  )
  expect(await readLab({ ...p, instance: 2 })).toEqual({})
  await commitBook(book, blob, generation)
  await expect(saveLab(p, generation, { key: 'x', value: 1 })).rejects.toThrow()
  expect(await readLab(p)).toEqual({ x: 5, y: 5 })
  expect(await db.attempts.count()).toBe(0)
  const backup = await exportBackup()
  await db.delete()
  await db.open()
  await restoreBackup(
    readBackup(new Uint8Array(await backup.arrayBuffer()), compileTsx),
  )
  expect(await readLab(p)).toEqual({ x: 5, y: 5 })
  db.close()
})

it('TSXを実行せず変換し、未対応の参照と不正な定義を拒否する', () => {
  const file = 'components/test.tsx'
  const source = '// @description 操作説明\n'
  expect(
    compileTsx(
      source +
        'throw Error("教材を実行した"); export default () => <p>確認</p>',
      file,
    ).code,
  ).toContain('教材を実行した')
  for (const body of [
    'import x from "external"; export default () => <x/>',
    'import "./other"; export default function Lab(){}',
    'export default () => import("react")',
    'export default () => require("react")',
    'export const x = 1',
    'export default () => <div>',
    'export * from "remote"',
  ])
    expect(() => compileTsx(source + body, file)).toThrow(/TSX/)
  expect(() => compileTsx('export default () => null', file)).toThrow(
    /description/,
  )
})
it('直接取り込みの容量・同名部品・未参照ファイルと旧形式の互換性を検証する', async () => {
  const files = unzipSync(readFileSync('public/genui-react.zip'))
  const file = 'components/binary.tsx'
  const json = 'components/binary.json'
  const spec = compileTsx(new TextDecoder().decode(files[file]), file)
  const compiled = strToU8(JSON.stringify(spec))
  const read = (entries: typeof files) =>
    readPackage(zipSync(entries, { level: 0 }), compileTsx)
  expect(() => read({ ...files, [file]: new Uint8Array(131073) })).toThrow(
    /SIZE/,
  )
  expect(() => read({ ...files, [json]: compiled })).toThrow(/DUPLICATE/)
  expect(() =>
    read({ ...files, 'components/unused.tsx': files[file] }),
  ).toThrow(/UNUSED/)
  delete files[file]
  expect(() => read(files)).toThrow(/REFERENCE/)
  const page = 'textbook/binary.md'
  files[page] = strToU8(
    new TextDecoder().decode(files[page]).replace(file, json),
  )
  expect(read({ ...files, [json]: compiled }).components[json]).toEqual(
    componentSchema.parse(spec),
  )
})
