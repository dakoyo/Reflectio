import { describe, expect, it } from 'vitest'
import { buildCoursePrompt } from '../src/rpf/prompt'

describe('buildCoursePrompt', () => {
  it('教材の内容とRPF v1仕様を含める', () => {
    const prompt = buildCoursePrompt({ topic: '  2の補数と負の数の表現  ' })
    expect(prompt).toContain('2の補数と負の数の表現')
    expect(prompt).toContain('manifest.json')
    for (const name of [
      'PointGraph',
      'BarChart',
      'StepPlayer',
      'ChoiceLab',
      'Hint',
    ])
      expect(prompt).toContain(name)
    expect(prompt).toContain('schemaVersion')
    expect(prompt).toContain('single-choice')
    expect(prompt).toContain('numeric')
    expect(prompt).toContain(':::interactive')
    expect(prompt).toContain('src: components/example.tsx')
    expect(prompt).not.toContain('scene3d')
    expect(prompt).not.toContain('valuesFrom')
    expect(prompt).not.toContain('pack:course')
    expect(prompt.length).toBeLessThan(5000)
    expect(prompt).toContain('options[].id')
    expect(prompt).toContain('Data Descriptor')
    expect(prompt).toContain('strict: "error"')
    expect(prompt).toContain('IHDR, PLTE, tRNS, IDAT, IEND')
    expect(prompt).toContain('4択（`single-choice`）を中心に構成')
    expect(prompt).toContain('`short-text` は原則使わない')
    expect(prompt).toContain(
      '`exercises/*.json` にも繰り返し解ける演習問題を十分に用意する',
    )
    expect(prompt).not.toContain('## 追加の指示')
  })

  it('追加の指示が指定されたときのみセクションを含める', () => {
    const prompt = buildCoursePrompt({
      topic: '論理演算',
      instructions: '  初心者向けに図解や例題を増やす  ',
    })
    expect(prompt).toContain('論理演算')
    expect(prompt).toContain('## 追加の指示')
    expect(prompt).toContain('初心者向けに図解や例題を増やす')
  })

  it('空白のみの追加の指示は無視する', () => {
    const prompt = buildCoursePrompt({
      topic: 'データベース',
      instructions: '   \n  ',
    })
    expect(prompt).not.toContain('## 追加の指示')
  })
})
