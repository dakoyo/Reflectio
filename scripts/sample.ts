import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { relative, join } from 'node:path'
import { zipSync } from 'fflate'
import { readPackage } from '../src/rpf/read'
function pack(root: string, output: string) {
  const paths = readdirSync(root, { recursive: true, withFileTypes: true })
    .filter((f) => f.isFile() && !f.name.startsWith('.'))
    .map((f) => join(f.parentPath, f.name))
    .sort()
  const entries = Object.fromEntries(
    paths.map((p) => [
      relative(root, p).split('\\').join('/'),
      readFileSync(p),
    ]),
  )
  const zip = zipSync(entries, { level: 6, mtime: new Date(2020, 0, 1) })
  const book = readPackage(zip)
  writeFileSync(output, zip)
  console.log(book.manifest.title, zip.length, 'bytes')
}
pack('samples/information/', 'public/information.zip')
pack('content/courses/fe/', 'public/fe.zip')
