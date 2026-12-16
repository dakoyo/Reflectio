import type { FormulaSpec } from '../rpf/schema'

export function defaultValues(spec: FormulaSpec): Record<string, number> {
  const out: Record<string, number> = Object.create(null)
  for (const c of spec.controls) {
    out[c.id] = c.kind === 'toggle' ? (c.initial ? 1 : 0) : c.initial
  }
  return out
}

export function hydrateValues(
  spec: FormulaSpec,
  saved?: Record<string, number | boolean | string>,
): Record<string, number> {
  const base = defaultValues(spec)
  if (!saved) return base
  for (const c of spec.controls) {
    if (!Object.hasOwn(saved, c.id)) continue
    const raw = saved[c.id]
    if (c.kind === 'toggle' && typeof raw === 'boolean') {
      base[c.id] = raw ? 1 : 0
    } else if (
      c.kind === 'slider' &&
      typeof raw === 'number' &&
      Number.isFinite(raw)
    ) {
      base[c.id] = Math.min(Math.max(raw, c.min), c.max)
    } else if (
      c.kind === 'choice' &&
      typeof raw === 'number' &&
      c.options.some((o) => o.value === raw)
    ) {
      base[c.id] = raw
    }
  }
  return base
}
