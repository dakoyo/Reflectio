import { CourseError } from './diagnostic'
import { readBackup } from '../storage/backup-format'
import { readPackage } from './read'
import { withCompiler } from './compiler'
self.onmessage = async (
  event: MessageEvent<{ kind: 'course' | 'backup'; buffer: ArrayBuffer }>,
) => {
  try {
    const bytes = new Uint8Array(event.data.buffer)
    const result =
      event.data.kind === 'backup'
        ? await withCompiler((compile) => readBackup(bytes, compile))
        : await withCompiler((compile) => readPackage(bytes, compile))
    self.postMessage({ result })
  } catch (error) {
    self.postMessage({
      problem: error instanceof CourseError ? error.problem : undefined,
      error:
        error instanceof Error ? error.message : '教材の読み込みに失敗しました',
    })
  }
}
