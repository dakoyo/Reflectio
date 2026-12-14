import type { Question } from '../rpf/schema'
export type Answer = string | string[] | boolean | null
export const normalize = (value: string) =>
  value.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase()
export function correct(q: Question, answer: Answer): boolean {
  switch (q.type) {
    case 'single-choice':
    case 'true-false':
      return q.answer === answer
    case 'multiple-choice':
      return (
        Array.isArray(answer) &&
        answer.length === q.answer.length &&
        new Set(answer).size === answer.length &&
        answer.every((a) => q.answer.includes(a))
      )
    case 'numeric': {
      if (typeof answer !== 'string') return false
      const text = answer.normalize('NFKC').trim()
      if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(text))
        return false
      const n = Number(text)
      return Number.isFinite(n) && Math.abs(n - q.answer) <= q.tolerance
    }
    case 'short-text':
      return (
        typeof answer === 'string' &&
        q.answer.some((a) => normalize(a) === normalize(answer))
      )
  }
}
export function gradingKey(q: Question) {
  const answers = Array.isArray(q.answer)
    ? q.answer.map((a) => (q.type === 'short-text' ? normalize(a) : a)).sort()
    : q.answer
  return JSON.stringify([
    q.type,
    q.stageId,
    q.prompt,
    answers,
    'tolerance' in q ? q.tolerance : null,
    q.points ?? 1,
    'options' in q
      ? [...q.options].sort((a, b) => a.id.localeCompare(b.id))
      : null,
  ])
}
export function score(questions: Question[], answers: Answer[]) {
  const total = questions.reduce((sum, q) => sum + (q.points ?? 1), 0)
  const earned = questions.reduce(
    (sum, q, i) => sum + (correct(q, answers[i] ?? null) ? (q.points ?? 1) : 0),
    0,
  )
  return { earned, total, percent: total ? (earned * 100) / total : 0 }
}
export const expired = (deadline: number | null, now = Date.now()) =>
  deadline !== null && now >= deadline
export function dayKey(d = new Date()) {
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-')
}
export function studyStreak(days: Iterable<string>, today = new Date()) {
  const set = new Set(days),
    cursor = new Date(today)
  cursor.setHours(12, 0, 0, 0)
  if (!set.has(dayKey(cursor))) cursor.setDate(cursor.getDate() - 1)
  let n = 0
  while (set.has(dayKey(cursor))) {
    n++
    cursor.setDate(cursor.getDate() - 1)
  }
  return n
}
export interface Review {
  attempts: number
  correct: number
  incorrect: number
  run: number
  last: number
  due: number
}
export function nextReview(
  old: Review | undefined,
  ok: boolean,
  time: number,
): Review {
  const run = ok ? (old?.run ?? 0) + 1 : 0
  const days = run ? [1, 3, 7, 14, 30][Math.min(run, 5) - 1] : 0
  return {
    attempts: (old?.attempts ?? 0) + 1,
    correct: (old?.correct ?? 0) + Number(ok),
    incorrect: (old?.incorrect ?? 0) + Number(!ok),
    run,
    last: time,
    due: time + days * 86400000,
  }
}
export function weight(record: Review | undefined, now: number) {
  if (!record) return 5
  if (record.run === 0) return 12
  if (record.due <= now) return 9
  return record.run === 1 ? 2 : 1
}
export function selectPractice(
  bank: Question[],
  allowed: Set<string> | null,
  count: number,
  weak: boolean,
  reviews: Map<string, Review>,
  now = Date.now(),
  random = Math.random,
) {
  const pool = bank
    .filter((q) => !allowed || allowed.has(q.stageId))
    .map((q) => ({ q, w: weak ? weight(reviews.get(q.id), now) : 1 }))
  const selected: Question[] = []
  while (pool.length && selected.length < count) {
    let draw = random() * pool.reduce((sum, item) => sum + item.w, 0)
    let i = 0
    while (i < pool.length - 1 && draw >= pool[i].w) {
      draw -= pool[i].w
      i++
    }
    selected.push(pool.splice(i, 1)[0].q)
  }
  return selected
}
