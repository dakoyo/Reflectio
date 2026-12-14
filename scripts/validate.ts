import { readFileSync, statSync } from 'node:fs'
import { limits } from '../src/rpf/archive'
import { readPackage, stages } from '../src/rpf/read'
try {
  const path = process.argv[2]
  if (!path || statSync(path).size > limits.archive)
    throw new Error('16 MiB 以下の教材ZIPを指定してください')
  const book = readPackage(readFileSync(path))
  console.log(
    `OK  ${book.manifest.title} v${book.manifest.version} / ${stages(book).length} ステージ、演習 ${book.practice.length} 問、試験 ${book.exams.length} 件`,
  )
} catch (error) {
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
}
