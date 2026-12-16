import {evalGate} from './binary-math'
import { useMemo } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Cpu } from 'lucide-react'
import type { LogicSpec } from '../rpf/schema'
import { db } from '../storage/db'
import { run } from '../ui/common'

interface Props {
  packageId: string
  stageId: string
  src: string
  instance: number
  title: string
  spec: LogicSpec
}

function evaluateCircuit(spec: LogicSpec, mask: number) {
  const values: Record<string, boolean> = {}
  spec.inputs.forEach((inp, i) => {
    values[inp.id] = Boolean(mask & (1 << i))
  })
  for (const gate of spec.gates) {
    values[gate.id] = evalGate(
      gate.op,
      gate.inputs.map((ref) => Boolean(values[ref])),
    )
  }
  return values
}

function defaultMask(spec: LogicSpec) {
  let mask = 0
  spec.inputs.forEach((inp, i) => {
    if (inp.initial) mask |= 1 << i
  })
  return mask
}

export function LogicLab({
  packageId,
  stageId,
  src,
  instance,
  title,
  spec,
}: Props) {
  const initialMask = useMemo(() => defaultMask(spec), [spec])
  const fullMask = (1 << spec.inputs.length) - 1
  const key: [string, string, string, number] = [
    packageId,
    stageId,
    src,
    instance,
  ]
  const stored = useLiveQuery(
    async () => (await db.components.get(key))?.value ?? initialMask,
    [packageId, stageId, src, instance, initialMask],
  )

  const mask = (stored ?? initialMask) & fullMask
  const values = useMemo(() => evaluateCircuit(spec, mask), [spec, mask])

  const save = (next: number) =>
    run(async () => {
      await db.components.put({
        packageId,
        stageId,
        src,
        instance,
        value: next & fullMask,
      })
    })

  // Topological layout: column 0 = inputs, columns 1..D = gates, column D+1 = outputs
  const layout = useMemo(() => {
    const colOf = new Map<string, number>()
    spec.inputs.forEach((inp) => colOf.set(inp.id, 0))
    let maxGateCol = 1
    for (const gate of spec.gates) {
      const col =
        Math.max(...gate.inputs.map((ref) => colOf.get(ref) ?? 0)) + 1
      colOf.set(gate.id, col)
      if (col > maxGateCol) maxGateCol = col
    }
    const outCol = maxGateCol + 1

    const columns: {
      id: string
      kind: 'input' | 'gate' | 'output'
      label: string
      sub?: string
      sourceId?: string
    }[][] = Array.from({ length: outCol + 1 }, () => [])

    spec.inputs.forEach((inp) =>
      columns[0].push({ id: inp.id, kind: 'input', label: inp.label }),
    )
    spec.gates.forEach((g) =>
      columns[colOf.get(g.id) ?? 1].push({
        id: g.id,
        kind: 'gate',
        label: g.op,
        sub: g.label,
      }),
    )
    spec.outputs.forEach((o) =>
      columns[outCol].push({
        id: `out:${o.id}`,
        kind: 'output',
        label: o.label,
        sourceId: o.source,
      }),
    )

    const maxRows = Math.max(...columns.map((c) => c.length), 1)
    const colW = 148
    const rowH = 62
    const padX = 20
    const padY = 22
    const nodeW = 92
    const nodeH = 38
    const width = padX * 2 + (columns.length - 1) * colW + nodeW
    const height = padY * 2 + maxRows * rowH

    const pos = new Map<string, { x: number; y: number }>()
    columns.forEach((col, cIdx) => {
      const totalH = col.length * rowH
      const startY = (height - totalH) / 2
      col.forEach((item, rIdx) => {
        pos.set(item.id, {
          x: padX + cIdx * colW,
          y: startY + rIdx * rowH + (rowH - nodeH) / 2,
        })
      })
    })

    const wires: { from: string; to: string; slot: number; total: number }[] =
      []
    for (const gate of spec.gates) {
      gate.inputs.forEach((ref, idx) => {
        wires.push({
          from: ref,
          to: gate.id,
          slot: idx,
          total: gate.inputs.length,
        })
      })
    }
    for (const out of spec.outputs) {
      wires.push({ from: out.source, to: `out:${out.id}`, slot: 0, total: 1 })
    }

    return { columns, pos, wires, width, height, nodeW, nodeH }
  }, [spec])

  const truthRows = useMemo(() => {
    if (spec.showTruthTable === false) return []
    const count = 1 << spec.inputs.length
    return Array.from({ length: count }, (_, rowMask) => {
      const evaluated = evaluateCircuit(spec, rowMask)
      return {
        rowMask,
        inputs: spec.inputs.map((_, i) => Boolean(rowMask & (1 << i))),
        outputs: spec.outputs.map((o) => Boolean(evaluated[o.source])),
      }
    })
  }, [spec])

  return (
    <section className="genui-card" aria-label={title}>
      <div className="genui-head">
        <h3>
          <Cpu size={17} aria-hidden="true" />
          {title}
        </h3>
      </div>
      <p className="genui-desc">{spec.description}</p>

      <div className="genui-logic-io">
        <div className="genui-logic-switches" role="group" aria-label="回路の入力">
          {spec.inputs.map((inp, idx) => {
            const on = Boolean(mask & (1 << idx))
            return (
              <button
                key={inp.id}
                type="button"
                className={on ? 'genui-logic-btn on' : 'genui-logic-btn'}
                aria-pressed={on}
                onClick={() => save(mask ^ (1 << idx))}
              >
                <span>{inp.label}</span>
                <strong className="mono">{on ? 1 : 0}</strong>
              </button>
            )
          })}
        </div>
        <div className="genui-logic-outputs" aria-live="polite">
          {spec.outputs.map((out) => {
            const on = Boolean(values[out.source])
            return (
              <div
                key={out.id}
                className={on ? 'genui-logic-out on' : 'genui-logic-out'}
              >
                <span>{out.label}</span>
                <output className="mono">{on ? 1 : 0}</output>
              </div>
            )
          })}
        </div>
      </div>

      <div className="genui-circuit-wrap">
        <svg
          className="genui-circuit"
          viewBox={`0 0 ${layout.width} ${layout.height}`}
          role="img"
          aria-label="論理回路の信号状態"
        >
          {layout.wires.map((wire, i) => {
            const from = layout.pos.get(wire.from)
            const to = layout.pos.get(wire.to)
            if (!from || !to) return null
            const x1 = from.x + layout.nodeW
            const y1 = from.y + layout.nodeH / 2
            const x2 = to.x
            const y2 =
              to.y + ((wire.slot + 1) / (wire.total + 1)) * layout.nodeH
            const midX = (x1 + x2) / 2
            const active = Boolean(values[wire.from])
            return (
              <path
                key={i}
                d={`M ${x1} ${y1} C ${midX} ${y1}, ${midX} ${y2}, ${x2} ${y2}`}
                className={active ? 'genui-wire on' : 'genui-wire'}
              />
            )
          })}
          {layout.columns.flat().map((node) => {
            const p = layout.pos.get(node.id)
            if (!p) return null
            const active =
              node.kind === 'output'
                ? Boolean(values[node.sourceId ?? ''])
                : Boolean(values[node.id])
            return (
              <g
                key={node.id}
                transform={`translate(${p.x}, ${p.y})`}
                className={
                  active
                    ? `genui-gate ${node.kind} on`
                    : `genui-gate ${node.kind}`
                }
              >
                <rect
                  width={layout.nodeW}
                  height={layout.nodeH}
                  rx={node.kind === 'gate' ? 8 : 19}
                />
                <text
                  x={layout.nodeW / 2}
                  y={node.sub ? 16 : layout.nodeH / 2 + 5}
                  textAnchor="middle"
                  className="genui-gate-label"
                >
                  {node.label}
                  {node.kind !== 'gate' ? `: ${active ? 1 : 0}` : ''}
                </text>
                {node.sub && (
                  <text
                    x={layout.nodeW / 2}
                    y={31}
                    textAnchor="middle"
                    className="genui-gate-sub"
                  >
                    {node.sub}
                  </text>
                )}
              </g>
            )
          })}
        </svg>
      </div>

      {truthRows.length > 0 && (
        <div className="table-wrap">
          <table className="genui-truth" aria-label="真理値表">
            <thead>
              <tr>
                {spec.inputs.map((inp) => (
                  <th key={inp.id}>{inp.label}</th>
                ))}
                {spec.outputs.map((out) => (
                  <th key={out.id} className="out-col">
                    {out.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {truthRows.map((row) => {
                const current = row.rowMask === mask
                return (
                  <tr
                    key={row.rowMask}
                    className={current ? 'current' : undefined}
                    onClick={() => save(row.rowMask)}
                  >
                    {row.inputs.map((v, idx) => (
                      <td key={idx} className="mono">
                        {v ? 1 : 0}
                      </td>
                    ))}
                    {row.outputs.map((v, idx) => (
                      <td
                        key={idx}
                        className={v ? 'mono out-col on' : 'mono out-col'}
                      >
                        {v ? 1 : 0}
                      </td>
                    ))}
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
