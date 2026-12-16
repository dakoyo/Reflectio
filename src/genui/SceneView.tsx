import { useMemo } from 'react'
import { Shapes } from 'lucide-react'
import type { LinkSource } from '../rpf/links'
import type { SceneSpec, SpatialSpec } from '../rpf/schema'
import { useLinkedValues } from './useLinkedValues'
import { Handle, useSceneMotion } from './SceneControls'
import { SpatialView } from './SpatialView'
import { compileScene } from './scene'

interface Props {
  instance: number
  title: string
  packageId: string
  stageId: string
  src: string
  spec: SceneSpec | SpatialSpec
  linkedSource?: LinkSource
}

export function SceneView(props: Props) {
  const { instance, title, packageId, stageId, spec, linkedSource } = props
  const values = useLinkedValues(packageId, stageId, linkedSource)
  const controller = useSceneMotion(props, spec)
  const { dragX, dragY, t } = controller.motion
  const vars = {
    ...values,
    ...(spec.timeline ? { t } : {}),
    ...(spec.type === 'scene' && spec.handle ? { dragX, dragY } : {}),
  }
  const render = useMemo(
    () => (spec.type === 'scene' ? compileScene(spec) : null),
    [spec],
  )
  const layers = !render || (linkedSource && !values) ? [] : render(vars)
  const summary = layers
    .flatMap((l) => (l?.kind === 'text' ? [l.text] : []))
    .join('、')
  return (
    <section
      className="genui-card genui-figure"
      data-joined={linkedSource?.instance === instance - 1 || undefined}
      aria-label={title}
    >
      <div className="genui-head">
        <h3>
          <Shapes size={17} aria-hidden="true" />
          {title}
        </h3>
        {spec.type === 'scene' && spec.handle && (
          <button
            type="button"
            className="utility"
            disabled={!controller.ready}
            onClick={() =>
              controller.update({
                dragX: spec.handle!.x,
                dragY: spec.handle!.y,
              })
            }
          >
            点を戻す
          </button>
        )}
      </div>
      <div ref={controller.area}>
        {spec.type === 'scene3d' ? (
          <SpatialView
            spec={spec}
            vars={vars}
            controller={controller}
            title={title}
          />
        ) : (
          <div className="scene-plane">
            <svg
              className="genui-scene"
              viewBox="0 0 320 180"
              role="img"
              aria-label={title}
            >
              {layers.map((l, i) => {
                if (!l) return null
                const { x, y, color } = l
                switch (l.kind) {
                  case 'circle':
                    return (
                      <circle key={i} cx={x} cy={y} r={l.radius} fill={color} />
                    )
                  case 'rect':
                    return (
                      <rect
                        key={i}
                        x={x}
                        y={y}
                        width={l.width}
                        height={l.height}
                        rx={l.corner}
                        fill={color}
                      />
                    )
                  case 'text':
                    return (
                      <text
                        key={i}
                        x={x}
                        y={y}
                        fill={color}
                        textAnchor={l.align}
                        dominantBaseline="central"
                        fontSize={l.size}
                      >
                        {l.text}
                      </text>
                    )
                  case 'line': {
                    const dx = l.x2 - x,
                      dy = l.y2 - y
                    const angle = (Math.atan2(dy, dx) * 180) / Math.PI
                    return (
                      <g
                        key={i}
                        stroke={color}
                        strokeWidth={l.stroke}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        fill="none"
                      >
                        <line x1={x} y1={y} x2={l.x2} y2={l.y2} />
                        {l.arrow && (dx || dy) !== 0 && (
                          <polyline
                            transform={`translate(${l.x2} ${l.y2}) rotate(${angle})`}
                            points="-7,-5 0,0 -7,5"
                          />
                        )}
                      </g>
                    )
                  }
                }
              })}
            </svg>
            {spec.handle && (
              <Handle spec={spec.handle} controller={controller} />
            )}
          </div>
        )}
        {spec.type === 'scene' && controller.controls}
      </div>
      <p className="genui-desc">{spec.description}</p>
      <span
        className="sr-only"
        aria-live={controller.playing ? 'off' : 'polite'}
        role="status"
      >
        {summary}
      </span>
    </section>
  )
}
