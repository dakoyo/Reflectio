import ts from 'typescript'
import { invalid } from './archive'

const allowed = new Set(['react', 'react/jsx-runtime', '@reflectio/ui'])

// Parse and emit a single file. Never resolve packages or evaluate course code.
export function compileTsx(source: string, file: string) {
  const description = source.match(/^\/\/ @description (.+)$/m)?.[1]
  if (!description) invalid('TSX', file, '// @description 操作説明 が必要です')
  let hasDefault = false
  const result = ts.transpileModule(source, {
    fileName: file,
    reportDiagnostics: true,
    compilerOptions: {
      target: ts.ScriptTarget.ES2020,
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.ReactJSX,
      esModuleInterop: true,
      removeComments: true,
    },
    transformers: {
      before: [
        () => (root) => {
          function location(node: ts.Node) {
            const pos = root.getLineAndCharacterOfPosition(node.getStart(root))
            return (
              file + ' · ' + (pos.line + 1) + '行' + (pos.character + 1) + '列'
            )
          }
          function visit(node: ts.Node) {
            if (ts.isImportDeclaration(node)) {
              const name = node.moduleSpecifier
              if (!ts.isStringLiteral(name) || !allowed.has(name.text))
                invalid(
                  'TSX',
                  location(name),
                  '利用できるモジュールは react と @reflectio/ui です',
                )
            }
            if (
              ts.isImportEqualsDeclaration(node) ||
              (ts.isExportDeclaration(node) && node.moduleSpecifier) ||
              node.kind === ts.SyntaxKind.ImportKeyword ||
              (ts.isIdentifier(node) && node.text === 'require')
            )
              invalid(
                'TSX',
                location(node),
                '外部参照・動的な読み込みは使えません',
              )
            if (
              (ts.isExportAssignment(node) && !node.isExportEquals) ||
              ((ts.isFunctionDeclaration(node) ||
                ts.isClassDeclaration(node)) &&
                node.modifiers?.some(
                  (m) => m.kind === ts.SyntaxKind.DefaultKeyword,
                ))
            )
              hasDefault = true
            ts.forEachChild(node, visit)
          }
          visit(root)
          return root
        },
      ],
    },
  })
  const issue = result.diagnostics?.find(
    (d) => d.category === ts.DiagnosticCategory.Error,
  )
  if (issue) {
    const pos = issue.file?.getLineAndCharacterOfPosition(issue.start ?? 0)
    const detail = ts.flattenDiagnosticMessageText(issue.messageText, '\n')
    const token = detail.match(/'([^']{1,48})'/)?.[1]
    const reasons: Record<number, string> = {
      17008: token
        ? `<${token}> の閉じタグがありません`
        : '閉じタグがありません',
      17002: token ? `閉じタグは </${token}> です` : '閉じタグが一致しません',
      1005: token ? `「${token}」が必要です` : '記号が不足しています',
      1002: '文字列の引用符が閉じていません',
      2657: '複数の要素を <> と </> で囲んでください',
    }
    invalid(
      'TSX',
      pos
        ? file + ' · ' + (pos.line + 1) + '行' + (pos.character + 1) + '列'
        : file,
      reasons[issue.code] ?? 'TSXの書き方に誤りがあります',
      'TS' + issue.code + ' ' + detail,
    )
  }
  if (!hasDefault || /@jsx(?:ImportSource|Runtime|Frag)?\s/.test(source))
    invalid('TSX', file, '標準のJSXでReact部品をdefault exportしてください')
  return {
    type: 'react' as const,
    sdk: 1 as const,
    description,
    code: result.outputText,
  }
}
