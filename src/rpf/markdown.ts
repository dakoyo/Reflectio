import { unified } from 'unified'
import parse from 'remark-parse'
import math from 'remark-math'
import gfm from 'remark-gfm'
import type { RootContent, Root } from 'mdast'
import { invalid } from './archive'
import { path } from './schema'

const parser = unified().use(parse).use(math).use(gfm)
export function parseMarkdown(value: string) {
  return parser.parse(value)
}
export type Block =
  | { kind: 'markdown'; line: number; text: string }
  | { kind: 'component'; line: number; src: string; title: string }
export function blocks(text: string, file: string): Block[] {
  const lines = text.replace(/\r\n?/g, '\n').split('\n')
  const result: Block[] = []
  let buffer: string[] = [],
    fence = ''
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    if (!fence && line === ':::interactive') {
      const start = i + 1
      if (buffer.length)
        result.push({
          kind: 'markdown',
          line: start - buffer.length,
          text: buffer.join('\n'),
        })
      buffer = []
      const src = /^src: (.+)$/.exec(lines[++i] ?? '')?.[1]
      const title = /^title: (.{1,180})$/.exec(lines[++i] ?? '')?.[1]
      if (
        !src ||
        !path.safeParse(src).success ||
        !title ||
        lines[++i] !== ':::'
      )
        invalid(
          'DIRECTIVE',
          file + ' · ' + start + '行目',
          'interactive の書式が不正です',
        )
      result.push({ kind: 'component', line: start + 1, src, title })
    } else {
      const marker = /^ {0,3}(`{3,}|~{3,})/.exec(line)?.[1]
      if (marker && !fence) fence = marker
      else if (
        marker &&
        marker[0] === fence[0] &&
        marker.length >= fence.length &&
        line.trim() === marker
      )
        fence = ''
      buffer.push(line)
    }
  }
  if (buffer.length)
    result.push({
      kind: 'markdown',
      line: lines.length - buffer.length + 1,
      text: buffer.join('\n'),
    })
  return result
}
export function checkMarkdown(
  value: string,
  file: string,
  image: (src: string) => void,
  offset = 0,
) {
  function walk(node: Root | RootContent, depth: number) {
    const location = node.position
      ? file +
        ' · ' +
        (offset + node.position.start.line) +
        '行' +
        node.position.start.column +
        '列'
      : file
    if (depth > 32) invalid('MARKDOWN', location, '入れ子が深すぎます')
    if (
      [
        'html',
        'link',
        'definition',
        'linkReference',
        'imageReference',
        'footnoteDefinition',
        'footnoteReference',
      ].includes(node.type)
    )
      invalid('MARKDOWN', location, 'HTML・リンク・参照記法は使用できません')
    if (node.type === 'image') image(node.url)
    if ('children' in node)
      node.children.forEach((child) => walk(child, depth + 1))
  }
  walk(parseMarkdown(value), 0)
}
