import { expect, it } from 'vitest'
import {
  correct,
  dayKey,
  expired,
  gradingKey,
  nextReview,
  score,
  selectPractice,
  studyStreak,
  weight,
} from '../src/domain/learning'
import { acceptMessage, rateGate } from '../src/genui/bridge'
import { sample } from './fixture'
const b = sample(),
  q = b.practice
it('grades the five types and treats unanswered as wrong', () => {
  expect(correct(q[0], '５')).toBe(true)
  expect(correct(q[4], 'xor')).toBe(true)
  expect(correct(q[5], ['or', 'and'])).toBe(true)
  expect(correct(q[5], ['and', 'and'])).toBe(false)
  expect(correct(q[6], '　ｎＯＴ ')).toBe(true)
  expect(correct(q[7], false)).toBe(true)
  for (const a of [null, ' ', 'Infinity', '0x5', '5n'])
    expect(correct(q[0], a)).toBe(false)
  const n = q[0]
  if (n.type === 'numeric') {
    expect(correct({ ...n, tolerance: 0.25 }, '5.25')).toBe(true)
    expect(correct({ ...n, tolerance: 0.25 }, '5.26')).toBe(false)
  }
  expect(score(b.exams[0].questions, ['6', null, null])).toEqual({
    total: 4,
    earned: 2,
    percent: 50,
  })
})
it('sorts set answers in grading keys and resets on relevant changes', () => {
  const m = q[5]
  if (m.type !== 'multiple-choice') throw Error()
  expect(gradingKey(m)).toBe(
    gradingKey({
      ...m,
      answer: [...m.answer].reverse(),
      explanation: 'updated',
    }),
  )
  expect(gradingKey(m)).not.toBe(gradingKey({ ...m, points: 3 }))
})
it('schedules 1, 3, 7, 14 and 30 days and resets after errors', () => {
  let r
  for (const days of [1, 3, 7, 14, 30, 30]) {
    r = nextReview(r, true, 0)
    expect(r.due).toBe(days * 86400000)
  }
  const wrong = nextReview(r, false, 100)
  expect(wrong.run).toBe(0)
  expect(wrong.attempts).toBe(7)
  expect(wrong.due).toBe(100)
  expect([
    weight(wrong, 101),
    weight(r, 40 * 86400000),
    weight(undefined, 0),
    weight(nextReview(undefined, true, 0), 1),
    weight(r, 1),
  ]).toEqual([12, 9, 5, 2, 1])
})
it('samples deterministically within each scope and without duplicates', () => {
  const bank = q.slice(0, 2),
    reviews = new Map([[bank[0].id, nextReview(undefined, false, 1)]])
  expect(selectPractice(bank, null, 1, true, reviews, 2, () => 0.6)[0]).toBe(
    bank[0],
  )
  expect(selectPractice(bank, null, 1, false, reviews, 2, () => 0.6)[0]).toBe(
    bank[1],
  )
  for (const ids of [
    new Set<string>(),
    new Set(['logic']),
    new Set(['logic', 'binary']),
    null,
  ]) {
    const selected = selectPractice(q, ids, 30, true, reviews, 2, () => 0.3)
    expect(selected).toHaveLength(
      q.filter((item) => !ids || ids.has(item.stageId)).length,
    )
    expect(new Set(selected).size).toBe(selected.length)
  }
})
it('counts across month/year boundaries, ignores duplicate days and grants yesterday grace', () => {
  const days = ['2024-12-31', '2024-12-31', '2025-01-01']
  expect(dayKey(new Date(2025, 0, 1, 0, 0))).toBe('2025-01-01')
  expect(studyStreak(days, new Date(2025, 0, 1, 23, 59))).toBe(2)
  expect(studyStreak(days, new Date(2025, 0, 2, 0, 0))).toBe(2)
  expect(studyStreak(days, new Date(2025, 0, 3, 0, 0))).toBe(0)
})
it('expires at the persisted deadline', () => {
  expect(expired(10, 9)).toBe(false)
  expect(expired(10, 10)).toBe(true)
  expect(expired(null, 20)).toBe(false)
})
it('checks frame identity, opaque origin, shape, capability, bounds and rate', () => {
  const source = {} as Window,
    token = 'instance',
    data = { v: 1, type: 'set', token, value: 12 },
    e = { source, origin: 'null', data }
  expect(acceptMessage(e, source, token, 15)).toBe(12)
  for (const bad of [
    { ...e, source: null },
    { ...e, origin: 'https://example.invalid' },
    ...Object.values([
      { v: 2 },
      { type: 'grade' },
      { token: 'other' },
      { value: 16 },
      { value: NaN },
      { value: '12' },
      { extra: 'x' },
    ]).map((p) => ({ ...e, data: { ...data, ...p } })),
  ])
    expect(acceptMessage(bad, source, token, 15)).toBeNull()
  const gate = rateGate()
  for (let i = 0; i < 12; i++) expect(gate(1001)).toBe(true)
  expect(gate(1001)).toBe(false)
  expect(gate(2001)).toBe(true)
})
