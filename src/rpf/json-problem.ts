import { visit, printParseErrorCode } from 'jsonc-parser'
import { CourseError } from './diagnostic'

const reasons: Record<string, string> = {
  PropertyNameExpected: '項目名か直前のカンマを確認してください',
  ValueExpected: '値がありません',
  ColonExpected: '項目名の後に「:」が必要です',
  CommaExpected: '項目の間にカンマが必要です',
  CloseBraceExpected: '閉じ括弧「}」がありません',
  CloseBracketExpected: '閉じ括弧「]」がありません',
  InvalidCommentToken: 'JSONにコメントは使えません',
  UnexpectedEndOfString: '文字列の引用符が閉じていません',
  InvalidEscapeCharacter: '文字列のエスケープが不正です',
  InvalidNumberFormat: '数値の形式が不正です',
}

// JSON.parse remains authoritative. Locate its failure without copying source text.
export function jsonProblem(file: string, source: string) {
  const fallback = 'JSONの書き方に誤りがあります'
  try {
    visit(
      source,
      {
        onError(code, _offset, _length, line, column) {
          const detail = printParseErrorCode(code)
          throw new CourseError({
            code: 'JSON',
            location: `${file} · ${line + 1}行${column + 1}列`,
            reason: reasons[detail] ?? fallback,
            detail,
          })
        },
      },
      { disallowComments: true, allowTrailingComma: false },
    )
  } catch (error) {
    if (error instanceof CourseError) return error
  }
  return new CourseError({ code: 'JSON', location: file, reason: fallback })
}
