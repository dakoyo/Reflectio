import { expect, it } from 'vitest'
import { zipSync, strToU8 } from 'fflate'
import { readPackage } from '../src/rpf/read'
import { unpack, limits } from '../src/rpf/archive'
import { blocks } from '../src/rpf/markdown'
import { sample, sampleZip, editZip, putJson } from './fixture'

it('validates every file in the published sample', () => {
  const b = sample()
  expect(b.practice).toHaveLength(10)
  expect(b.exams).toHaveLength(2)
  expect(b.manifest.worlds[0].stages).toHaveLength(3)
  expect(b.images['cover.png']).toBeInstanceOf(ArrayBuffer)
})
it.each([
  '../page.md',
  '/a.md',
  'a\\b.md',
  'a//b.md',
  'a/./b.md',
  'https:abc',
  'UPPER.md',
])('rejects a noncanonical name %s', (p) =>
  expect(() => unpack(zipSync({ [p]: strToU8('text') }))).toThrow(),
)
it('rejects two entries sharing a name even when the directory is internally consistent', () => {
  const zip = zipSync({ 'a.md': strToU8('a'), 'b.md': strToU8('b') })
  for (let i = 0; i < zip.length - 4; i++)
    if (zip[i] === 98 && zip[i + 1] === 46) zip[i] = 97
  expect(() => unpack(zip)).toThrow(/重複/)
})
it('enforces actual inflated bytes even if both headers understate the size', () => {
  const zip = zipSync({ 'a.md': new Uint8Array(1000) }),
    v = new DataView(zip.buffer),
    end = zip.length - 22,
    central = v.getUint32(end + 16, true)
  v.setUint32(22, 2, true)
  v.setUint32(central + 24, 2, true)
  expect(() => unpack(zip)).toThrow(/実展開/)
})
it('checks file count, expanded size, ratio, CRC and zip truncation', () => {
  expect(() => unpack(sampleZip, { ...limits, entries: 2 })).toThrow()
  expect(() => unpack(sampleZip, { ...limits, total: 512 })).toThrow()
  expect(() => unpack(zipSync({ 'a.md': new Uint8Array(20000) }))).toThrow(
    /上限/,
  )
  const zip = zipSync({ 'a.md': strToU8('abc') }, { level: 0 })
  zip[34] ^= 1
  expect(() => unpack(zip)).toThrow(/CRC/)
  expect(() => unpack(sampleZip.slice(0, -1))).toThrow()
})
it('rejects unknown versions and missing references before persistence', () => {
  expect(() =>
    readPackage(
      editZip((f) =>
        putJson(f, 'manifest.json', { ...sample().manifest, schemaVersion: 2 }),
      ),
    ),
  ).toThrow(/schemaVersion/)
  expect(() =>
    readPackage(editZip((f) => delete f['checkpoints/binary.json'])),
  ).toThrow(/REFERENCE/)
})
it('rejects duplicate IDs, unsupported types, bad option keys and mismatched stage IDs', () => {
  const q = sample().practice[4]
  for (const questions of [
    [q, q],
    [{ ...q, type: 'ordering' }],
    [{ ...q, answer: 'missing' }],
    [{ ...q, stageId: 'absent' }],
  ]) {
    expect(() =>
      readPackage(
        editZip((f) => putJson(f, 'exercises/questions.json', { questions })),
      ),
    ).toThrow()
  }
})
it.each([
  'components/free.html',
  'assets/drawing.svg',
  'unused.json',
  'scripts/main.js',
])('rejects extra file %s', (name) =>
  expect(() =>
    readPackage(
      editZip((f) => {
        f[name] = strToU8('unsupported')
      }),
    ),
  ).toThrow(/UNUSED/),
)
it.each([
  '<b>text</b>',
  '![local](absent.png)',
  '[link](https://example.invalid)',
  ':::interactive\nsrc: components/missing.json\ntitle: Test\n:::',
])('checks Markdown and local directives', (body) =>
  expect(() =>
    readPackage(
      editZip((f) => {
        f['textbook/binary.md'] = strToU8(body)
      }),
    ),
  ).toThrow(),
)
it('leaves fenced examples as text and validates directive grammar', () => {
  expect(blocks('```text\n:::interactive\n```', 'test')).toHaveLength(1)
  expect(() => blocks(':::interactive\nsrc: no.json\n:::', 'test')).toThrow(
    /DIRECTIVE/,
  )
})
it('rejects unsupported media and out-of-range component defaults', () => {
  expect(() =>
    readPackage(
      editZip((f) => {
        f['cover.png'] = strToU8('not a PNG')
      }),
    ),
  ).toThrow(/ASSET/)
  expect(() =>
    readPackage(
      editZip((f) =>
        putJson(f, 'components/radix.json', {
          ...sample().components['components/radix.json'],
          initial: 64,
        }),
      ),
    ),
  ).toThrow(/initial/)
})
it('validates the pixel stream inside a CRC-valid PNG entry', async () => {
  const { crc32 } = await import('../src/rpf/archive')
  const zip = editZip((files) => {
    const png = files['cover.png'],
      view = new DataView(png.buffer, png.byteOffset, png.byteLength)
    for (let i = 8; i < png.length;) {
      const n = view.getUint32(i)
      if (view.getUint32(i + 4) === 0x49444154) {
        png[i + 8] = 0
        view.setUint32(i + 8 + n, crc32(png.subarray(i + 4, i + 8 + n)))
        break
      }
      i += 12 + n
    }
  })
  expect(() => readPackage(zip)).toThrow(/ASSET/)
})
