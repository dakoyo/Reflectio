import { z } from 'zod'

export const id = z.string().regex(/^[a-z][a-z0-9-]{0,63}$/)
export const path = z
  .string()
  .max(200)
  .regex(/^(?:[a-z0-9_-]+\/)*[a-z0-9_-]+\.[a-z0-9]+$/)
const title = z.string().trim().min(1).max(180)
const md = z.string().min(1).max(12000)
const percent = z.number().min(0).max(100)
const stage = z.strictObject({
  id,
  title,
  estimatedMinutes: z.int().positive().max(1440).optional(),
  content: path,
  checkpoint: path,
})
export const manifestSchema = z.strictObject({
  schemaVersion: z.literal(1),
  id,
  version: z.string().regex(/^\d{1,6}\.\d{1,6}\.\d{1,6}$/),
  title,
  description: z.string().max(1200).optional(),
  language: z.string().min(2).max(35),
  accentColor: z.string().regex(/^#[\da-fA-F]{6}$/),
  cover: path.optional(),
  worlds: z
    .array(
      z.strictObject({ id, title, stages: z.array(stage).min(1).max(100) }),
    )
    .min(1)
    .max(32),
  exercises: z.array(path).max(100),
  exams: z.array(path).max(100),
})
const base = {
  id,
  stageId: id,
  prompt: md,
  explanation: md,
  points: z.int().min(1).max(1000).optional(),
  tags: z.array(title).max(20).optional(),
  difficulty: z.int().min(1).max(5).optional(),
}
const options = z
  .array(z.strictObject({ id, label: title }))
  .min(2)
  .max(32)
export const questionSchema = z.discriminatedUnion('type', [
  z.strictObject({
    ...base,
    type: z.literal('single-choice'),
    options,
    answer: id,
  }),
  z.strictObject({
    ...base,
    type: z.literal('multiple-choice'),
    options,
    answer: z.array(id).min(1).max(32),
  }),
  z.strictObject({
    ...base,
    type: z.literal('true-false'),
    answer: z.boolean(),
  }),
  z.strictObject({
    ...base,
    type: z.literal('numeric'),
    answer: z.number(),
    tolerance: z.number().nonnegative(),
  }),
  z.strictObject({
    ...base,
    type: z.literal('short-text'),
    answer: z.array(title).min(1).max(32),
  }),
])
const questions = z.array(questionSchema).min(1).max(500)
export const checkpointSchema = z.strictObject({
  feedback: z.literal('immediate').optional(),
  passingScorePercent: percent.optional(),
  revision: id.optional(),
  questions,
})
export const exerciseSchema = z.strictObject({ questions })
export const examSchema = z.strictObject({
  id,
  title,
  durationMinutes: z.int().min(1).max(1440),
  passingScorePercent: percent,
  shuffleQuestions: z.boolean(),
  questions,
})
const hexColor = z.string().regex(/^#[\da-fA-F]{6}$/)
const varName = z.string().regex(/^[a-zA-Z_][a-zA-Z0-9_]{0,31}$/)
const exprText = z.string().trim().min(1).max(400)
const detailText = z.string().trim().min(1).max(600)
const labelText = z.string().trim().min(1).max(60)
const unitText = z.string().trim().min(1).max(24)

const formulaControlSchema = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('slider'),
    id: varName,
    label: title,
    min: z.number().finite(),
    max: z.number().finite(),
    step: z.number().finite().positive(),
    initial: z.number().finite(),
    unit: unitText.optional(),
  }),
  z.strictObject({
    kind: z.literal('toggle'),
    id: varName,
    label: title,
    initial: z.boolean(),
    onLabel: labelText.optional(),
    offLabel: labelText.optional(),
  }),
  z.strictObject({
    kind: z.literal('choice'),
    id: varName,
    label: title,
    options: z
      .array(z.strictObject({ label: labelText, value: z.number().finite() }))
      .min(2)
      .max(8),
    initial: z.number().finite(),
  }),
])

const formulaChartSchema = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('function'),
    xVar: varName.optional(),
    xLabel: labelText,
    yLabel: labelText.optional(),
    xMin: z.number().finite(),
    xMax: z.number().finite(),
    yMin: z.number().finite().optional(),
    yMax: z.number().finite().optional(),
    markerXExpr: exprText.optional(),
    series: z
      .array(
        z.strictObject({
          label: labelText,
          expr: exprText,
          color: hexColor.optional(),
        }),
      )
      .min(1)
      .max(5),
  }),
  z.strictObject({
    kind: z.literal('bars'),
    yLabel: labelText.optional(),
    maxExpr: exprText.optional(),
    items: z
      .array(
        z.strictObject({
          label: labelText,
          expr: exprText,
          unit: unitText.optional(),
          decimals: z.int().min(0).max(6).optional(),
          color: hexColor.optional(),
        }),
      )
      .min(2)
      .max(10),
  }),
])

const stepperNodeSchema = z.strictObject({
  id,
  label: labelText,
  sublabel: labelText.optional(),
})

const stepperEdgeSchema = z.strictObject({
  from: id,
  to: id,
  label: labelText.optional(),
})

const stepperStepSchema = z.strictObject({
  title,
  explanation: detailText,
  highlightLines: z.array(z.int().min(1).max(40)).max(40).optional(),
  variables: z
    .array(
      z.union([
        z.strictObject({
          name: labelText,
          value: z.string().max(120),
          changed: z.boolean().optional(),
        }),
        z.strictObject({
          name: labelText,
          expr: exprText,
          unit: unitText.optional(),
          decimals: z.int().min(0).max(6).optional(),
          changed: z.boolean().optional(),
        }),
      ]),
    )
    .max(16)
    .optional(),
  array: z
    .strictObject({
      label: labelText.optional(),
      values: z
        .array(z.union([z.string().max(24), z.number().finite()]))
        .min(1)
        .max(24),
      highlights: z.array(z.int().min(0).max(23)).max(24).optional(),
      sorted: z.array(z.int().min(0).max(23)).max(24).optional(),
      pointers: z
        .array(
          z.strictObject({
            index: z.int().min(0).max(23),
            label: labelText,
          }),
        )
        .max(6)
        .optional(),
    })
    .optional(),
  activeNodes: z.array(id).max(12).optional(),
  activeEdges: z.array(z.int().min(0).max(23)).max(24).optional(),
})

const logicOpSchema = z.enum(['AND', 'OR', 'NOT', 'NAND', 'NOR', 'XOR', 'XNOR'])

const scalar = z.union([z.number().min(-4096).max(4096), exprText])
const shape = {
  x: scalar,
  y: scalar,
  when: exprText.optional(),
  color: z
    .union([
      z.enum(['ink', 'accent', 'muted', 'soft', 'paper', 'on-accent']),
      hexColor,
      z.tuple([scalar, scalar, scalar]),
    ])
    .optional(),
}
const sceneLayer = z.discriminatedUnion('kind', [
  z.strictObject({ ...shape, kind: z.literal('circle'), radius: scalar }),
  z.strictObject({
    ...shape,
    kind: z.literal('rect'),
    width: scalar,
    height: scalar,
    corner: z.number().min(0).max(32).optional(),
  }),
  z.strictObject({
    ...shape,
    kind: z.literal('line'),
    toX: scalar,
    toY: scalar,
    stroke: z.number().min(1).max(12).optional(),
    arrow: z.boolean().optional(),
  }),
  z.strictObject({
    ...shape,
    kind: z.literal('text'),
    text: labelText,
    value: exprText.optional(),
    decimals: z.int().min(0).max(6).optional(),
    size: z.int().min(12).max(32).optional(),
    align: z.enum(['start', 'middle', 'end']).optional(),
  }),
])

const timeline = z.strictObject({
  seconds: z.number().min(1).max(120),
  loop: z.boolean().optional(),
})
const solid = {
  id: id.optional(),
  detail: detailText.optional(),
  label: labelText,
  x: scalar,
  y: scalar,
  z: scalar,
  color: z.union([hexColor, z.tuple([scalar, scalar, scalar])]),
  wireframe: z.boolean().optional(),
}
const object3d = z.discriminatedUnion('kind', [
  z.strictObject({ ...solid, kind: z.literal('sphere'), radius: scalar }),
  z.strictObject({
    ...solid,
    kind: z.literal('box'),
    width: scalar,
    height: scalar,
    depth: scalar,
  }),
])

export const componentSchema = z.discriminatedUnion('type', [
  z.strictObject({
    type: z.literal('react'),
    sdk: z.literal(1),
    description: title,
    code: z.string().trim().min(1).max(131072),
  }),
  z.strictObject({
    type: z.literal('scene3d'),
    description: title,
    valuesFrom: path.optional(),
    timeline: timeline.optional(),
    objects: z.array(object3d).min(1).max(32),
  }),
  z.strictObject({
    type: z.literal('scene'),
    timeline: timeline.optional(),
    handle: z
      .strictObject({
        label: labelText,
        x: z.number().min(12).max(308),
        y: z.number().min(12).max(168),
        axis: z.enum(['x', 'y', 'xy']).optional(),
      })
      .optional(),
    description: title,
    valuesFrom: path.optional(),
    layers: z.array(sceneLayer).min(1).max(48),
  }),
  z.strictObject({
    type: z.literal('radix'),
    presentation: z.literal('bits').optional(),
    base: z.int().min(2).max(16),
    max: z.int().min(1).max(65535),
    initial: z.int().min(0).max(65535),
    description: title,
  }),
  z.strictObject({
    type: z.literal('bits'),
    description: title,
    width: z.union([z.literal(4), z.literal(8), z.literal(16)]),
    initial: z.int().min(0).max(65535),
    signed: z.boolean().optional(),
    allowSignedToggle: z.boolean().optional(),
    showHex: z.boolean().optional(),
    showOctal: z.boolean().optional(),
    showOps: z.boolean().optional(),
  }),
  z.strictObject({
    type: z.literal('formula'),
    description: title,
    controls: z.array(formulaControlSchema).min(1).max(8),
    metrics: z
      .array(
        z.strictObject({
          label: title,
          expr: exprText,
          unit: unitText.optional(),
          decimals: z.int().min(0).max(6).optional(),
          highlight: z.boolean().optional(),
          formulaText: title.optional(),
        }),
      )
      .min(1)
      .max(8),
    chart: formulaChartSchema.optional(),
  }),
  z.strictObject({
    type: z.literal('stepper'),
    description: title,
    valuesFrom: path.optional(),
    code: z.array(z.string().max(160)).min(1).max(40).optional(),
    diagram: z
      .strictObject({
        nodes: z.array(stepperNodeSchema).min(2).max(12),
        edges: z.array(stepperEdgeSchema).max(24),
      })
      .optional(),
    steps: z.array(stepperStepSchema).min(2).max(24),
  }),
  z.strictObject({
    type: z.literal('logic'),
    description: title,
    inputs: z
      .array(
        z.strictObject({
          id,
          label: labelText,
          initial: z.boolean().optional(),
        }),
      )
      .min(1)
      .max(4),
    gates: z
      .array(
        z.strictObject({
          id,
          op: logicOpSchema,
          inputs: z.array(id).min(1).max(2),
          label: labelText.optional(),
        }),
      )
      .min(1)
      .max(12),
    outputs: z
      .array(
        z.strictObject({
          id,
          label: labelText,
          source: id,
        }),
      )
      .min(1)
      .max(4),
    showTruthTable: z.boolean().optional(),
  }),
  z.strictObject({
    type: z.literal('diagram'),
    description: title,
    layout: z.enum(['flow', 'layers', 'grid']),
    nodes: z
      .array(
        z.strictObject({
          id,
          label: labelText,
          sublabel: labelText.optional(),
          detail: detailText,
          group: labelText.optional(),
          tone: z.enum(['default', 'accent', 'muted']).optional(),
        }),
      )
      .min(2)
      .max(16),
    edges: z
      .array(
        z.strictObject({
          from: id,
          to: id,
          label: labelText.optional(),
        }),
      )
      .max(32)
      .optional(),
    initialNode: id.optional(),
    highlightFrom: z
      .strictObject({
        source: path,
        rules: z
          .array(
            z.strictObject({
              when: exprText,
              nodes: z.array(id).min(1).max(16),
            }),
          )
          .min(1)
          .max(16),
      })
      .optional(),
  }),
])
export type Manifest = z.infer<typeof manifestSchema>
export type Stage = z.infer<typeof stage>
export type Question = z.infer<typeof questionSchema>
export type Checkpoint = z.infer<typeof checkpointSchema>
export type Exam = z.infer<typeof examSchema>
export type ComponentSpec = z.infer<typeof componentSchema>
export type RadixSpec = Extract<ComponentSpec, { type: 'radix' }>
export type BitsSpec = Extract<ComponentSpec, { type: 'bits' }>
export type FormulaSpec = Extract<ComponentSpec, { type: 'formula' }>
export type StepperSpec = Extract<ComponentSpec, { type: 'stepper' }>
export type LogicSpec = Extract<ComponentSpec, { type: 'logic' }>
export type DiagramSpec = Extract<ComponentSpec, { type: 'diagram' }>
export type SceneSpec = Extract<ComponentSpec, { type: 'scene' }>
export type SpatialSpec = Extract<ComponentSpec, { type: 'scene3d' }>
