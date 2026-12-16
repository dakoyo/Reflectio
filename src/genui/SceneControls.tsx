import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent,
} from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Pause, Play, RotateCcw } from 'lucide-react'
import type { SceneSpec, SpatialSpec } from '../rpf/schema'
import { db } from '../storage/db'
import { run } from '../ui/common'

export interface SceneIdentity {
  packageId: string
  stageId: string
  src: string
  instance: number
}

export function clamp(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n))
}

type Motion = {
  t: number
  dragX: number
  dragY: number
  yaw: number
  pitch: number
  zoom: number
}
type Patch = Partial<Motion & { selectedPart: string }>

export function useSceneMotion(
  { packageId, stageId, src, instance }: SceneIdentity,
  spec: SceneSpec | SpatialSpec,
) {
  const timeline = spec.timeline
  const handle = spec.type === 'scene' ? spec.handle : undefined
  const interactive = !!timeline || !!handle || spec.type === 'scene3d'
  const record = useLiveQuery(
    async () =>
      interactive
        ? ((await db.components.get([packageId, stageId, src, instance]))
            ?.state ?? null)
        : null,
    [packageId, stageId, src, instance, interactive],
  )
  const [playing, setPlaying] = useState(false)
  const [draft, setDraft] = useState<Patch>({})
  const pending = useRef<Patch>({})
  // Drop optimistic overrides once Dexie has published our write.
  useEffect(() => {
    if (!record) return
    setDraft((previous) => {
      const synced = (Object.keys(previous) as (keyof Motion)[]).filter(
        (key) => record[key] === previous[key] && !(key in pending.current),
      )
      if (!synced.length) return previous
      const next = { ...previous }
      for (const key of synced) delete next[key]
      return next
    })
  }, [record])
  const [visible, setVisible] = useState(false)
  const area = useRef<HTMLDivElement>(null)
  const value = (
    key: keyof Motion,
    fallback: number,
    min: number,
    max: number,
  ) => {
    const n = draft[key] ?? record?.[key]
    return typeof n === 'number' && Number.isFinite(n)
      ? clamp(n, min, max)
      : fallback
  }
  const motion = {
    t: value('t', 0, 0, 1),
    dragX:
      handle?.axis === 'y'
        ? handle.x
        : value('dragX', handle?.x ?? 160, 12, 308),
    dragY:
      handle?.axis === 'x'
        ? handle.y
        : value('dragY', handle?.y ?? 90, 12, 168),
    yaw: value('yaw', 32, -180, 180),
    pitch: value('pitch', 22, -85, 85),
    zoom: value('zoom', 1, 0.6, 2),
  }
  const flush = useCallback(() => {
    const changes = pending.current
    if (!Object.keys(changes).length) return
    pending.current = {}
    run(() =>
      db.transaction('rw', db.components, async () => {
        const old = await db.components.get([packageId, stageId, src, instance])
        await db.components.put({
          packageId,
          stageId,
          src,
          instance,
          value: 0,
          state: { ...old?.state, ...changes },
        })
      }),
    )
  }, [packageId, stageId, src, instance])
  const update = useCallback(
    (patch: Patch, commit = true) => {
      Object.assign(pending.current, patch)
      setDraft((prev) => ({ ...prev, ...patch }))
      if (commit) flush()
    },
    [flush],
  )
  const pause = useCallback(() => {
    setPlaying(false)
    flush()
  }, [flush])
  useEffect(() => {
    if (!interactive || !area.current) return
    const hide = () => {
      if (document.hidden) pause()
    }
    const observer = new IntersectionObserver(([entry]) => {
      setVisible(entry.isIntersecting)
      if (!entry.isIntersecting) pause()
    })
    observer.observe(area.current)
    document.addEventListener('visibilitychange', hide)
    window.addEventListener('pagehide', pause)
    return () => {
      observer.disconnect()
      document.removeEventListener('visibilitychange', hide)
      window.removeEventListener('pagehide', pause)
      flush()
    }
  }, [interactive, pause, flush])
  const start = useRef(0)
  useEffect(() => {
    if (!playing || !timeline || !visible) return
    const since = performance.now()
    let last = since,
      frame = 0
    const tick = (now: number) => {
      const t =
        start.current + Math.max(0, now - since) / (timeline.seconds * 1000)
      const end = !timeline.loop && t >= 1
      const save = end || now - last >= 1000
      update({ t: end ? 1 : t % 1 }, save)
      if (save) last = now
      if (end) setPlaying(false)
      else frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [playing, timeline, visible, update])
  const ready = record !== undefined
  const controls = timeline && (
    <div className="scene-playback">
      <button
        type="button"
        disabled={!ready || !visible}
        onClick={() => {
          if (playing) pause()
          else {
            start.current = motion.t >= 1 ? 0 : motion.t
            setPlaying(true)
          }
        }}
      >
        {playing ? (
          <Pause aria-hidden size={16} />
        ) : (
          <Play aria-hidden size={16} />
        )}
        {playing ? '停止' : '再生'}
      </button>
      <input
        aria-label="再生位置"
        type="range"
        min={0}
        max={1000}
        step={1}
        value={Math.round(motion.t * 1000)}
        aria-valuetext={`${(motion.t * timeline.seconds).toFixed(2)} 秒`}
        disabled={!ready}
        onChange={(e) => {
          setPlaying(false)
          update({ t: Number(e.target.value) / 1000 })
        }}
      />
      <button
        type="button"
        disabled={!ready}
        aria-label="先頭に戻る"
        onClick={() => {
          setPlaying(false)
          update({ t: 0 })
        }}
      >
        <RotateCcw size={16} aria-hidden />
      </button>
    </div>
  )
  const savedPart = draft.selectedPart ?? record?.selectedPart
  const selectedPart = typeof savedPart === 'string' ? savedPart : ''
  return {
    area,
    visible,
    ready,
    motion,
    controls,
    playing,
    update,
    flush,
    selectedPart,
  }
}
export type Controller = ReturnType<typeof useSceneMotion>

export function Handle({
  spec,
  controller,
}: {
  spec: NonNullable<SceneSpec['handle']>
  controller: Controller
}) {
  const {
    motion: { dragX, dragY },
    ready,
    update,
    flush,
  } = controller
  const origin = useRef<{
    id: number
    x: number
    y: number
    dx: number
    dy: number
  } | null>(null)
  const change = (x: number, y: number, commit = true) =>
    update(
      {
        ...(spec.axis === 'y' ? {} : { dragX: clamp(Math.round(x), 12, 308) }),
        ...(spec.axis === 'x' ? {} : { dragY: clamp(Math.round(y), 12, 168) }),
      },
      commit,
    )
  const move = (e: PointerEvent<HTMLButtonElement>) => {
    const p = origin.current
    if (!p || p.id !== e.pointerId) return
    const rect = e.currentTarget.parentElement!.getBoundingClientRect()
    change(
      p.x + ((e.clientX - p.dx) * 320) / rect.width,
      p.y + ((e.clientY - p.dy) * 180) / rect.height,
      false,
    )
  }
  return (
    <button
      type="button"
      className="scene-handle"
      disabled={!ready}
      aria-label={`${spec.label} 横 ${dragX} 縦 ${dragY}、矢印キーで移動`}
      style={{
        left: dragX / 3.2 + '%',
        top: dragY / 1.8 + '%',
        touchAction: spec.axis === 'x' ? 'pan-y' : 'none',
      }}
      onPointerDown={(e) => {
        if (!e.isPrimary || e.button !== 0) return
        e.currentTarget.setPointerCapture(e.pointerId)
        origin.current = {
          id: e.pointerId,
          x: dragX,
          y: dragY,
          dx: e.clientX,
          dy: e.clientY,
        }
      }}
      onPointerMove={move}
      onPointerUp={move}
      onLostPointerCapture={(e) => {
        if (origin.current?.id === e.pointerId) {
          origin.current = null
          flush()
        }
      }}
      onKeyDown={(e) => {
        const step = e.shiftKey ? 10 : 1
        const x =
          e.key === 'ArrowRight' ? step : e.key === 'ArrowLeft' ? -step : 0
        const y = e.key === 'ArrowDown' ? step : e.key === 'ArrowUp' ? -step : 0
        if (x || y) {
          e.preventDefault()
          change(dragX + x, dragY + y)
        }
      }}
    />
  )
}
