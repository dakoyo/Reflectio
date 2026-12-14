import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../storage/db'
import { run } from '../ui/common'

const weights = [8, 4, 2, 1]
export function BitBoard({
  packageId,
  stageId,
  src,
  instance,
  initial,
  title,
  description,
}: {
  packageId: string
  stageId: string
  src: string
  instance: number
  initial: number
  title: string
  description: string
}) {
  const key: [string, string, string, number] = [
    packageId,
    stageId,
    src,
    instance,
  ]
  const value = useLiveQuery(
    async () => (await db.components.get(key))?.value ?? initial,
    [packageId, stageId, src, instance, initial],
  )
  async function toggle(weight: number) {
    await db.transaction('rw', db.components, async () => {
      const current = (await db.components.get(key))?.value ?? initial
      await db.components.put({
        packageId,
        stageId,
        src,
        instance,
        value: (current & 15) ^ weight,
      })
    })
  }
  const number = (value ?? initial) & 15
  const terms = weights.filter((weight) => number & weight)
  return (
    <section className="bit-board">
      <h2>{title}</h2>
      <p>{description}</p>
      <div className="bit-grid" role="group" aria-label="2進数の各桁">
        {weights.map((weight) => (
          <div key={weight}>
            <span>{weight} の位</span>
            <button
              type="button"
              aria-label={weight + 'の位'}
              aria-pressed={!!(number & weight)}
              disabled={value === undefined}
              onClick={() => run(() => toggle(weight))}
            >
              {number & weight ? 1 : 0}
            </button>
          </div>
        ))}
      </div>
      <div className="bit-total">
        <span>10進数</span>
        <output aria-live="polite">
          {terms.length > 1 && terms.join(' + ') + ' = '}
          <strong>{number}</strong>
        </output>
      </div>
    </section>
  )
}
