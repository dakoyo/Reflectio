import { useEffect, useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import {
  ChevronLeft,
  ChevronRight,
  ListOrdered,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react'
import type { StepperSpec } from '../rpf/schema'
import type { LinkSource } from '../rpf/links'
import { evaluateExpression, formatNumber, parseExpression } from './expr'
import { stepIndex, useLinkedValues } from './useLinkedValues'
import { db } from '../storage/db'
import { run } from '../ui/common'

interface Props {
  packageId: string
  stageId: string
  src: string
  instance: number
  title: string
  spec: StepperSpec
  linkedSource?: LinkSource
}

export function StepperView({
  packageId,
  stageId,
  src,
  instance,
  title,
  spec,
  linkedSource,
}: Props) {
  const key: [string, string, string, number] = [
    packageId,
    stageId,
    src,
    instance,
  ]
  const stored = useLiveQuery(
    async () => (await db.components.get(key))?.value ?? 0,
    [packageId, stageId, src, instance],
  )
  const [playing, setPlaying] = useState(false)

  const maxIndex = spec.steps.length - 1
  const index = stepIndex(spec, stored)
  const step = spec.steps[index]
  const values = useLinkedValues(packageId, stageId, linkedSource)
  const variables = useMemo(
    () =>
      step.variables?.map((v) =>
        'expr' in v ? { ...v, ast: parseExpression(v.expr) } : v,
      ),
    [step],
  )

  const setIndex = (next: number) => {
    run(async () => {
      await db.components.put({
        packageId,
        stageId,
        src,
        instance,
        value: stepIndex(spec, next),
      })
    })
  }

  useEffect(() => {
    if (!playing || index >= maxIndex) return
    const pause = () => setPlaying(false)
    document.addEventListener('visibilitychange', pause)
    const timer = window.setTimeout(() => {
      if (index + 1 === maxIndex) setPlaying(false)
      setIndex(index + 1)
    }, 1400)
    return () => {
      document.removeEventListener('visibilitychange', pause)
      window.clearTimeout(timer)
    }
  }, [playing, index, maxIndex])

  const highlightedLines = new Set(step.highlightLines ?? [])
  const highlightedCells = new Set(step.array?.highlights ?? [])
  const sortedCells = new Set(step.array?.sorted ?? [])
  const activeNodes = new Set(step.activeNodes ?? [])
  const activeEdges = new Set(step.activeEdges ?? [])

  return (
    <section className="genui-card" aria-label={title}>
      <div className="genui-head">
        <h3>
          <ListOrdered size={17} aria-hidden="true" />
          {title}
        </h3>
        <span className="genui-badge mono">
          {index + 1} / {spec.steps.length}
        </span>
      </div>
      <p className="genui-desc">{spec.description}</p>

      <progress
        className="genui-progress"
        aria-label="ステップの進捗"
        max={spec.steps.length}
        value={index + 1}
      />

      <div className="genui-step-banner" aria-live="polite">
        <strong>{step.title}</strong>
        <p>{step.explanation}</p>
      </div>

      {spec.code && (
        <div className="genui-code" role="region" aria-label="コードのトレース">
          {spec.code.map((line, i) => {
            const lineNo = i + 1
            const active = highlightedLines.has(lineNo)
            return (
              <div
                key={lineNo}
                className={
                  active ? 'genui-code-line active' : 'genui-code-line'
                }
              >
                <span className="genui-code-no" aria-hidden="true">
                  {active ? '▶' : lineNo}
                </span>
                <code>{line || ' '}</code>
              </div>
            )
          })}
        </div>
      )}

      {step.array && (
        <div className="genui-array-wrap">
          {step.array.label && (
            <p className="genui-subhead">{step.array.label}</p>
          )}
          <div className="genui-array" role="list" aria-label="配列の状態">
            {step.array.values.map((val, cellIdx) => {
              const pointers = (step.array?.pointers ?? []).filter(
                (p) => p.index === cellIdx,
              )
              const cls = [
                'genui-array-cell',
                highlightedCells.has(cellIdx) ? 'highlight' : '',
                sortedCells.has(cellIdx) ? 'sorted' : '',
              ]
                .filter(Boolean)
                .join(' ')
              return (
                <div key={cellIdx} className={cls} role="listitem">
                  <span className="genui-cell-idx">{cellIdx}</span>
                  <strong className="mono">{String(val)}</strong>
                  <span className="genui-cell-ptrs">
                    {pointers.map((p) => (
                      <em key={p.label}>{p.label}</em>
                    ))}
                  </span>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {variables && variables.length > 0 && (
        <div
          className="genui-vars"
          role="group"
          aria-label="変数の値"
          aria-live="polite"
        >
          {variables.map((v) => (
            <div
              key={v.name}
              className={v.changed ? 'genui-var changed' : 'genui-var'}
            >
              <span>{v.name}</span>
              <strong className="mono">
                {'value' in v ? (
                  v.value
                ) : (
                  <>
                    {values
                      ? formatNumber(
                          evaluateExpression(v.ast, values),
                          v.decimals,
                        )
                      : '—'}
                    {v.unit && ` ${v.unit}`}
                  </>
                )}
              </strong>
            </div>
          ))}
        </div>
      )}

      {spec.diagram && (
        <div className="genui-mini-flow" aria-label="状態の遷移">
          <div className="genui-flow-nodes">
            {spec.diagram.nodes.map((node) => (
              <div
                key={node.id}
                className={
                  activeNodes.has(node.id)
                    ? 'genui-flow-node active'
                    : 'genui-flow-node'
                }
              >
                <strong>{node.label}</strong>
                {node.sublabel && <small>{node.sublabel}</small>}
              </div>
            ))}
          </div>
          {spec.diagram.edges.length > 0 && (
            <ul className="genui-edge-list">
              {spec.diagram.edges.map((edge, idx) => {
                const from =
                  spec.diagram?.nodes.find((n) => n.id === edge.from)?.label ??
                  edge.from
                const to =
                  spec.diagram?.nodes.find((n) => n.id === edge.to)?.label ??
                  edge.to
                return (
                  <li
                    key={`${edge.from}-${edge.to}-${idx}`}
                    className={activeEdges.has(idx) ? 'active' : undefined}
                  >
                    <span>
                      {from} → {to}
                    </span>
                    {edge.label && <small>{edge.label}</small>}
                  </li>
                )
              })}
            </ul>
          )}
        </div>
      )}

      <div className="genui-toolbar genui-step-controls">
        <button
          type="button"
          className="utility"
          disabled={index === 0}
          onClick={() => {
            setPlaying(false)
            setIndex(0)
          }}
        >
          <RotateCcw size={15} aria-hidden="true" />
          最初
        </button>
        <button
          type="button"
          className="utility"
          disabled={index === 0}
          onClick={() => {
            setPlaying(false)
            setIndex(index - 1)
          }}
        >
          <ChevronLeft size={16} aria-hidden="true" />
          前へ
        </button>
        <button
          type="button"
          className="utility"
          disabled={stored === undefined}
          onClick={() => {
            if (!playing && index >= maxIndex) setIndex(0)
            setPlaying((p) => !p)
          }}
        >
          {playing ? (
            <>
              <Pause size={15} aria-hidden="true" />
              停止
            </>
          ) : (
            <>
              <Play size={15} aria-hidden="true" />
              再生
            </>
          )}
        </button>
        <button
          type="button"
          className="primary"
          disabled={stored === undefined || index >= maxIndex}
          onClick={() => {
            setPlaying(false)
            setIndex(index + 1)
          }}
        >
          次へ
          <ChevronRight size={16} aria-hidden="true" />
        </button>
      </div>
    </section>
  )
}
