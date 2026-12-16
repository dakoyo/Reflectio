import { createWidgets } from './widgets'
import { useState, type ReactNode } from 'react'

export function Playground({ children }: { children: ReactNode }) {
  return <div className="playground">{children}</div>
}
export function Slider({
  label,
  min,
  max,
  value,
  onChange,
}: {
  label: string
  min: number
  max: number
  value: number
  onChange: (value: number) => void
}) {
  return (
    <label>
      {label} <output>{value}</output>
      <input
        type="range"
        aria-label={label}
        min={min}
        max={max}
        value={value}
        onChange={(event) => onChange(event.currentTarget.valueAsNumber)}
      />
    </label>
  )
}
export function BitBoard({ value }: { value: number }) {
  return (
    <div className="bits" role="img" aria-label={'2進数 ' + value.toString(2)}>
      {Array.from({ length: 8 }, (_, i) => (
        <span key={i}>{(value >> (7 - i)) & 1}</span>
      ))}
    </div>
  )
}
export function createUI(state: Record<string, number>, port: MessagePort) {
  function useLearningState(
    key: string,
    initial: number,
  ): [number, (next: number) => void] {
    const [value, setValue] = useState(() =>
      Object.hasOwn(state, key) ? state[key] : initial,
    )
    return [
      value,
      (next) => {
        setValue(next)
        state[key] = next
        port.postMessage({ key, value: next })
      },
    ]
  }
  return {
    Playground,
    Slider,
    BitBoard,
    useLearningState,
    ...createWidgets(useLearningState),
  }
}
