import { readPackage } from './read'
self.onmessage = (event: MessageEvent<ArrayBuffer>) => {
  try {
    self.postMessage({ result: readPackage(new Uint8Array(event.data)) })
  } catch (error) {
    self.postMessage({
      error:
        error instanceof Error ? error.message : '教材の読み込みに失敗しました',
    })
  }
}
