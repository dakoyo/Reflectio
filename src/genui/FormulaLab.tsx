import { useMemo } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { RotateCcw, SlidersHorizontal } from 'lucide-react'
import type { FormulaSpec } from '../rpf/schema'
import { db } from '../storage/db'
import { run } from '../ui/common'
import { defaultValues, hydrateValues } from './formula-state'
import {
  evaluateExpression,
  formatNumber,
  parseExpression,
  type ExprNode,
} from './expr'

interface Props {
  packageId: string
  stageId: string
  src: string
  instance: number
  title: string
  spec: FormulaSpec
  accent: string
}

const PALETTE = ['#2e694d', '#2b5f8a', '#b86826', '#7b4b94', '#a23932']

function safeParse(source: string): ExprNode | null {
  try {
    return parseExpression(source)
  } catch {
    return null
  }
}

export function FormulaLab({
  packageId,
  stageId,
  src,
  instance,
  title,
  spec,
  accent,
}: Props) {
  const key: [string, string, string, number] = [
    packageId,
    stageId,
    src,
    instance,
  ]
  const record = useLiveQuery(
    async () => (await db.components.get(key)) ?? null,
    [packageId, stageId, src, instance],
  )

  const vars = useMemo(
    () => hydrateValues(spec, record?.state),
    [spec, record?.state],
  )

  const compiled = useMemo(() => {
    const metrics = spec.metrics.map((m) => ({
      ...m,
      ast: safeParse(m.expr),
    }))
    const chart = !spec.chart
      ? null
      : spec.chart.kind === 'function'
        ? {
            ...spec.chart,
            markerAst: spec.chart.markerXExpr
              ? safeParse(spec.chart.markerXExpr)
              : null,
            series: spec.chart.series.map((s) => ({
              ...s,
              ast: safeParse(s.expr),
            })),
          }
        : {
            ...spec.chart,
            maxAst: spec.chart.maxExpr ? safeParse(spec.chart.maxExpr) : null,
            items: spec.chart.items.map((item) => ({
              ...item,
              ast: safeParse(item.expr),
            })),
          }
    return { metrics, chart }
  }, [spec])

  const persist = (update?: { id: string; value: number }) =>
    run(() => db.transaction('rw', db.components, async () => {
      const current = await db.components.get(key)
      const nextVars = update
        ? { ...hydrateValues(spec, current?.state), [update.id]: update.value }
        : defaultValues(spec)
      const state = Object.fromEntries(spec.controls.map(control => [
        control.id, control.kind === 'toggle' ? nextVars[control.id] !== 0 : nextVars[control.id],
      ]))
      await db.components.put({ packageId, stageId, src, instance, value: 0, state })
    }))

  const updateVar = (id: string, value: number) => persist({ id, value })

  const seriesPalette = [accent, ...PALETTE.slice(1)]

  return (
    <section className="genui-card" aria-label={title}>
      <div className="genui-head">
        <h3>
          <SlidersHorizontal size={17} aria-hidden="true" />
          {title}
        </h3>
        <button
          type="button"
          className="utility"
          onClick={() => persist()}
        >
          <RotateCcw size={14} aria-hidden="true" />
          初期値
        </button>
      </div>
      <p className="genui-desc">{spec.description}</p>

      <div className="genui-controls">
        {spec.controls.map((control) => {
          const val = vars[control.id]
          if (control.kind === 'slider') {
            return (
              <label key={control.id} className="genui-slider">
                <span className="genui-slider-head">
                  <span>{control.label}</span>
                  <strong className="mono">
                    {formatNumber(val)}
                    {control.unit ? ` ${control.unit}` : ''}
                  </strong>
                </span>
                <input
                  type="range"
                  min={control.min}
                  max={control.max}
                  step={control.step}
                  value={val}
                  onChange={(e) => updateVar(control.id, Number(e.target.value))}
                />
                <span className="genui-slider-bounds">
                  <span>{formatNumber(control.min)}</span>
                  <span>{formatNumber(control.max)}</span>
                </span>
              </label>
            )
          }
          if (control.kind === 'toggle') {
            const on = val !== 0
            return (
              <div key={control.id} className="genui-toggle-row">
                <span>{control.label}</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={on}
                  className={on ? 'genui-toggle-btn on' : 'genui-toggle-btn'}
                  onClick={() => updateVar(control.id, on ? 0 : 1)}
                >
                  {on ? (control.onLabel ?? 'ON') : (control.offLabel ?? 'OFF')}
                </button>
              </div>
            )
          }
          return (
            <div key={control.id} className="genui-choice-row">
              <span>{control.label}</span>
              <div className="genui-seg" role="group" aria-label={control.label}>
                {control.options.map((opt) => (
                  <button
                    key={opt.label}
                    type="button"
                    aria-pressed={val === opt.value}
                    onClick={() => updateVar(control.id, opt.value)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          )
        })}
      </div>

      <div className="genui-metrics" aria-live="polite">
        {compiled.metrics.map((metric) => {
          const result = metric.ast
            ? evaluateExpression(metric.ast, vars)
            : Number.NaN
          return (
            <div
              key={metric.label}
              className={
                metric.highlight ? 'genui-metric highlight' : 'genui-metric'
              }
            >
              <span>{metric.label}</span>
              <output className="mono">
                {formatNumber(result, metric.decimals)}
                {metric.unit ? <small> {metric.unit}</small> : null}
              </output>
              {metric.formulaText && (
                <small className="genui-metric-sub">{metric.formulaText}</small>
              )}
            </div>
          )
        })}
      </div>

      {compiled.chart?.kind === 'function' && (
        <FunctionChart
          chart={compiled.chart}
          vars={vars}
          palette={seriesPalette}
        />
      )}
      {compiled.chart?.kind === 'bars' && (
        <BarChart chart={compiled.chart} vars={vars} palette={seriesPalette} />
      )}
    </section>
  )
}

function FunctionChart({
  chart,
  vars,
  palette,
}: {
  chart: {
    xVar?: string
    xLabel: string
    yLabel?: string
    xMin: number
    xMax: number
    yMin?: number
    yMax?: number
    markerAst: ExprNode | null
    series: { label: string; color?: string; ast: ExprNode | null }[]
  }
  vars: Record<string, number>
  palette: string[]
}) {
  const xVar = chart.xVar ?? 'x'
  const samples = 72
  const xs = Array.from(
    { length: samples + 1 },
    (_, i) => chart.xMin + ((chart.xMax - chart.xMin) * i) / samples,
  )

  const plotted = chart.series.map((s, idx) => {
    const color = s.color ?? palette[idx % palette.length]
    const points = xs.map((x) => {
      const y = s.ast ? evaluateExpression(s.ast, { ...vars, [xVar]: x }) : NaN
      return { x, y }
    })
    return { label: s.label, color, points, ast: s.ast }
  })

  const finiteYs = plotted.flatMap((s) =>
    s.points.map((p) => p.y).filter(Number.isFinite),
  )
  let yMin = chart.yMin ?? (finiteYs.length ? Math.min(...finiteYs) : 0)
  let yMax = chart.yMax ?? (finiteYs.length ? Math.max(...finiteYs) : 1)
  if (yMin === yMax) {
    yMin -= 1
    yMax += 1
  } else if (chart.yMin === undefined && chart.yMax === undefined) {
    const pad = (yMax - yMin) * 0.08
    yMin = yMin >= 0 ? Math.max(0, yMin - pad) : yMin - pad
    yMax += pad
  }

  const width = 560
  const height = 240
  const left = 54
  const right = 18
  const top = 16
  const bottom = 38
  const plotW = width - left - right
  const plotH = height - top - bottom

  const toX = (x: number) =>
    left + ((x - chart.xMin) / (chart.xMax - chart.xMin)) * plotW
  const toY = (y: number) => {
    const clamped = Math.min(Math.max(y, yMin), yMax)
    return top + plotH - ((clamped - yMin) / (yMax - yMin)) * plotH
  }

  const markerX = chart.markerAst
    ? evaluateExpression(chart.markerAst, vars)
    : Number.NaN
  const showMarker =
    Number.isFinite(markerX) &&
    markerX >= chart.xMin &&
    markerX <= chart.xMax

  const yTicks = [0, 0.5, 1].map((t) => yMin + (yMax - yMin) * t)
  const xTicks = [0, 0.5, 1].map((t) => chart.xMin + (chart.xMax - chart.xMin) * t)

  return (
    <div className="genui-chart">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={`${chart.xLabel}${chart.yLabel ? `と${chart.yLabel}` : ''}のグラフ`}
      >
        {yTicks.map((tick, i) => {
          const y = toY(tick)
          return (
            <g key={i}>
              <line
                x1={left}
                x2={width - right}
                y1={y}
                y2={y}
                className="genui-grid-line"
              />
              <text
                x={left - 8}
                y={y + 4}
                textAnchor="end"
                className="genui-axis-text"
              >
                {formatNumber(tick, Math.abs(yMax - yMin) < 5 ? 2 : 0)}
              </text>
            </g>
          )
        })}
        {xTicks.map((tick, i) => {
          const x = toX(tick)
          return (
            <text
              key={i}
              x={x}
              y={height - 18}
              textAnchor={i === 0 ? 'start' : i === 2 ? 'end' : 'middle'}
              className="genui-axis-text"
            >
              {formatNumber(tick, Math.abs(chart.xMax - chart.xMin) < 5 ? 2 : 0)}
            </text>
          )
        })}
        <text
          x={left + plotW / 2}
          y={height - 3}
          textAnchor="middle"
          className="genui-axis-label"
        >
          {chart.xLabel}
        </text>
        {chart.yLabel && (
          <text
            x={14}
            y={top + plotH / 2}
            textAnchor="middle"
            transform={`rotate(-90 14 ${top + plotH / 2})`}
            className="genui-axis-label"
          >
            {chart.yLabel}
          </text>
        )}

        {showMarker && (
          <line
            x1={toX(markerX)}
            x2={toX(markerX)}
            y1={top}
            y2={top + plotH}
            className="genui-marker-line"
          />
        )}

        {plotted.map((series) => {
          const segments: string[] = []
          let current: string[] = []
          for (const p of series.points) {
            if (Number.isFinite(p.y)) {
              current.push(`${toX(p.x).toFixed(1)},${toY(p.y).toFixed(1)}`)
            } else if (current.length) {
              if (current.length > 1) segments.push(current.join(' '))
              current = []
            }
          }
          if (current.length > 1) segments.push(current.join(' '))

          const markerY =
            showMarker && series.ast
              ? evaluateExpression(series.ast, { ...vars, [xVar]: markerX })
              : NaN

          return (
            <g key={series.label}>
              {segments.map((pts, i) => (
                <polyline
                  key={i}
                  fill="none"
                  stroke={series.color}
                  strokeWidth={2.5}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  points={pts}
                />
              ))}
              {showMarker && Number.isFinite(markerY) && (
                <circle
                  cx={toX(markerX)}
                  cy={toY(markerY)}
                  r={5}
                  fill={series.color}
                  stroke="var(--paper)"
                  strokeWidth={2}
                />
              )}
            </g>
          )
        })}
      </svg>
      <ul className="genui-legend">
        {plotted.map((series) => {
          const markerY =
            showMarker && series.ast
              ? evaluateExpression(series.ast, { ...vars, [xVar]: markerX })
              : NaN
          return (
            <li key={series.label}>
              <span
                className="genui-swatch"
                style={{ background: series.color }}
                aria-hidden="true"
              />
              <span>{series.label}</span>
              {showMarker && Number.isFinite(markerY) && (
                <strong className="mono">{formatNumber(markerY, 2)}</strong>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function BarChart({
  chart,
  vars,
  palette,
}: {
  chart: {
    yLabel?: string
    maxAst: ExprNode | null
    items: {
      label: string
      unit?: string
      decimals?: number
      color?: string
      ast: ExprNode | null
    }[]
  }
  vars: Record<string, number>
  palette: string[]
}) {
  const rows = chart.items.map((item, idx) => ({
    ...item,
    color: item.color ?? palette[idx % palette.length],
    value: item.ast ? evaluateExpression(item.ast, vars) : NaN,
  }))
  const explicitMax = chart.maxAst
    ? evaluateExpression(chart.maxAst, vars)
    : NaN
  const computedMax = Math.max(
    0,
    ...rows.map((r) => (Number.isFinite(r.value) ? Math.abs(r.value) : 0)),
  )
  const scaleMax =
    Number.isFinite(explicitMax) && explicitMax > 0
      ? explicitMax
      : computedMax || 1

  return (
    <div className="genui-bars" aria-label={chart.yLabel ?? '比較グラフ'}>
      {chart.yLabel && <p className="genui-bars-title">{chart.yLabel}</p>}
      {rows.map((row) => {
        const pct = Number.isFinite(row.value)
          ? Math.min(100, Math.max(0, (Math.abs(row.value) / scaleMax) * 100))
          : 0
        return (
          <div key={row.label} className="genui-bar-row">
            <div className="genui-bar-meta">
              <span>{row.label}</span>
              <strong className="mono">
                {formatNumber(row.value, row.decimals)}
                {row.unit ? ` ${row.unit}` : ''}
              </strong>
            </div>
            <div className="genui-bar-track" aria-hidden="true">
              <div
                className="genui-bar-fill"
                style={{ width: `${pct}%`, background: row.color }}
              />
            </div>
          </div>
        )
      })}
    </div>
  )
}
