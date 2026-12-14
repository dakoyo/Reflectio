import { writeFileSync } from 'node:fs'
import { z } from 'zod'
import {
  manifestSchema,
  checkpointSchema,
  exerciseSchema,
  examSchema,
  componentSchema,
} from '../src/rpf/schema'
for (const [name, schema] of Object.entries({
  manifest: manifestSchema,
  checkpoint: checkpointSchema,
  exercise: exerciseSchema,
  exam: examSchema,
  component: componentSchema,
})) {
  writeFileSync(
    `schemas/${name}.schema.json`,
    JSON.stringify(z.toJSONSchema(schema), null, 2) + '\n',
  )
}
