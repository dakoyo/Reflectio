import { readFileSync } from 'node:fs'
import { unzipSync, zipSync, strFromU8, strToU8 } from 'fflate'
import { readPackage } from '../src/rpf/read'
export const sampleZip = new Uint8Array(readFileSync('public/information.zip'))
export const sample = () => readPackage(sampleZip)
export function editZip(change: (files: Record<string, Uint8Array>) => void) {
  const files = unzipSync(sampleZip)
  change(files)
  return zipSync(files)
}
export const readJson = (
  files: Record<string, Uint8Array>,
  name: string,
): unknown => JSON.parse(strFromU8(files[name]))
export const putJson = (
  files: Record<string, Uint8Array>,
  name: string,
  value: unknown,
) => {
  files[name] = strToU8(JSON.stringify(value))
}
