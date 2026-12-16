import { expect, it } from 'vitest'
import { strToU8 } from 'fflate'
import { editZip, putJson, sample } from './fixture'
import { readPackage } from '../src/rpf/read'
import { diagnose, repairPrompt } from '../src/rpf/diagnostic'

function problem(file: string, content: string) {
  try {
    readPackage(
      editZip((files) => {
        files[file] = strToU8(content)
      }),
    )
  } catch (error) {
    return diagnose(error)
  }
  throw Error('エラーが検出されませんでした')
}

it('JSONの構文エラーは位置を、項目エラーはパスと追加の問題を返す', () => {
  const issue = problem('manifest.json', '{\n"title": }')
  expect(issue.location).toContain('2行')
  expect(issue.reason).toContain('値')
  const schema = problem('manifest.json', '{}')
  expect(schema.location).toBe('manifest.json / schemaVersion')
  expect(repairPrompt(schema)).toContain('version')
  expect(repairPrompt(schema)).toContain('RPF v1')
})

it('部品の後にあるMarkdownも本文先頭から数える', () => {
  const directive =
    '本文\n:::interactive\nsrc: components/radix.json\ntitle: 例\n:::\n\n'
  const issue = problem('textbook/binary.md', directive + '<br>')
  expect(issue.location).toContain('7行1列')
  const missing = problem(
    'textbook/binary.md',
    directive.replace('radix.json', 'other.tsx'),
  )
  expect(missing.location).toContain('3行目')
  expect(repairPrompt(missing)).toContain('components/other.tsx')
})
it('重複したIDを特定する', () => {
  const manifest = sample().manifest
  manifest.worlds[0].stages[1].id = manifest.worlds[0].stages[0].id
  expect(() =>
    readPackage(editZip((f) => putJson(f, 'manifest.json', manifest))),
  ).toThrow(/binary.*重複/)
})
