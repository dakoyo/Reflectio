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
export const componentSchema = z.strictObject({
  type: z.literal('radix'),
  presentation: z.literal('bits').optional(),
  base: z.int().min(2).max(16),
  max: z.int().min(1).max(65535),
  initial: z.int().min(0).max(65535),
  description: title,
})
export type Manifest = z.infer<typeof manifestSchema>
export type Stage = z.infer<typeof stage>
export type Question = z.infer<typeof questionSchema>
export type Checkpoint = z.infer<typeof checkpointSchema>
export type Exam = z.infer<typeof examSchema>
export type ComponentSpec = z.infer<typeof componentSchema>
