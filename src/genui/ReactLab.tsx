import { RepairAction } from '../ui/RepairAction'
import widgetStyles from './sdk/widgets.css?raw'
import { useEffect, useRef, useState } from 'react'
import {
  parseChange,
  readLab,
  saveLab,
  type Placement,
} from '../storage/reactLab'
import type { ComponentSpec } from '../rpf/schema'

type Props = Placement & {
  sourceFile: string
  generation: string
  title: string
  spec: Extract<ComponentSpec, { type: 'react' }>
}

function documentFor(runtime: string) {
  return `<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; connect-src 'none'; form-action 'none'; base-uri 'none'; frame-src 'none'; worker-src 'none'">
<meta name="referrer" content="no-referrer">
<style>
:root{color-scheme:light dark;font:16px/1.6 system-ui;accent-color:#298361}
body{margin:0;padding:4px 0;overflow-wrap:anywhere}
#root{display:flow-root;width:100%}
.playground{display:grid;grid-template-columns:minmax(0,1fr);width:100%;gap:12px;text-align:center}
p{margin:0} input[type=range]{display:block;width:100%;min-width:0;margin:0;min-height:44px}
button{min-width:44px;min-height:44px}
.bits{display:grid;grid-template-columns:repeat(8,minmax(0,1fr));gap:3px}
.bits span{background:#256349;color:white;padding:10px 0;border-radius:6px;font:600 18px monospace}
@media(prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}
${widgetStyles}
</style></head><body><div id="root"></div><script>${runtime.replace(/<\/script/gi, '<\\/script')}</script></body></html>`
}

export function ReactLab({
  sourceFile,
  packageId,
  stageId,
  src,
  instance,
  generation,
  title,
  spec,
}: Props) {
  const ref = useRef<HTMLIFrameElement>(null)
  const [error, setError] = useState('')
  const [runtimeFailure, setRuntimeFailure] = useState(false)
  const [height, setHeight] = useState(176)
  const [scale, setScale] = useState(1)
  const [ready, setReady] = useState(false)
  useEffect(() => {
    if (error) return
    const frame = ref.current
    const placement = { packageId, stageId, src, instance }
    let closed = false
    let port: MessagePort | undefined
    let timer: number | undefined
    const fail = (reason: string) => {
      if (closed) return
      closed = true
      port?.close()
      setError(reason)
    }
    const failed = () => {
      if (closed) return
      setRuntimeFailure(true)
      fail('部品を実行できませんでした。')
    }
    if (!frame || !('sandbox' in frame)) {
      failed()
      return
    }
    // A lab may not replace its document. Detach on subsequent navigations.
    let loaded = false
    const onLoad = () => {
      if (loaded) failed()
      loaded = true
    }
    const timeout = window.setTimeout(failed, 10000)
    // Persist a single tap immediately. Coalesce subsequent drag events by key.
    const pending = new Map<string, number>()
    const flush = () => {
      timer = undefined
      for (const [key, value] of pending)
        void saveLab(placement, generation, { key, value }).catch(() =>
          fail('操作を保存できません。教材を開き直してください。'),
        )
      pending.clear()
    }
    let count = 0,
      start = Date.now()
    function receive({ data }: MessageEvent<unknown>) {
      if (closed) return
      if (Date.now() - start >= 1000) {
        start = Date.now()
        count = 0
      }
      if (++count > 180) return failed()
      if (data === 'ready') {
        clearTimeout(timeout)
        setReady(true)
        return
      }
      if (
        data &&
        typeof data === 'object' &&
        'type' in data &&
        data.type === 'size'
      ) {
        if (
          !(
            'width' in data &&
            typeof data.width === 'number' &&
            'height' in data &&
            typeof data.height === 'number' &&
            'content' in data &&
            typeof data.content === 'number'
          ) ||
          ![data.width, data.height, data.content].every(
            Number.isSafeInteger,
          ) ||
          data.width < 1 ||
          data.height < 1 ||
          data.content < 0
        )
          return failed()
        if (!frame?.parentElement) return
        const slot = frame.parentElement
        // Account for an embedded viewport rasterized at a different scale.
        // Ignore stale single-axis measurements while rotating or reflowing.
        const x = slot.clientWidth / data.width
        const y = slot.clientHeight / data.height
        if (Math.abs(x - y) < 0.03 && Math.abs(x - 1) > 0.015) {
          const current = parseFloat(frame.style.width) / 100
          setScale(Math.max(1, Math.min(2, current * x)))
        }
        setHeight(Math.min(800, Math.max(44, data.content)))
        return
      }
      const change = parseChange(data)
      if (!change) return failed()
      if (!pending.has(change.key) && pending.size >= 32) return failed()
      pending.set(change.key, change.value)
      if (timer === undefined) {
        flush()
        timer = window.setTimeout(flush, 80)
      }
    }
    void Promise.all([import('virtual:lab-runtime'), readLab(placement)])
      .then(([runtime, state]) => {
        if (closed) return
        window.addEventListener('message', connect)
        frame.addEventListener('load', onLoad)
        frame.srcdoc = documentFor(runtime.default)
        function connect(event: MessageEvent) {
          if (
            closed ||
            port ||
            event.source !== frame?.contentWindow ||
            event.origin !== 'null' ||
            event.data !== 'reflectio-lab-v1' ||
            event.ports.length !== 1
          )
            return
          port = event.ports[0]
          port.onmessage = receive
          port.postMessage({ code: spec.code, state })
          window.removeEventListener('message', connect)
        }
        removeListener = () => window.removeEventListener('message', connect)
      })
      .catch(failed)
    let removeListener: (() => void) | undefined
    return () => {
      closed = true
      removeListener?.()
      frame.removeEventListener('load', onLoad)
      port?.close()
      clearTimeout(timeout)
      clearTimeout(timer)
      flush()
    }
  }, [error, packageId, stageId, src, instance, generation, spec.code])
  return (
    <section className="component react-lab" aria-label={title}>
      <h3>{title}</h3>
      <p>{spec.description}</p>

      {error ? (
        <div className="repair">
          <div role="alert">
            <code>{sourceFile}</code>
            <p>{error}</p>
          </div>
          {runtimeFailure && (
            <RepairAction
              problem={{ code: 'RUNTIME', location: sourceFile, reason: error }}
            />
          )}
          <button
            onClick={() => {
              setRuntimeFailure(false)
              setError('')
              setReady(false)
              setScale(1)
            }}
          >
            再試行
          </button>
        </div>
      ) : (
        <>
          {!ready && <p role="status">準備中…</p>}
          <div className="lab-viewport" style={{ height }}>
            <iframe
              ref={ref}
              title={title}
              sandbox="allow-scripts"
              referrerPolicy="no-referrer"
              allow="display-capture 'none'; autoplay 'none'; usb 'none'; serial 'none'; camera 'none'; microphone 'none'; geolocation 'none'; fullscreen 'none'; clipboard-read 'none'; clipboard-write 'none'; payment 'none'"
              style={{
                width: scale * 100 + '%',
                height: scale * 100 + '%',
                visibility: ready ? 'visible' : 'hidden',
              }}
            />
          </div>
        </>
      )}
    </section>
  )
}
