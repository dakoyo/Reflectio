import { blocks } from '../src/rpf/markdown'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { relative, join } from 'node:path'
import { zipSync } from 'fflate'
import { withCompiler } from '../src/rpf/compiler'
import { readPackage } from '../src/rpf/read'
export async function pack(root: string, output: string) {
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
  // Keep packing existing source trees whose Markdown references compiled JSON.
  const refs = new Set(
    Object.entries(entries).flatMap(([path, data]) =>
      path.endsWith('.md')
        ? blocks(data.toString('utf8'), path).flatMap((b) =>
            b.kind === 'component' ? [b.src] : [],
          )
        : [],
    ),
  )
  for (const [path, data] of Object.entries(entries)) {
    if (!path.startsWith('components/') || !path.endsWith('.tsx')) continue
    const target = path.slice(0, -4) + '.json'
    if (!refs.has(target) || refs.has(path)) continue
    if (entries[target]) throw new Error(target + ' が重複しています')
    const { compileTsx } = await import('../src/rpf/compile-tsx')
    entries[target] = Buffer.from(
      JSON.stringify(
        compileTsx(
          new TextDecoder('utf-8', { fatal: true }).decode(data),
          path,
        ),
      ),
    )
    delete entries[path]
  }
  const zip = zipSync(entries, { level: 6, mtime: new Date(2020, 0, 1) })
  const book = await withCompiler((compile) => readPackage(zip, compile))
  writeFileSync(output, zip)
  console.log(book.manifest.title, zip.length, 'bytes')
}
