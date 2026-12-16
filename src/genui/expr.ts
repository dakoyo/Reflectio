const MAX_EXPR_LENGTH = 400
const MAX_TOKENS = 128
const MAX_DEPTH = 24
const MAX_EVAL_STEPS = 256

type Token =
  | { kind: 'num'; value: number }
  | { kind: 'id'; value: string }
  | { kind: 'op'; value: string }
  | { kind: 'punct'; value: '(' | ')' | ',' | '?' | ':' }
  | { kind: 'eof' }

export type ExprNode =
  | { kind: 'num'; value: number }
  | { kind: 'var'; name: string }
  | { kind: 'unary'; op: '+' | '-' | '!'; arg: ExprNode }
  | { kind: 'binary'; op: string; left: ExprNode; right: ExprNode }
  | { kind: 'ternary'; test: ExprNode; yes: ExprNode; no: ExprNode }
  | { kind: 'call'; name: string; args: ExprNode[] }

const CONSTANTS: Record<string, number> = {
  PI: Math.PI,
  E: Math.E,
}

type FnDef = {
  min: number
  max: number
  fn: (...args: number[]) => number
}

const FUNCTIONS: Record<string, FnDef> = {
  min: { min: 2, max: 8, fn: (...a) => Math.min(...a) },
  max: { min: 2, max: 8, fn: (...a) => Math.max(...a) },
  abs: { min: 1, max: 1, fn: (a) => Math.abs(a) },
  floor: { min: 1, max: 1, fn: (a) => Math.floor(a) },
  ceil: { min: 1, max: 1, fn: (a) => Math.ceil(a) },
  round: { min: 1, max: 1, fn: (a) => Math.round(a) },
  sqrt: { min: 1, max: 1, fn: (a) => Math.sqrt(a) },
  pow: { min: 2, max: 2, fn: (a, b) => Math.pow(a, b) },
  log: { min: 1, max: 1, fn: (a) => Math.log(a) },
  log2: { min: 1, max: 1, fn: (a) => Math.log2(a) },
  log10: { min: 1, max: 1, fn: (a) => Math.log10(a) },
  exp: { min: 1, max: 1, fn: (a) => Math.exp(a) },
  sin: { min: 1, max: 1, fn: (a) => Math.sin(a) },
  cos: { min: 1, max: 1, fn: (a) => Math.cos(a) },
  tan: { min: 1, max: 1, fn: (a) => Math.tan(a) },
  clamp: {
    min: 3,
    max: 3,
    fn: (v, lo, hi) => Math.min(Math.max(v, lo), hi),
  },
}

const TWO_CHAR_OPS = new Set(['==', '!=', '<=', '>=', '&&', '||'])
const ONE_CHAR_OPS = new Set(['+', '-', '*', '/', '%', '^', '<', '>', '!'])

function tokenize(source: string): Token[] {
  if (source.length === 0 || source.length > MAX_EXPR_LENGTH)
    throw new Error('式の長さが範囲外です')
  const tokens: Token[] = []
  let i = 0
  while (i < source.length) {
    const ch = source[i]
    if (/\s/.test(ch)) {
      i++
      continue
    }
    if (tokens.length >= MAX_TOKENS) throw new Error('式が長すぎます')
    if (/[0-9.]/.test(ch)) {
      const match = /^(?:\d+(?:\.\d+)?|\.\d+)(?:[eE][+-]?\d+)?/.exec(
        source.slice(i),
      )
      if (!match) throw new Error(`不正な数値です: ${source.slice(i, i + 8)}`)
      const num = Number(match[0])
      if (!Number.isFinite(num)) throw new Error('有限な数値が必要です')
      tokens.push({ kind: 'num', value: num })
      i += match[0].length
      continue
    }
    if (/[a-zA-Z_]/.test(ch)) {
      const match = /^[a-zA-Z_][a-zA-Z0-9_]*/.exec(source.slice(i))!
      tokens.push({ kind: 'id', value: match[0] })
      i += match[0].length
      continue
    }
    const two = source.slice(i, i + 2)
    if (TWO_CHAR_OPS.has(two)) {
      tokens.push({ kind: 'op', value: two })
      i += 2
      continue
    }
    if (ONE_CHAR_OPS.has(ch)) {
      tokens.push({ kind: 'op', value: ch })
      i++
      continue
    }
    if (ch === '(' || ch === ')' || ch === ',' || ch === '?' || ch === ':') {
      tokens.push({ kind: 'punct', value: ch })
      i++
      continue
    }
    throw new Error(`許可されていない文字です: ${ch}`)
  }
  tokens.push({ kind: 'eof' })
  return tokens
}

export function parseExpression(source: string): ExprNode {
  const tokens = tokenize(source.trim())
  let pos = 0

  const peek = () => tokens[pos]
  const next = () => tokens[pos++]

  function guard(depth: number) {
    if (depth > MAX_DEPTH) throw new Error('式の入れ子が深すぎます')
  }

  function parseTernary(depth: number): ExprNode {
    guard(depth)
    const test = parseOr(depth)
    if (peek().kind === 'punct' && (peek() as { value: string }).value === '?') {
      next()
      const yes = parseTernary(depth + 1)
      const colon = next()
      if (colon.kind !== 'punct' || colon.value !== ':')
        throw new Error('三項演算子に : が必要です')
      const no = parseTernary(depth + 1)
      return { kind: 'ternary', test, yes, no }
    }
    return test
  }

  function parseOr(depth: number): ExprNode {
    let node = parseAnd(depth)
    while (peek().kind === 'op' && (peek() as { value: string }).value === '||') {
      next()
      node = { kind: 'binary', op: '||', left: node, right: parseAnd(depth) }
    }
    return node
  }

  function parseAnd(depth: number): ExprNode {
    let node = parseEquality(depth)
    while (peek().kind === 'op' && (peek() as { value: string }).value === '&&') {
      next()
      node = {
        kind: 'binary',
        op: '&&',
        left: node,
        right: parseEquality(depth),
      }
    }
    return node
  }

  function parseEquality(depth: number): ExprNode {
    let node = parseCompare(depth)
    while (
      peek().kind === 'op' &&
      ['==', '!='].includes((peek() as { value: string }).value)
    ) {
      const op = (next() as { value: string }).value
      node = { kind: 'binary', op, left: node, right: parseCompare(depth) }
    }
    return node
  }

  function parseCompare(depth: number): ExprNode {
    let node = parseAdd(depth)
    while (
      peek().kind === 'op' &&
      ['<', '<=', '>', '>='].includes((peek() as { value: string }).value)
    ) {
      const op = (next() as { value: string }).value
      node = { kind: 'binary', op, left: node, right: parseAdd(depth) }
    }
    return node
  }

  function parseAdd(depth: number): ExprNode {
    let node = parseMul(depth)
    while (
      peek().kind === 'op' &&
      ['+', '-'].includes((peek() as { value: string }).value)
    ) {
      const op = (next() as { value: string }).value
      node = { kind: 'binary', op, left: node, right: parseMul(depth) }
    }
    return node
  }

  function parseMul(depth: number): ExprNode {
    let node = parseUnary(depth)
    while (
      peek().kind === 'op' &&
      ['*', '/', '%'].includes((peek() as { value: string }).value)
    ) {
      const op = (next() as { value: string }).value
      node = { kind: 'binary', op, left: node, right: parseUnary(depth) }
    }
    return node
  }

  function parseUnary(depth: number): ExprNode {
    guard(depth)
    if (
      peek().kind === 'op' &&
      ['+', '-', '!'].includes((peek() as { value: string }).value)
    ) {
      const op = (next() as { value: '+' | '-' | '!' }).value
      return { kind: 'unary', op, arg: parseUnary(depth + 1) }
    }
    return parsePow(depth)
  }

  function parsePow(depth: number): ExprNode {
    guard(depth)
    const left = parsePrimary(depth)
    if (peek().kind === 'op' && (peek() as { value: string }).value === '^') {
      next()
      return {
        kind: 'binary',
        op: '^',
        left,
        right: parseUnary(depth + 1),
      }
    }
    return left
  }

  function parsePrimary(depth: number): ExprNode {
    guard(depth)
    const tok = next()
    if (tok.kind === 'num') return { kind: 'num', value: tok.value }
    if (tok.kind === 'id') {
      if (
        peek().kind === 'punct' &&
        (peek() as { value: string }).value === '('
      ) {
        if (!Object.hasOwn(FUNCTIONS, tok.value))
          throw new Error(`未対応の関数です: ${tok.value}`)
        const def = FUNCTIONS[tok.value]
        next()
        const args: ExprNode[] = []
        if (
          !(
            peek().kind === 'punct' &&
            (peek() as { value: string }).value === ')'
          )
        ) {
          for (;;) {
            args.push(parseTernary(depth + 1))
            if (
              peek().kind === 'punct' &&
              (peek() as { value: string }).value === ','
            ) {
              next()
              continue
            }
            break
          }
        }
        const close = next()
        if (close.kind !== 'punct' || close.value !== ')')
          throw new Error('関数の閉じ括弧 ) がありません')
        if (args.length < def.min || args.length > def.max)
          throw new Error(`関数 ${tok.value} の引数の数が不正です`)
        return { kind: 'call', name: tok.value, args }
      }
      if (Object.hasOwn(CONSTANTS, tok.value))
        return { kind: 'num', value: CONSTANTS[tok.value] }
      return { kind: 'var', name: tok.value }
    }
    if (tok.kind === 'punct' && tok.value === '(') {
      const inner = parseTernary(depth + 1)
      const close = next()
      if (close.kind !== 'punct' || close.value !== ')')
        throw new Error('閉じ括弧 ) がありません')
      return inner
    }
    throw new Error('式の構文が不正です')
  }

  const root = parseTernary(0)
  if (peek().kind !== 'eof') throw new Error('式の末尾に余分なトークンがあります')
  return root
}

export function collectVariables(node: ExprNode, out = new Set<string>()) {
  switch (node.kind) {
    case 'var':
      out.add(node.name)
      break
    case 'unary':
      collectVariables(node.arg, out)
      break
    case 'binary':
      collectVariables(node.left, out)
      collectVariables(node.right, out)
      break
    case 'ternary':
      collectVariables(node.test, out)
      collectVariables(node.yes, out)
      collectVariables(node.no, out)
      break
    case 'call':
      for (const arg of node.args) collectVariables(arg, out)
      break
  }
  return out
}

export function evaluateExpression(
  node: ExprNode,
  vars: Record<string, number>,
): number {
  let steps = 0
  function evalNode(n: ExprNode): number {
    if (++steps > MAX_EVAL_STEPS) return Number.NaN
    switch (n.kind) {
      case 'num':
        return n.value
      case 'var':
        return Object.hasOwn(vars, n.name) ? vars[n.name] : Number.NaN
      case 'unary': {
        const v = evalNode(n.arg)
        if (n.op === '+') return +v
        if (n.op === '-') return -v
        return v === 0 ? 1 : 0
      }
      case 'ternary':
        return evalNode(n.test) !== 0 ? evalNode(n.yes) : evalNode(n.no)
      case 'binary': {
        if (n.op === '&&')
          return evalNode(n.left) !== 0 && evalNode(n.right) !== 0 ? 1 : 0
        if (n.op === '||')
          return evalNode(n.left) !== 0 || evalNode(n.right) !== 0 ? 1 : 0
        const l = evalNode(n.left)
        const r = evalNode(n.right)
        switch (n.op) {
          case '+':
            return l + r
          case '-':
            return l - r
          case '*':
            return l * r
          case '/':
            return r === 0 ? Number.NaN : l / r
          case '%':
            return r === 0 ? Number.NaN : l % r
          case '^':
            return Math.pow(l, r)
          case '==':
            return l === r ? 1 : 0
          case '!=':
            return l !== r ? 1 : 0
          case '<':
            return l < r ? 1 : 0
          case '<=':
            return l <= r ? 1 : 0
          case '>':
            return l > r ? 1 : 0
          case '>=':
            return l >= r ? 1 : 0
          default:
            return Number.NaN
        }
      }
      case 'call': {
        if (!Object.hasOwn(FUNCTIONS, n.name)) return Number.NaN
        const def = FUNCTIONS[n.name]
        return def.fn(...n.args.map(evalNode))
      }
    }
  }
  return evalNode(node)
}

export function formatNumber(value: number, decimals?: number): string {
  if (!Number.isFinite(value)) return '—'
  if (decimals !== undefined) {
    const fixed = value.toFixed(decimals)
    return fixed === '-0' || /^-0\.0+$/.test(fixed)
      ? fixed.slice(1)
      : fixed
  }
  const rounded = Math.round(value * 10000) / 10000
  return Object.is(rounded, -0) ? '0' : String(rounded)
}
