import { evalGate, formatBinary, signedValue } from '../binary-math'
import type { ReactNode } from 'react'

export function Hint({
  children,
  label = 'ヒント',
}: {
  children: ReactNode
  label?: string
}) {
  return (
    <details className="lab-hint">
      <summary>{label}</summary>
      <div>{children}</div>
    </details>
  )
}

type Item = { label: string; value: number }
export function BarChart({
  items,
  unit = '',
  max: ceiling = 0,
}: {
  items: Item[]
  unit?: string
  max?: number
}) {
  if (
    !items.length ||
    !Number.isFinite(ceiling) ||
    ceiling < 0 ||
    items.some((i) => !Number.isFinite(i.value) || i.value < 0)
  )
    return <p>比較する値には0以上の数を指定してください。</p>
  const max = items.reduce((n, i) => Math.max(n, i.value), ceiling)
  return (
    <dl className="lab-bars">
      {items.map(({ label, value }, i) => (
        <div key={i}>
          <dt>{label}</dt>
          <dd>
            {value.toLocaleString('ja-JP', { maximumSignificantDigits: 10 })}
            {unit}
          </dd>
          <div className="lab-track" aria-hidden="true">
            <div style={{ width: (max ? (value / max) * 100 : 0) + '%' }} />
          </div>
        </div>
      ))}
    </dl>
  )
}

type Persist = (key: string, initial: number) => [number, (n: number) => void]
type Saved = { id?: string; initial?: number }

export function createWidgets(useLearningState: Persist) {
  function useIndex(id: string, initial: number, length: number) {
    const [raw, set] = useLearningState(id, initial)
    const index = Math.max(0, Math.min(length - 1, Math.round(raw)))
    return [index, set] as const
  }
  function StepPlayer({
    id = 'step',
    initial = 0,
    steps,
  }: Saved & { steps: { title: string; body: ReactNode }[] }) {
    const [index, set] = useIndex(id, initial, steps.length)
    const step = steps[index]
    if (!step) return <p>手順を追加してください。</p>
    return (
      <div className="lab-widget">
        <div className="lab-nav">
          <button disabled={!index} onClick={() => set(index - 1)}>
            前へ
          </button>
          <span>
            {index + 1} / {steps.length}
          </span>
          <button
            disabled={index === steps.length - 1}
            onClick={() => set(index + 1)}
          >
            次へ
          </button>
        </div>
        <div className="lab-progress" aria-hidden="true">
          {steps.map((_, i) => (
            <i key={i} data-filled={i <= index} />
          ))}
        </div>
        <div aria-live="polite" aria-atomic="true">
          <strong>{step.title}</strong>
          <div key={index}>{step.body}</div>
        </div>
      </div>
    )
  }
  function ChoiceLab({
    id = 'choice',
    initial = 0,
    label,
    options,
  }: Saved & { label: string; options: { label: string; body: ReactNode }[] }) {
    const [index, set] = useIndex(id, initial, options.length)
    return (
      <div className="lab-widget" role="group" aria-label={label}>
        <strong>{label}</strong>
        <div className="lab-options">
          {options.map((option, i) => (
            <button key={i} aria-pressed={i === index} onClick={() => set(i)}>
              {option.label}
            </button>
          ))}
        </div>
        <div aria-live="polite" key={id}>
          <div key={index}>{options[index]?.body}</div>
        </div>
      </div>
    )
  }
  function PointGraph({
    id = 'point',
    initial = 0,
    label,
    points,
    children,
  }: Saved & {
    label: string
    points: Item[]
    children?: (point: Item, index: number) => ReactNode
  }) {
    const [index, set] = useIndex(id, initial, points.length)
    if (
      points.length < 2 ||
      points.length > 100 ||
      points.some((p) => !Number.isFinite(p.value))
    )
      return <p>グラフには2〜100個の有限の数を指定してください。</p>
    const values = points.map((p) => p.value)
    const min = Math.min(0, ...values),
      max = Math.max(0, ...values)
    const x = (i: number) => 12 + (276 * i) / (points.length - 1)
    const y = (v: number) => 132 - 120 * ((v - min) / (max - min || 1))
    const selected = points[index]
    const text =
      selected.label +
      '：' +
      selected.value.toLocaleString('ja-JP', { maximumSignificantDigits: 10 })
    return (
      <div className="lab-widget">
        <strong>{label}</strong>
        <output className="lab-value">{text}</output>
        <svg
          viewBox="0 0 300 144"
          role="img"
          aria-label={label + '、' + text}
          onClick={(e) => {
            const box = e.currentTarget.getBoundingClientRect()
            const ratio =
              (((e.clientX - box.left) / box.width) * 300 - 12) / 276
            set(
              Math.round(Math.max(0, Math.min(1, ratio)) * (points.length - 1)),
            )
          }}
        >
          {[0, 1, 2, 3, 4].map((i) => (
            <path
              key={i}
              d={'M12 ' + (12 + i * 30) + 'h276'}
              stroke="currentColor"
              opacity=".12"
            />
          ))}
          <path
            d={'M12 ' + y(0) + 'h276'}
            stroke="currentColor"
            opacity=".55"
          />
          <polyline
            points={points.map((p, i) => x(i) + ',' + y(p.value)).join(' ')}
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          {points.length <= 30 &&
            points.map((p, i) => (
              <circle
                key={i}
                cx={x(i)}
                cy={y(p.value)}
                r="3"
                fill="currentColor"
              />
            ))}
          <path
            d={'M' + x(index) + ' 12v120'}
            stroke="currentColor"
            strokeDasharray="3 4"
          />
          <circle
            cx={x(index)}
            cy={y(selected.value)}
            r="7"
            stroke="Canvas"
            strokeWidth="3"
            fill="currentColor"
          />
        </svg>
        <div className="lab-ends">
          <span>{points[0].label}</span>
          <span>{points[points.length - 1].label}</span>
        </div>
        <input
          type="range"
          min={0}
          max={points.length - 1}
          value={index}
          aria-label={label}
          aria-valuetext={text}
          onChange={(e) => set(e.currentTarget.valueAsNumber)}
        />
        {children?.(selected, index)}
      </div>
    )
  }
  function BitLab({
    id = 'bits',
    initial = 0,
    width = 8,
    signed = false,
  }: Saved & { width?: 4 | 8 | 16; signed?: boolean }) {
    const [raw, save] = useLearningState(id, initial)
    const mask = (1 << width) - 1
    const value = raw & mask
    return (
      <div className="lab-widget">
        <div className="lab-bits" role="group" aria-label="ビット列">
          {Array.from({ length: width }, (_, i) => {
            const bit = width - i - 1
            const weight = 1 << bit
            const on = Boolean(value & weight)
            return (
              <button
                key={bit}
                aria-label={
                  '重み' + (signed && bit === width - 1 ? -weight : weight)
                }
                aria-pressed={on}
                onClick={() => save(value ^ weight)}
              >
                {Number(on)}
              </button>
            )
          })}
        </div>
        <output aria-live="polite">
          2進数 {formatBinary(value, width)}
          <br />
          10進数 {signed ? signedValue(value, width) : value} ・ 16進数{' '}
          {value
            .toString(16)
            .toUpperCase()
            .padStart(width / 4, '0')}
        </output>
        <div className="lab-options">
          <button onClick={() => save((value << 1) & mask)}>左シフト</button>
          <button onClick={() => save(value >>> 1)}>右シフト</button>
          <button onClick={() => save(~value & mask)}>反転</button>
          <button onClick={() => save(initial & mask)}>初期値</button>
        </div>
      </div>
    )
  }

  function LogicGate({
    op,
    id = 'gate',
    initial = 0,
  }: Saved & { op: Parameters<typeof evalGate>[0] }) {
    const [mask, set] = useLearningState(id, initial)
    const labels = op === 'NOT' ? ['A'] : ['A', 'B']
    const inputs = labels.map((_, i) => !!(mask & (1 << i)))
    return (
      <div className="lab-widget">
        <div className="lab-options">
          {labels.map((name, i) => (
            <button
              key={name}
              aria-pressed={inputs[i]}
              onClick={() => set(mask ^ (1 << i))}
            >
              {name} = {Number(inputs[i])}
            </button>
          ))}
        </div>
        <output className="lab-value" aria-live="polite">
          {op} の出力：{Number(evalGate(op, inputs))}
        </output>
      </div>
    )
  }
  return {
    PointGraph,
    StepPlayer,
    ChoiceLab,
    BarChart,
    Hint,
    BitLab,
    LogicGate,
  }
}
