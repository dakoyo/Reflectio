import {formatBinary,signedValue} from './binary-math'
import { useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Binary, RotateCcw } from 'lucide-react'
import type { BitsSpec } from '../rpf/schema'
import { db } from '../storage/db'
import { run } from '../ui/common'

interface Props {
  packageId: string
  stageId: string
  src: string
  instance: number
  title: string
  spec: BitsSpec
}

export function MultiBitBoard({
  packageId,
  stageId,
  src,
  instance,
  title,
  spec,
}: Props) {
  const mask = (1 << spec.width) - 1
  const key: [string, string, string, number] = [
    packageId,
    stageId,
    src,
    instance,
  ]
  const stored = useLiveQuery(
    async () => (await db.components.get(key))?.value ?? spec.initial,
    [packageId, stageId, src, instance, spec.initial],
  )
  const [signed, setSigned] = useState(spec.signed ?? false)

  const value = (stored ?? spec.initial) & mask
  const indices = Array.from(
    { length: spec.width },
    (_, i) => spec.width - 1 - i,
  )

  const save = (next: number) =>
    run(async () => {
      await db.components.put({
        packageId,
        stageId,
        src,
        instance,
        value: next & mask,
      })
    })

  const nibbles: number[][] = []
  for (let i = 0; i < indices.length; i += 4)
    nibbles.push(indices.slice(i, i + 4))

  const decimal = signed ? signedValue(value, spec.width) : value
  const hexWidth = spec.width / 4

  return (
    <section className="genui-card" aria-label={title}>
      <div className="genui-head">
        <h3>
          <Binary size={17} aria-hidden="true" />
          {title}
        </h3>
        {spec.allowSignedToggle !== false && (
          <div className="genui-seg" role="group" aria-label="表現形式">
            <button
              type="button"
              aria-pressed={!signed}
              onClick={() => setSigned(false)}
            >
              符号なし
            </button>
            <button
              type="button"
              aria-pressed={signed}
              onClick={() => setSigned(true)}
            >
              2の補数
            </button>
          </div>
        )}
      </div>
      <p className="genui-desc">{spec.description}</p>

      <div className="genui-bit-groups" role="group" aria-label="ビット列">
        {nibbles.map((group, gIndex) => (
          <div key={gIndex} className="genui-nibble">
            {group.map((bitPos) => {
              const weight = 1 << bitPos
              const on = Boolean(value & weight)
              const isSign = signed && bitPos === spec.width - 1
              return (
                <div key={bitPos} className="genui-bit-cell">
                  <span className={isSign ? 'genui-bit-sign' : undefined}>
                    {isSign ? `-${weight}` : weight}
                  </span>
                  <button
                    type="button"
                    className={on ? 'genui-bit-btn active' : 'genui-bit-btn'}
                    aria-label={`${bitPos}ビット目（重み${isSign ? -weight : weight}）`}
                    aria-pressed={on}
                    disabled={stored === undefined}
                    onClick={() => save(value ^ weight)}
                  >
                    {on ? 1 : 0}
                  </button>
                </div>
              )
            })}
          </div>
        ))}
      </div>

      <div className="genui-metrics" aria-live="polite">
        <div className="genui-metric highlight">
          <span>10進数{signed ? '（符号付き）' : ''}</span>
          <output>{decimal}</output>
        </div>
        <div className="genui-metric">
          <span>2進数（{spec.width}ビット）</span>
          <output className="mono">{formatBinary(value, spec.width)}</output>
        </div>
        {spec.showHex !== false && (
          <div className="genui-metric">
            <span>16進数</span>
            <output className="mono">
              0x{value.toString(16).toUpperCase().padStart(hexWidth, '0')}
            </output>
          </div>
        )}
        {spec.showOctal && (
          <div className="genui-metric">
            <span>8進数</span>
            <output className="mono">0o{value.toString(8)}</output>
          </div>
        )}
      </div>

      {spec.showOps !== false && (
        <div className="genui-toolbar" aria-label="ビット演算">
          <button
            type="button"
            className="utility"
            onClick={() => save((value << 1) & mask)}
          >
            左シフト &lt;&lt;1
          </button>
          <button
            type="button"
            className="utility"
            onClick={() => save(value >>> 1)}
          >
            右シフト &gt;&gt;1
          </button>
          <button
            type="button"
            className="utility"
            onClick={() => save(~value & mask)}
          >
            反転 NOT
          </button>
          <button
            type="button"
            className="utility"
            onClick={() => save(spec.initial)}
          >
            <RotateCcw size={14} aria-hidden="true" />
            初期値
          </button>
        </div>
      )}
    </section>
  )
}
