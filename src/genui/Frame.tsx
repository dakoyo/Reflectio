import { uuid } from '../domain/uuid'
import { BitBoard } from './BitBoard'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import type { ComponentSpec } from '../rpf/schema'
import { db } from '../storage/db'
import { acceptMessage, rateGate } from './bridge'
import template from './frame.html?raw'
import { SlidersHorizontal } from 'lucide-react'

interface Props {
  packageId: string
  stageId: string
  src: string
  instance: number
  spec: ComponentSpec
  title: string
  accent: string
}
// Only validated numbers, a hex color and a host-generated UUID enter this static document.
function documentFor(
  spec: ComponentSpec,
  token: string,
  value: number,
  accent: string,
) {
  return template
    .replaceAll('__TOKEN__', token)
    .replaceAll('__BASE__', String(spec.base))
    .replaceAll('__MAX__', String(spec.max))
    .replaceAll('__VALUE__', String(value))
    .replaceAll(
      '__ACCENT__',
      /^#[0-9a-f]{6}$/i.test(accent) ? accent : '#396447',
    )
}
function ActiveFrame(props: Props & { initial: number }) {
  const { packageId, stageId, src, instance, spec, title, initial } = props
  const ref = useRef<HTMLIFrameElement>(null)
  const [token] = useState(() => uuid()),
    [html] = useState(() => documentFor(spec, token, initial, props.accent))
  const [error, setError] = useState(false),
    [ready, setReady] = useState(false)
  useLayoutEffect(() => {
    const timer = setTimeout(() => setError(true), 5000)
    const allowed = rateGate()
    function listen(e: MessageEvent) {
      if (
        e.source !== ref.current?.contentWindow ||
        e.origin !== 'null' ||
        !allowed(Date.now())
      )
        return
      if (
        e.data?.v === 1 &&
        e.data.type === 'ready' &&
        e.data.token === token &&
        Object.keys(e.data).length === 3
      ) {
        clearTimeout(timer)
        setReady(true)
        return
      }
      const value = acceptMessage(
        e,
        ref.current?.contentWindow ?? null,
        token,
        spec.max,
      )
      if (value !== null)
        void db.components
          .put({ packageId, stageId, src, instance, value })
          .catch(() => setError(true))
    }
    window.addEventListener('message', listen)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('message', listen)
    }
  }, [token, spec.max, packageId, stageId, src, instance])
  return error ? (
    <p role="status">
      変換器を利用できません。{initial} は {spec.base}進数で{' '}
      {initial.toString(spec.base)} です。
    </p>
  ) : (
    <iframe
      style={{ visibility: ready ? 'visible' : 'hidden' }}
      ref={ref}
      title={title}
      sandbox="allow-scripts"
      allow="camera 'none'; microphone 'none'; geolocation 'none'; fullscreen 'none'; clipboard-write 'none'"
      referrerPolicy="no-referrer"
      srcDoc={html}
    />
  )
}
export function ComponentFrame(props: Props) {
  if (props.spec.presentation === 'bits') {
    return (
      <BitBoard
        {...props}
        initial={props.spec.initial}
        description={props.spec.description}
      />
    )
  }
  return <RadixFrame {...props} />
}
function RadixFrame(props: Props) {
  const box = useRef<HTMLElement>(null),
    [visible, setVisible] = useState(false)
  const state = useLiveQuery(
    async () =>
      (await db.components.get([
        props.packageId,
        props.stageId,
        props.src,
        props.instance,
      ])) ?? null,
    [props.packageId, props.stageId, props.src, props.instance],
  )
  useEffect(() => {
    if (!box.current || !('IntersectionObserver' in window)) return
    const observer = new IntersectionObserver(
      ([entry]) => setVisible(entry.isIntersecting),
      { rootMargin: '160px' },
    )
    observer.observe(box.current)
    return () => observer.disconnect()
  }, [])
  return (
    <section ref={box} className="component">
      <h3>
        <SlidersHorizontal size={17} /> {props.title}
      </h3>
      <p>{props.spec.description}</p>
      <div className="frame-slot">
        {visible &&
        state !== undefined &&
        'sandbox' in document.createElement('iframe') ? (
          <ActiveFrame
            {...props}
            initial={
              state && state.value <= props.spec.max
                ? state.value
                : props.spec.initial
            }
          />
        ) : (
          <p>
            {props.spec.initial} は {props.spec.base}進数で{' '}
            {props.spec.initial.toString(props.spec.base)} です。
          </p>
        )}
      </div>
    </section>
  )
}
