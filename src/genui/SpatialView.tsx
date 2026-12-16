import { useEffect, useMemo, useRef, useState } from 'react'
import { RotateCcw } from 'lucide-react'
import type { SpatialSpec } from '../rpf/schema'
import { compileSpace } from './scene'
import { clamp, type Controller } from './SceneControls'
import type { Renderer } from './spatial-renderer'

export function SpatialView({
  spec,
  vars,
  controller,
  title,
}: {
  spec: SpatialSpec
  vars: Record<string, number>
  controller: Controller
  title: string
}) {
  const compute = useMemo(() => compileSpace(spec), [spec])
  const objects = compute(vars)
  const {
    visible,
    ready,
    update,
    flush,
    selectedPart,
    motion: { yaw, pitch, zoom },
  } = controller
  const [flat, setFlat] = useState(false)
  const [failed, setFailed] = useState(false)
  const [renderer, setRenderer] = useState<Renderer | null>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const drag = useRef<{
    id: number
    x: number
    y: number
    yaw: number
    moved: boolean
  } | null>(null)
  const parts = spec.objects.filter((object) => object.id)
  const selected = parts.find((object) => object.id === selectedPart)
  const selectedIndex = selected
    ? objects.findIndex((object) => object?.id === selected.id)
    : -1
  const show2D = flat || failed
  useEffect(() => {
    const node = canvas.current
    if (!visible || !node || show2D) return
    let cancelled = false,
      active: Renderer | undefined
    const fallback = () => {
      if (!cancelled) setFailed(true)
    }
    node.addEventListener('webglcontextlost', fallback)
    import('./spatial-renderer')
      .then(({ createRenderer }) => {
        if (cancelled) return
        active = createRenderer(node)
        setRenderer(active)
      })
      .catch(fallback)
    return () => {
      cancelled = true
      node.removeEventListener('webglcontextlost', fallback)
      active?.dispose()
      setRenderer(null)
    }
  }, [visible, show2D])
  useEffect(() => {
    if (visible && renderer && !show2D) {
      try {
        renderer.draw(objects, yaw, pitch, zoom, selectedIndex)
      } catch {
        setFailed(true)
      }
    }
  }, [renderer, visible, show2D, objects, yaw, pitch, zoom, selectedIndex])
  return (
    <>
      <div className="genui-head">
        <div role="group" aria-label="表示形式" className="genui-seg">
          <button
            type="button"
            disabled={failed}
            aria-pressed={!show2D}
            onClick={() => setFlat(false)}
          >
            3D
          </button>
          <button
            type="button"
            aria-pressed={show2D}
            onClick={() => setFlat(true)}
          >
            平面図
          </button>
        </div>
        {!show2D && (
          <button
            type="button"
            className="utility"
            disabled={!ready}
            onClick={() => update({ yaw: 32, pitch: 22, zoom: 1 })}
          >
            <RotateCcw size={16} aria-hidden />
            視点を戻す
          </button>
        )}
      </div>
      {failed && (
        <p role="status">この環境では正面からの平面図を表示します。</p>
      )}
      {show2D ? (
        <svg
          className="scene-space"
          viewBox="-130 -100 260 200"
          role="img"
          aria-label={title + '（正面図）'}
        >
          {objects
            .filter((o) => o !== null)
            .sort((a, b) => a.position[2] - b.position[2])
            .map(
              (
                { id, kind, color, wireframe, position: [x, y], size: [w, h] },
                i,
              ) => (
                <g
                  key={i}
                  fill={wireframe ? 'none' : color}
                  stroke={
                    id && id === selected?.id
                      ? '#e07732'
                      : wireframe
                        ? color
                        : 'var(--muted)'
                  }
                  strokeWidth={id && id === selected?.id ? 3 : 0.8}
                >
                  {kind === 'sphere' ? (
                    <circle cx={x} cy={-y} r={w / 2} />
                  ) : (
                    <rect x={x - w / 2} y={-y - h / 2} width={w} height={h} />
                  )}
                </g>
              ),
            )}
        </svg>
      ) : (
        <>
          <canvas
            data-ready={!!renderer}
            className="scene-space"
            ref={canvas}
            role="img"
            aria-label={
              title +
              (parts.length
                ? '、タップで部品選択、左右にドラッグして回転'
                : '、左右にドラッグして回転')
            }
            onPointerDown={(e) => {
              if (!ready || !e.isPrimary || e.button !== 0) return
              e.currentTarget.setPointerCapture(e.pointerId)
              drag.current = {
                id: e.pointerId,
                x: e.clientX,
                y: e.clientY,
                yaw,
                moved: false,
              }
            }}
            onPointerMove={(e) => {
              const p = drag.current
              if (p?.id !== e.pointerId) return
              p.moved ||= Math.hypot(e.clientX - p.x, e.clientY - p.y) >= 6
              if (p.moved)
                update(
                  {
                    yaw: clamp(
                      Math.round(p.yaw + (e.clientX - p.x) * 0.8),
                      -180,
                      180,
                    ),
                  },
                  false,
                )
            }}
            onPointerUp={(e) => {
              const p = drag.current
              if (
                !renderer ||
                p?.id !== e.pointerId ||
                p.moved ||
                Math.hypot(e.clientX - p.x, e.clientY - p.y) >= 6
              )
                return
              const rect = e.currentTarget.getBoundingClientRect()
              const hit = renderer.pick(
                (e.clientX - rect.left) / rect.width,
                (e.clientY - rect.top) / rect.height,
              )
              const id = objects[hit]?.id
              if (id) update({ selectedPart: id })
            }}
            onLostPointerCapture={(e) => {
              if (drag.current?.id === e.pointerId) {
                drag.current = null
                flush()
              }
            }}
          />
          <div className="scene-camera">
            {(
              [
                ['yaw', '回転', yaw, -180, 180],
                ['pitch', '高さ', pitch, -85, 85],
                ['zoom', '倍率', zoom, 0.6, 2],
              ] as const
            ).map(([name, label, n, min, max]) => (
              <label key={name}>
                {label}
                <input
                  type="range"
                  disabled={!ready}
                  min={min}
                  max={max}
                  step={name === 'zoom' ? 0.1 : 1}
                  value={n}
                  onChange={(e) => update({ [name]: Number(e.target.value) })}
                />
              </label>
            ))}
          </div>
        </>
      )}
      {controller.controls}
      {parts.length > 0 && (
        <div className="scene-inspector">
          <label>
            部品
            <select
              value={selected?.id ?? ''}
              disabled={!ready}
              onChange={(e) => update({ selectedPart: e.target.value })}
            >
              <option value="">部品を選ぶ</option>
              {parts.map((part) => (
                <option key={part.id} value={part.id}>
                  {part.label}
                </option>
              ))}
            </select>
          </label>
          <div aria-live="polite">
            {selected?.detail && <p>{selected.detail}</p>}
          </div>
        </div>
      )}
      <details className="scene-positions">
        <summary>座標（X・Y・Z）</summary>
        {objects.map(
          (o, i) =>
            o && (
              <p key={i}>
                <strong>{o.label}</strong>{' '}
                <span>
                  {o.position.map((n) => Math.round(n * 10) / 10).join(' / ')}
                </span>
              </p>
            ),
        )}
      </details>
    </>
  )
}
