import { useLiveQuery } from 'dexie-react-hooks'
import type { LinkSource } from '../rpf/links'
import type { StepperSpec } from '../rpf/schema'
import { db } from '../storage/db'
import { hydrateValues } from './formula-state'

export function stepIndex(spec: StepperSpec, saved = 0) {
  return Math.min(Math.max(saved, 0), spec.steps.length - 1)
}

// Only the source owns its state. Consumers derive their values on every change.
export function useLinkedValues(
  packageId: string,
  stageId: string,
  source?: LinkSource,
): Record<string, number> | undefined {
  const record = useLiveQuery(
    async () =>
      source
        ? ((await db.components.get([
            packageId,
            stageId,
            source.src,
            source.instance,
          ])) ?? null)
        : null,
    [packageId, stageId, source?.src, source?.instance],
  )
  if (!source || record === undefined) return
  return source.spec.type === 'formula'
    ? hydrateValues(source.spec, record?.state)
    : { step: stepIndex(source.spec, record?.value) + 1 }
}
