import { fail } from '../shared/errors.ts'
export function rule(node: any, choices: Record<string, unknown>): boolean {
  if (!node || typeof node !== 'object' || Array.isArray(node)) fail('INVALID_RULE')
  const keys = Object.keys(node)
  if (keys.length === 1 && ['all', 'any', 'not'].includes(keys[0]!)) {
    if (node.not !== undefined) return !rule(node.not, choices)
    const array = node.all ?? node.any
    if (!Array.isArray(array) || !array.length) fail('INVALID_RULE')
    const values = array.map((n: any) => rule(n, choices))
    return node.all ? values.every(Boolean) : values.some(Boolean)
  }
  if (keys.some(k => !['field', 'op', 'value'].includes(k)) || !Object.hasOwn(choices, node.field)) fail('INVALID_RULE')
  const a = choices[node.field], b = node.value
  if (node.op === 'in') { if (!Array.isArray(b) || b.some(v => typeof v !== typeof a)) fail('INVALID_RULE'); return b.includes(a) }
  if (typeof a !== typeof b || !['string', 'number', 'boolean'].includes(typeof a)) fail('INVALID_RULE')
  switch (node.op) {
    case 'eq': return a === b
    case 'neq': return a !== b
    case 'gt': case 'gte': case 'lt': case 'lte': {
      if (typeof a !== 'number' || typeof b !== 'number') fail('INVALID_RULE')
      return node.op === 'gt' ? a > b : node.op === 'gte' ? a >= b : node.op === 'lt' ? a < b : a <= b
    }
    default: fail('INVALID_RULE')
  }
}
export function combinations(axes: Record<string, unknown[]>, limit = 4096): Record<string, unknown>[] {
  let result: Record<string, unknown>[] = [{}]
  if (!Object.keys(axes).length) fail('INVALID_MATRIX')
  for (const [key, values] of Object.entries(axes)) {
    if (!Array.isArray(values) || !values.length || values.some(v => !['string', 'number', 'boolean'].includes(typeof v))) fail('INVALID_MATRIX')
    if (result.length * values.length > limit) fail('COMBINATION_LIMIT')
    result = result.flatMap(previous => values.map(value => ({ ...previous, [key]: value })))
  }
  return result
}
