import { useMemo } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowRight, CircleCheck, Network } from 'lucide-react'
import type { DiagramSpec } from '../rpf/schema'
import { db } from '../storage/db'
import { run } from '../ui/common'
import { evaluateExpression, parseExpression } from './expr'
import type { LinkSource } from '../rpf/links'
import { useLinkedValues } from './useLinkedValues'

interface Props {
  packageId: string
  stageId: string
  src: string
  instance: number
  title: string
  spec: DiagramSpec
  linkedSource?: LinkSource
}

export function DiagramView({
  packageId,
  stageId,
  src,
  instance,
  title,
  spec,
  linkedSource,
}: Props) {
  const defaultIndex = useMemo(() => {
    if (!spec.initialNode) return 0
    const idx = spec.nodes.findIndex((n) => n.id === spec.initialNode)
    return idx >= 0 ? idx : 0
  }, [spec])

  const key: [string, string, string, number] = [
    packageId,
    stageId,
    src,
    instance,
  ]
  const stored = useLiveQuery(
    async () => (await db.components.get(key))?.value ?? null,
    [packageId, stageId, src, instance],
  )

  const values = useLinkedValues(packageId, stageId, linkedSource)
  const followsStep = linkedSource?.spec.type === 'stepper'
  const joined = followsStep && linkedSource.instance === instance - 1
  const matchLabel = followsStep ? '現在のステップ' : '条件に一致'
  const rules = useMemo(
    () =>
      spec.highlightFrom?.rules.map((rule) => ({
        condition: parseExpression(rule.when),
        nodes: rule.nodes,
      })) ?? [],
    [spec.highlightFrom],
  )
  const highlighted = new Set<string>()
  if (values) {
    for (const rule of rules) {
      const result = evaluateExpression(rule.condition, values)
      if (Number.isFinite(result) && result !== 0) {
        for (const node of rule.nodes) highlighted.add(node)
      }
    }
  }
  const highlightedNames = spec.nodes
    .filter((node) => highlighted.has(node.id))
    .map((node) => node.label)

  const current = followsStep
    ? spec.nodes.findIndex((n) => highlighted.has(n.id))
    : -1
  const selectedIndex =
    stored != null && stored >= 0 && stored < spec.nodes.length
      ? stored
      : current >= 0
        ? current
        : defaultIndex
  const selected = spec.nodes[selectedIndex]
  const edges = spec.edges ?? []

  const selectIndex = (idx: number) =>
    run(async () => {
      await db.components.put({
        packageId,
        stageId,
        src,
        instance,
        value: idx,
      })
    })

  const relatedIds = useMemo(() => {
    const set = new Set<string>()
    for (const edge of edges) {
      if (edge.from === selected.id) set.add(edge.to)
      if (edge.to === selected.id) set.add(edge.from)
    }
    return set
  }, [edges, selected.id])

  const outgoing = edges.filter((e) => e.from === selected.id)
  const incoming = edges.filter((e) => e.to === selected.id)
  const byId = useMemo(
    () => new Map(spec.nodes.map((n, idx) => [n.id, { node: n, idx }])),
    [spec.nodes],
  )

  return (
    <section
      className={followsStep ? 'genui-card genui-step-map' : 'genui-card'}
      data-joined={joined || undefined}
      aria-label={title}
    >
      <div className="genui-head">
        <h3>
          <Network size={17} aria-hidden="true" />
          {title}
        </h3>
      </div>
      <p className="genui-desc">{spec.description}</p>
      {linkedSource && (
        <p className="sr-only" role="status">
          {values &&
            (highlightedNames.length
              ? `${matchLabel}: ${highlightedNames.join('、')}`
              : '条件に一致する要素はありません。')}
        </p>
      )}

      <div
        className={`genui-diagram layout-${spec.layout}`}
        role="group"
        aria-label="構成図の要素"
      >
        {spec.nodes.map((node, idx) => {
          const matches = highlighted.has(node.id)
          const isSelected = idx === selectedIndex
          const isRelated = relatedIds.has(node.id)
          const cls = [
            'genui-node',
            node.tone && node.tone !== 'default' ? `tone-${node.tone}` : '',
            isSelected ? 'selected' : '',
            isRelated ? 'related' : '',
            matches ? 'matches' : '',
          ]
            .filter(Boolean)
            .join(' ')
          return (
            <div key={node.id} className="genui-node-item">
              <button
                type="button"
                className={cls}
                aria-pressed={isSelected}
                aria-current={
                  followsStep && matches && highlighted.size === 1
                    ? 'step'
                    : undefined
                }
                onClick={() => selectIndex(idx)}
              >
                {node.group && (
                  <span className="genui-node-group">{node.group}</span>
                )}
                <strong>{node.label}</strong>
                {node.sublabel && <small>{node.sublabel}</small>}
                {matches && (
                  <small className="genui-node-match">
                    <CircleCheck size={14} aria-hidden="true" />
                    {followsStep ? '現在' : matchLabel}
                  </small>
                )}
              </button>
              {spec.layout === 'flow' && idx < spec.nodes.length - 1 && (
                <span className="genui-flow-arrow" aria-hidden="true">
                  <ArrowRight size={16} />
                </span>
              )}
            </div>
          )
        })}
      </div>

      <div className="genui-detail" aria-live="polite">
        <div className="genui-detail-head">
          <strong>{selected.label}</strong>
          {selected.sublabel && <span>{selected.sublabel}</span>}
        </div>
        <p>{selected.detail}</p>
        {(incoming.length > 0 || outgoing.length > 0) && (
          <div className="genui-links">
            {incoming.map((edge, i) => {
              const target = byId.get(edge.from)
              if (!target) return null
              return (
                <button
                  key={`in-${i}`}
                  type="button"
                  className="genui-link-chip"
                  onClick={() => selectIndex(target.idx)}
                >
                  ← {target.node.label}
                  {edge.label ? `（${edge.label}）` : ''}
                </button>
              )
            })}
            {outgoing.map((edge, i) => {
              const target = byId.get(edge.to)
              if (!target) return null
              return (
                <button
                  key={`out-${i}`}
                  type="button"
                  className="genui-link-chip"
                  onClick={() => selectIndex(target.idx)}
                >
                  → {target.node.label}
                  {edge.label ? `（${edge.label}）` : ''}
                </button>
              )
            })}
          </div>
        )}
      </div>
    </section>
  )
}
