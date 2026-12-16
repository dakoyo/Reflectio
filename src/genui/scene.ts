import type { SceneSpec, SpatialSpec } from '../rpf/schema'
import { evaluateExpression, formatNumber, parseExpression } from './expr'

// Keep the expression list identical for ZIP validation and rendering.
export function sceneExpressions(spec: SceneSpec | SpatialSpec) {
  const expressions = new Set<string>()
  for (const layer of spec.type === 'scene' ? spec.layers : spec.objects) {
    const fields = [layer.x, layer.y, 'when' in layer ? layer.when : undefined]
    if ('z' in layer) fields.push(layer.z)
    if (Array.isArray(layer.color)) fields.push(...layer.color)
    switch (layer.kind) {
      case 'box':
        fields.push(layer.width, layer.height, layer.depth)
        break
      case 'rect':
        fields.push(layer.width, layer.height)
        break
      case 'sphere':
      case 'circle':
        fields.push(layer.radius)
        break
      case 'line':
        fields.push(layer.toX, layer.toY)
        break
      case 'text':
        fields.push(layer.value)
    }
    for (const field of fields)
      if (typeof field === 'string') expressions.add(field)
  }
  return expressions
}

function compileValues(spec: SceneSpec | SpatialSpec) {
  const expressions = Array.from(sceneExpressions(spec), (text) => ({
    text,
    ast: parseExpression(text),
  }))
  return (vars: Record<string, number>) => {
    const results = new Map(
      expressions.map(({ text, ast }) => [text, evaluateExpression(ast, vars)]),
    )
    const read = (field: string | number) =>
      typeof field === 'number' ? field : (results.get(field) ?? NaN)
    const bound = (v: number, min = 0, max = 4096) =>
      Math.min(max, Math.max(min, v))
    return { read, bound }
  }
}

export function compileSpace(spec: SpatialSpec) {
  const evaluate = compileValues(spec)
  return (vars: Record<string, number>) => {
    const { read, bound } = evaluate(vars)
    return spec.objects.map((o) => {
      const position = [o.x, o.y, o.z].map(read)
      const size =
        o.kind === 'sphere'
          ? (Array(3).fill(read(o.radius) * 2) as number[])
          : [o.width, o.height, o.depth].map(read)
      const rgb = typeof o.color === 'string' ? undefined : o.color.map(read)
      if (
        ![...position, ...size, ...(rgb ?? [])].every(Number.isFinite) ||
        size.some((n) => n <= 0)
      )
        return null
      const color =
        typeof o.color === 'string'
          ? o.color
          : 'rgb(' +
            rgb?.map((n) => Math.round(bound(n, 0, 255))).join(', ') +
            ')'
      return {
        id: o.id,
        label: o.label,
        kind: o.kind,
        wireframe: o.wireframe,
        color,
        position: position.map((n) => bound(n, -100, 100)),
        size: size.map((n) => bound(n, 0, 200)),
      }
    })
  }
}
export type Solids = ReturnType<ReturnType<typeof compileSpace>>

export function compileScene(spec: SceneSpec) {
  const evaluate = compileValues(spec)
  return (vars: Record<string, number>) => {
    const { read, bound } = evaluate(vars)
    function resolve(layer: SceneSpec['layers'][number]) {
      if (layer.when) {
        const show = read(layer.when)
        if (!Number.isFinite(show) || !show) return null
      }
      const x = read(layer.x),
        y = read(layer.y)
      if (![x, y].every(Number.isFinite)) return null
      const paint = layer.color ?? 'ink'
      let color: string
      if (Array.isArray(paint)) {
        const rgb = paint.map(read)
        if (!rgb.every(Number.isFinite)) return null
        color =
          'rgb(' + rgb.map((v) => Math.round(bound(v, 0, 255))).join(', ') + ')'
      } else color = paint.startsWith('#') ? paint : 'var(--' + paint + ')'
      const base = { x: bound(x, -4096), y: bound(y, -4096), color }
      switch (layer.kind) {
        case 'rect': {
          const w = read(layer.width),
            h = read(layer.height)
          if (![w, h].every(Number.isFinite)) return null
          return {
            ...base,
            kind: layer.kind,
            width: bound(w),
            height: bound(h),
            corner: layer.corner,
          }
        }
        case 'circle': {
          const r = read(layer.radius)
          return Number.isFinite(r)
            ? { ...base, kind: layer.kind, radius: bound(r) }
            : null
        }
        case 'line': {
          const x2 = read(layer.toX),
            y2 = read(layer.toY)
          if (![x2, y2].every(Number.isFinite)) return null
          return {
            ...base,
            kind: layer.kind,
            x2: bound(x2, -4096),
            y2: bound(y2, -4096),
            stroke: layer.stroke ?? 2,
            arrow: layer.arrow,
          }
        }
        case 'text':
          return {
            ...base,
            kind: layer.kind,
            size: layer.size ?? 15,
            align: layer.align ?? 'middle',
            text: layer.value
              ? layer.text +
                ' ' +
                formatNumber(read(layer.value), layer.decimals)
              : layer.text,
          }
      }
    }
    return spec.layers.map(resolve)
  }
}
