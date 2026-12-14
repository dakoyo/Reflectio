import type { Binary } from '../rpf/binary'
import { Fragment, createElement, useMemo, type ReactNode } from 'react'
import type { RootContent } from 'mdast'
import katex from 'katex'
import 'katex/dist/katex.min.css'
import { parseMarkdown } from '../rpf/markdown'
import { LocalImage } from './common'
function render(node: RootContent, images: Record<string, Binary>): ReactNode {
  const kids =
    'children' in node
      ? node.children.map((c, i) => (
          <Fragment key={i}>{render(c, images)}</Fragment>
        ))
      : null
  switch (node.type) {
    case 'text':
      return node.value
    case 'paragraph':
      return <p>{kids}</p>
    case 'heading':
      return createElement('h' + Math.max(2, node.depth), {}, kids)
    case 'strong':
      return <strong>{kids}</strong>
    case 'emphasis':
      return <em>{kids}</em>
    case 'delete':
      return <del>{kids}</del>
    case 'blockquote':
      return <blockquote>{kids}</blockquote>
    case 'list':
      return node.ordered ? (
        <ol start={node.start ?? 1}>{kids}</ol>
      ) : (
        <ul>{kids}</ul>
      )
    case 'listItem':
      return <li>{kids}</li>
    case 'break':
      return <br />
    case 'thematicBreak':
      return <hr />
    case 'inlineCode':
      return <code>{node.value}</code>
    case 'code':
      return (
        <pre>
          <code>{node.value}</code>
        </pre>
      )
    case 'image':
      return Object.hasOwn(images, node.url) ? (
        <LocalImage blob={images[node.url]} alt={node.alt ?? ''} />
      ) : (
        <span>{node.alt}</span>
      )
    case 'table':
      return (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                {node.children[0].children.map((c, i) => (
                  <th key={i}>{render(c, images)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {node.children.slice(1).map((r, i) => (
                <tr key={i}>
                  {r.children.map((c, j) => (
                    <td key={j}>{render(c, images)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )
    case 'tableCell':
      return kids
    case 'math':
    case 'inlineMath': {
      const html = katex.renderToString(node.value, {
        displayMode: node.type === 'math',
        trust: false,
        strict: 'error',
        throwOnError: false,
        maxExpand: 100,
        maxSize: 10,
      })
      return <span dangerouslySetInnerHTML={{ __html: html }} />
    }
    default:
      return null
  }
}
export function Markdown({
  text,
  images,
}: {
  text: string
  images: Record<string, Binary>
}) {
  const nodes = useMemo(
    () =>
      parseMarkdown(text).children.map((n, i) => (
        <Fragment key={i}>{render(n, images)}</Fragment>
      )),
    [text, images],
  )
  return <div className="prose">{nodes}</div>
}
