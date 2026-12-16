import { pack } from './course'
const [, , root, output] = process.argv
if (!root || !output?.endsWith('.zip'))
  throw new Error('npm run pack:course -- 教材ディレクトリ 出力先.zip')
await pack(root, output)
