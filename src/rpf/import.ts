import { CourseError, type Diagnostic } from './diagnostic'
import { invalid, limits } from './archive'
import type { Book } from './read'
export async function validateOffThread<T>(
  file: Blob,
  maxBytes: number,
  kind: 'course' | 'backup',
): Promise<T> {
  if (file.size > maxBytes)
    invalid(
      'SIZE',
      'ZIP',
      `${maxBytes / 1024 ** 2} MiB 以下のファイルを指定してください`,
    )
  const buffer = await file.arrayBuffer()
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./worker.ts', import.meta.url), {
      type: 'module',
    })
    const close = () => {
      clearTimeout(timer)
      worker.terminate()
    }
    const timer = setTimeout(() => {
      close()
      reject(Error('教材の検証が時間上限を超えました'))
    }, 30000)
    worker.onmessage = (
      e: MessageEvent<{ result: T } | { error: string; problem?: Diagnostic }>,
    ) => {
      close()
      if ('result' in e.data) resolve(e.data.result)
      else
        reject(
          e.data.problem
            ? new CourseError(e.data.problem)
            : Error(e.data.error),
        )
    }
    worker.onerror = (e) => {
      close()
      reject(Error('教材を検証できませんでした。 ' + e.message))
    }
    worker.postMessage({ kind, buffer }, [buffer])
  })
}

export function inspectFile(file: Blob) {
  return validateOffThread<Book>(file, limits.archive, 'course')
}
