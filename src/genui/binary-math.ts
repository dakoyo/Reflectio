import type { LogicSpec } from '../rpf/schema'
export function evalGate(op: LogicSpec['gates'][number]['op'], vals: boolean[]) {
  const [a, b = false] = vals
  switch (op) {
    case 'NOT':
      return !a
    case 'AND':
      return a && b
    case 'OR':
      return a || b
    case 'NAND':
      return !(a && b)
    case 'NOR':
      return !(a || b)
    case 'XOR':
      return a !== b
    case 'XNOR':
      return a === b
  }
}

export function formatBinary(value: number, width: number) {
  return value
    .toString(2)
    .padStart(width, '0')
    .replace(/(.{4})(?=.)/g, '$1 ')
}

export function signedValue(value: number, width: number) {
  const signBit = 1 << (width - 1)
  return value & signBit ? value - (1 << width) : value
}
