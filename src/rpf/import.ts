import { limits } from './archive'
import type { Book } from './read'
export async function validateOffThread<T>(
  file: Blob,
  maxBytes: number,
  create: () => Worker,
): Promise<T> {
  if (file.size > maxBytes)
    throw Error(
      `[SIZE] ZIP — ${maxBytes / 1024 ** 2} MiB 以下のファイルを指定してください`,
    )
  const buffer = await file.arrayBuffer()
  return new Promise((resolve, reject) => {
    const worker = create()
    const close = () => {
      clearTimeout(timer)
      worker.terminate()
    }
    const timer = setTimeout(() => {
      close()
      reject(Error('教材の検証が時間上限を超えました'))
    }, 30000)
    worker.onmessage = (e: MessageEvent<{ result: T } | { error: string }>) => {
      close()
      if ('result' in e.data) resolve(e.data.result)
      else reject(Error(e.data.error))
    }
    worker.onerror = (e) => {
      close()
      reject(Error('教材を検証できませんでした。 ' + e.message))
    }
    worker.postMessage(buffer, [buffer])
  })
}

export function inspectFile(file: Blob) {
  return validateOffThread<Book>(
    file,
    limits.archive,
    () =>
      new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }),
  )
}
