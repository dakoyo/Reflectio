import { Unzlib } from 'fflate'
import { crc32, invalid } from './archive'

export function readPng(bytes: Uint8Array, file: string) {
  const bad = (reason = '破損または未対応のPNGです'): never =>
    invalid('ASSET', file, reason)
  if (![137, 80, 78, 71, 13, 10, 26, 10].every((v, i) => bytes[i] === v)) bad()
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const u32 = (i: number) => dv.getUint32(i)
  if (bytes.length < 45 || u32(8) !== 13 || u32(12) !== 0x49484452) bad()
  const width = u32(16),
    height = u32(20),
    depth = bytes[24],
    type = bytes[25]
  const channels = ({ 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 } as Record<number, number>)[
    type
  ]
  const depths =
    type === 0 ? [1, 2, 4, 8, 16] : type === 3 ? [1, 2, 4, 8] : [8, 16]
  if (
    !width ||
    !height ||
    width > 2048 ||
    height > 2048 ||
    !channels ||
    !depths.includes(depth) ||
    bytes[26] ||
    bytes[27] ||
    bytes[28]
  )
    bad('非インターレースの静止PNGを指定してください（最大2048×2048）')
  const stride = 1 + Math.ceil((width * channels * depth) / 8),
    expected = height * stride
  const chunks: Uint8Array[] = []
  let offset = 8,
    ended = false,
    palette = false,
    afterData = false
  while (offset + 12 <= bytes.length) {
    const length = u32(offset),
      end = offset + 12 + length
    if (end > bytes.length) bad()
    const tag = String.fromCharCode(...bytes.subarray(offset + 4, offset + 8))
    if (crc32(bytes.subarray(offset + 4, end - 4)) !== u32(end - 4))
      bad('PNGのCRCが一致しません')
    if (
      ![
        'IHDR',
        'PLTE',
        'tRNS',
        'IDAT',
        'IEND',
        'sRGB',
        'gAMA',
        'pHYs',
        'cHRM',
      ].includes(tag) ||
      (tag === 'IHDR' && offset !== 8)
    )
      bad()
    if (tag === 'PLTE') {
      if (
        palette ||
        chunks.length ||
        type === 0 ||
        type === 4 ||
        length % 3 ||
        !length ||
        length > 768 ||
        (type === 3 && length > 3 * 2 ** depth)
      )
        bad()
      palette = true
    }
    if (tag === 'IDAT') {
      if (afterData || (type === 3 && !palette)) bad()
      chunks.push(bytes.subarray(offset + 8, end - 4))
    } else if (chunks.length) afterData = true
    offset = end
    if (tag === 'IEND') {
      if (length) bad()
      ended = true
      break
    }
  }
  if (!ended || !chunks.length || offset !== bytes.length) bad()
  let count = 0,
    a = 1,
    b = 0
  const stream = new Unzlib((chunk) => {
    if (count + chunk.length > expected)
      bad('画像の実展開量が寸法を超えています')
    for (
      let i = (stride - (count % stride)) % stride;
      i < chunk.length;
      i += stride
    )
      if (chunk[i] > 4) bad()
    for (const byte of chunk) {
      a = (a + byte) % 65521
      b = (b + a) % 65521
    }
    count += chunk.length
  })
  const packed = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0))
  let at = 0
  for (const chunk of chunks) {
    packed.set(chunk, at)
    at += chunk.length
  }
  if (at < 6) bad()
  try {
    for (let i = 0; i < packed.length; i += 1024)
      stream.push(packed.subarray(i, i + 1024), i + 1024 >= packed.length)
  } catch {
    return bad('画像データを正常に展開できません')
  }
  const checksum = new DataView(packed.buffer).getUint32(at - 4)
  if (count !== expected || checksum !== ((b << 16) | a) >>> 0)
    bad('画像のサイズまたはチェックサムが一致しません')
  return new Uint8Array(bytes).buffer
}
