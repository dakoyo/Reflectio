import { CourseError } from './diagnostic'
import { Inflate } from 'fflate'

export const limits = {
  archive: 16 * 1024 ** 2,
  total: 48 * 1024 ** 2,
  file: 4 * 1024 ** 2,
  entries: 1024,
  ratio: 200,
}
export function invalid(
  code: string,
  location: string,
  reason: string,
  detail?: string,
): never {
  throw new CourseError({ code, location, reason, detail })
}
const crcTable = Uint32Array.from({ length: 256 }, (_, i) => {
  for (let n = 0; n < 8; n++) i = i & 1 ? 0xedb88320 ^ (i >>> 1) : i >>> 1
  return i >>> 0
})
export function crc32(bytes: Uint8Array) {
  let crc = 0xffffffff
  for (const byte of bytes) crc = crcTable[(crc ^ byte) & 255] ^ (crc >>> 8)
  return (crc ^ 0xffffffff) >>> 0
}
// Only single-volume, non-encrypted ZIP32 with explicit local sizes is supported.
export function unpack(bytes: Uint8Array, bounds = limits) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const bad = (why: string, at = 'ZIP') => invalid('ZIP', at, why)
  const u16 = (i: number) => view.getUint16(i, true),
    u32 = (i: number) => view.getUint32(i, true)
  const decoder = new TextDecoder('utf-8', { fatal: true })
  if (bytes.length > bounds.archive || bytes.length < 22)
    bad('容量または終端が不正です')
  let end = bytes.length - 22
  while (
    end >= 0 &&
    end >= bytes.length - 65557 &&
    (u32(end) !== 0x06054b50 || end + 22 + u16(end + 20) !== bytes.length)
  )
    end--
  if (end < 0 || end < bytes.length - 65557 || u16(end + 4) || u16(end + 6))
    bad('ZIP32 終端が不正です')
  const count = u16(end + 10),
    start = u32(end + 16)
  if (
    !count ||
    count > bounds.entries ||
    u16(end + 8) !== count ||
    start + u32(end + 12) !== end
  )
    bad('ファイル数または目録が不正です')
  let pos = start,
    total = 0
  const entries = new Map<string, Uint8Array>()
  const seen = new Set<string>()
  const ranges: { start: number; end: number }[] = []
  for (let i = 0; i < count; i++) {
    if (pos + 46 > end || u32(pos) !== 0x02014b50) bad('目録が破損しています')
    const flags = u16(pos + 8),
      method = u16(pos + 10),
      crc = u32(pos + 16),
      packed = u32(pos + 20),
      size = u32(pos + 24)
    const nameLen = u16(pos + 28),
      next = pos + 46 + nameLen + u16(pos + 30) + u16(pos + 32),
      local = u32(pos + 42)
    if (next > end || local + 30 > start || u32(local) !== 0x04034b50)
      bad('ヘッダが破損しています')
    const name = decoder.decode(bytes.subarray(pos + 46, pos + 46 + nameLen)),
      directory = name.endsWith('/')
    const canonical = directory ? name.slice(0, -1) : name
    if (
      !/^[a-z0-9_-]+(?:\/[a-z0-9_-]+)*(?:\.[a-z0-9]+)?$/.test(canonical) ||
      canonical.length > 200 ||
      seen.has(canonical)
    )
      bad('パスが不正または重複しています', name)
    seen.add(canonical)
    const unixType = (u32(pos + 38) >>> 28) & 15
    if (
      (unixType !== 0 && unixType !== (directory ? 4 : 8)) ||
      u16(pos + 34) !== 0 ||
      flags & ~0x806 ||
      ![0, 8].includes(method)
    )
      bad('未対応のZIPエントリです', name)
    const data = local + 30 + u16(local + 26) + u16(local + 28)
    if (
      data + packed > start ||
      u16(local + 6) !== flags ||
      u16(local + 8) !== method ||
      u32(local + 14) !== crc ||
      u32(local + 18) !== packed ||
      u32(local + 22) !== size ||
      decoder.decode(
        bytes.subarray(local + 30, local + 30 + u16(local + 26)),
      ) !== name
    )
      bad('ローカルヘッダと目録が一致しません', name)
    if (
      size > bounds.file ||
      total + size > bounds.total ||
      size > Math.max(1024, packed * bounds.ratio) ||
      (directory && size !== 0)
    )
      bad('展開上限を超えています', name)
    ranges.push({ start: local, end: data + packed })
    const output = new Uint8Array(size)
    let actual = 0
    const append = (chunk: Uint8Array) => {
      actual += chunk.length
      if (
        actual > size ||
        actual > bounds.file ||
        actual + total > bounds.total
      )
        bad('実展開サイズが上限を超えました', name)
      output.set(chunk, actual - chunk.length)
    }
    if (method === 0) append(bytes.subarray(data, data + packed))
    else {
      if (packed === 0) bad('圧縮データがありません', name)
      const inflate = new Inflate(append)
      for (let n = 0; n < packed; n += 1024)
        inflate.push(
          bytes.subarray(data + n, data + Math.min(n + 1024, packed)),
          n + 1024 >= packed,
        )
    }
    if (actual !== size || crc32(output) !== crc)
      bad('サイズまたはCRCが一致しません', name)
    total += actual
    if (!directory) entries.set(name, output)
    pos = next
  }
  let cursor = 0
  for (const range of ranges.sort((a, b) => a.start - b.start)) {
    if (range.start !== cursor) bad('重複または未登録のデータがあります')
    cursor = range.end
  }
  if (pos !== end || cursor !== start) bad('目録の範囲が不正です')
  return entries
}
