import { z } from 'zod'
import { id, questionSchema } from '../rpf/schema'
export const answerSchema = z.union([
  z.string().max(12000),
  z.array(id).max(32),
  z.boolean(),
  z.null(),
])
const time = z.int().nonnegative().max(8640000000000000)
export const progressSchema = z.strictObject({
  packageId: id,
  stageId: id,
  viewedAt: time,
  scroll: z.number().nonnegative().max(100000000),
  clearedAt: time.nullable(),
  revision: id,
})
export const practiceOptionsSchema = z.strictObject({
  scope: z.enum(['cleared', 'selected', 'all']),
  selected: z.array(id).max(300),
  weak: z.boolean(),
  count: z.int().min(1).max(30),
})
export type PracticeOptions = z.infer<typeof practiceOptionsSchema>
export const sessionSchema = z
  .strictObject({
    id: z.uuid(),
    packageId: id,
    version: z.string().max(40),
    kind: z.enum(['checkpoint', 'practice', 'exam']),
    target: id,
    title: z.string().max(180),
    practiceOptions: practiceOptionsSchema.optional(),
    revision: id,
    feedback: z.literal('immediate').optional(),
    questions: z.array(questionSchema).min(1).max(500),
    answers: z.array(answerSchema).max(500),
    confirmed: z.array(z.boolean()).max(500),
    flags: z.array(z.boolean()).max(500),
    passing: z.number().min(0).max(100),
    index: z.int().nonnegative(),
    created: time,
    deadline: time.nullable(),
    finished: time.nullable(),
  })
  .refine(
    (s) =>
      s.index < s.questions.length &&
      [s.answers, s.confirmed, s.flags].every(
        (a) => a.length === s.questions.length,
      ),
    '回答欄の数が一致しません',
  )
export const attemptSchema = z.strictObject({
  sessionId: z.uuid(),
  index: z.int().min(0).max(499),
  packageId: id,
  kind: z.enum(['checkpoint', 'practice', 'exam']),
  questionId: id,
  rule: z.string().max(40000),
  answer: answerSchema,
  ok: z.boolean(),
  at: time,
  day: z.iso.date(),
  zone: z.string().max(100),
})
export const componentStateSchema = z.strictObject({
  packageId: id,
  stageId: id,
  src: z.string().max(200),
  instance: z.int().nonnegative().max(65536),
  value: z.int().min(0).max(65535),
  state: z
    .record(
      z.string().max(64),
      z.union([z.number().finite(), z.boolean(), z.string().max(120)]),
    )
    .refine((record) => Object.keys(record).length <= 32)
    .optional(),
})
export type Progress = z.infer<typeof progressSchema>
export type Session = z.infer<typeof sessionSchema>
export type Attempt = z.infer<typeof attemptSchema>
export type ComponentState = z.infer<typeof componentStateSchema>
