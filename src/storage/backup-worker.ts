import { readBackup } from './backup-format'
self.onmessage = (event: MessageEvent<ArrayBuffer>) => {
  try {
    self.postMessage({ result: readBackup(new Uint8Array(event.data)) })
  } catch (error) {
    self.postMessage({
      error:
        error instanceof Error
          ? error.message
          : 'バックアップの検証に失敗しました',
    })
  }
}
