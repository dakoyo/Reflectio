import type { ComponentSpec, FormulaSpec, StepperSpec } from './schema'

export interface LinkSource {
  src: string
  instance: number
  spec: FormulaSpec | StepperSpec
}

export function sourcePath(spec: ComponentSpec) {
  if (spec.type === 'diagram') return spec.highlightFrom?.source
  if (
    spec.type === 'stepper' ||
    spec.type === 'scene' ||
    spec.type === 'scene3d'
  )
    return spec.valuesFrom
}

export function sourceVariables(spec: LinkSource['spec']) {
  return new Set(
    spec.type === 'formula' ? spec.controls.map((c) => c.id) : ['step'],
  )
}
