import type { AttrValue, Item } from '../types'
import { unmarshalValue } from '../marshalling/marshal'

export interface ExpressionContext {
  names?: Record<string, string>
  values?: Record<string, AttrValue>
  item?: Item
}

type Token = { type: 'ident' | 'placeholder' | 'value' | 'punct' | 'string' | 'number' | 'keyword'; text: string }

const COMPARATORS = new Set(['=', '<>', '<', '<=', '>', '>='])
const KEYWORDS = new Set([
  'AND',
  'OR',
  'NOT',
  'BETWEEN',
  'IN',
  'SET',
  'REMOVE',
  'ADD',
  'DELETE',
])

function tokenize(input: string): Token[] {
  const tokens: Token[] = []
  let i = 0
  while (i < input.length) {
    const ch = input[i]
    if (/\s/.test(ch)) {
      i++
      continue
    }
    if (ch === '#') {
      let j = i + 1
      while (j < input.length && /[A-Za-z0-9_]/.test(input[j])) j++
      tokens.push({ type: 'placeholder', text: input.slice(i, j) })
      i = j
      continue
    }
    if (ch === ':') {
      let j = i + 1
      while (j < input.length && /[A-Za-z0-9_]/.test(input[j])) j++
      tokens.push({ type: 'value', text: input.slice(i, j) })
      i = j
      continue
    }
    if (ch === "'" || ch === '"') {
      let j = i + 1
      while (j < input.length && input[j] !== ch) j++
      tokens.push({ type: 'string', text: input.slice(i + 1, j) })
      i = j + 1
      continue
    }
    if (/[0-9]/.test(ch)) {
      let j = i
      while (j < input.length && /[0-9.]/.test(input[j])) j++
      tokens.push({ type: 'number', text: input.slice(i, j) })
      i = j
      continue
    }
    if (/[A-Za-z_]/.test(ch)) {
      let j = i
      while (j < input.length && /[A-Za-z0-9_.]/.test(input[j])) j++
      const word = input.slice(i, j)
      tokens.push({ type: KEYWORDS.has(word.toUpperCase()) ? 'keyword' : 'ident', text: word })
      i = j
      continue
    }
    if ('()[],'.includes(ch)) {
      tokens.push({ type: 'punct', text: ch })
      i++
      continue
    }
    if (ch === '=' && input[i + 1] === '=') {
      tokens.push({ type: 'punct', text: '=' })
      i += 2
      continue
    }
    if ('<>'.includes(ch)) {
      tokens.push({ type: 'punct', text: ch })
      i++
      continue
    }
    if ('=!<'.includes(ch)) {
      let op = ch
      if (input[i + 1] === '=') op += '='
      tokens.push({ type: 'punct', text: op === '!=' ? '<>' : op })
      i += op.length
      continue
    }
    if ('-+*/'.includes(ch)) {
      tokens.push({ type: 'punct', text: ch })
      i++
      continue
    }
    throw new Error(`Unexpected character "${ch}" in expression`)
  }
  return tokens
}

type Node =
  | { kind: 'attr'; path: string[] }
  | { kind: 'literal'; value: unknown }
  | { kind: 'cmp'; op: string; left: Node; right: Node }
  | { kind: 'between'; subject: Node; low: Node; high: Node }
  | { kind: 'in'; subject: Node; list: Node[] }
  | { kind: 'func'; name: string; args: Node[] }
  | { kind: 'and'; left: Node; right: Node }
  | { kind: 'or'; left: Node; right: Node }
  | { kind: 'not'; operand: Node }

class Parser {
  private pos = 0
  private tokens: Token[]
  private ctx: ExpressionContext
  constructor(tokens: Token[], ctx: ExpressionContext) {
    this.tokens = tokens
    this.ctx = ctx
  }

  private peek(): Token | undefined {
    return this.tokens[this.pos]
  }
  private next(): Token {
    return this.tokens[this.pos++]
  }
  private expectPunct(text: string) {
    const t = this.next()
    if (!t || t.text !== text) throw new Error(`Expected "${text}" but found "${t?.text ?? 'end'}"`)
  }

  parseCondition(): Node {
    const node = this.parseOr()
    if (this.pos < this.tokens.length) {
      throw new Error(`Unexpected token "${this.peek()?.text}"`)
    }
    return node
  }

  private parseOr(): Node {
    let left = this.parseAnd()
    while (this.peek()?.type === 'keyword' && this.peek()!.text.toUpperCase() === 'OR') {
      this.next()
      const right = this.parseAnd()
      left = { kind: 'or', left, right }
    }
    return left
  }

  private parseAnd(): Node {
    let left = this.parseNot()
    while (this.peek()?.type === 'keyword' && this.peek()!.text.toUpperCase() === 'AND') {
      this.next()
      const right = this.parseNot()
      left = { kind: 'and', left, right }
    }
    return left
  }

  private parseNot(): Node {
    const t = this.peek()
    if (t?.type === 'keyword' && t.text.toUpperCase() === 'NOT') {
      this.next()
      return { kind: 'not', operand: this.parsePrimary() }
    }
    return this.parseComparison()
  }

  private parseComparison(): Node {
    const left = this.parsePrimary()
    const t = this.peek()
    if (!t) return left
    if (t.type === 'keyword') {
      const kw = t.text.toUpperCase()
      if (kw === 'BETWEEN') {
        this.next()
        const low = this.parsePrimary()
        const andTok = this.next()
        if (andTok?.text.toUpperCase() !== 'AND') throw new Error('BETWEEN requires AND')
        const high = this.parsePrimary()
        return { kind: 'between', subject: left, low, high }
      }
      if (kw === 'IN') {
        this.next()
        this.expectPunct('(')
        const list: Node[] = [this.parsePrimary()]
        while (this.peek()?.text === ',') {
          this.next()
          list.push(this.parsePrimary())
        }
        this.expectPunct(')')
        return { kind: 'in', subject: left, list }
      }
    }
    if (t.type === 'punct' && (COMPARATORS.has(t.text) || ['!=', '=='].includes(t.text))) {
      this.next()
      const right = this.parsePrimary()
      const op = t.text === '==' ? '=' : t.text === '!=' ? '<>' : t.text
      return { kind: 'cmp', op, left, right }
    }
    return left
  }

  private parsePrimary(): Node {
    const t = this.next()
    if (!t) throw new Error('Unexpected end of expression')
    if (t.text === '(') {
      const inner = this.parseOr()
      this.expectPunct(')')
      return inner
    }
    if (t.type === 'placeholder') {
      const real = this.ctx.names?.[t.text]
      if (real === undefined) throw new Error(`Expression attribute name ${t.text} is not defined`)
      return { kind: 'attr', path: real.split('.') }
    }
    if (t.type === 'value') {
      const val = this.ctx.values?.[t.text]
      if (val === undefined) throw new Error(`Expression attribute value ${t.text} is not defined`)
      return { kind: 'literal', value: unmarshalValue(val) }
    }
    if (t.type === 'string') return { kind: 'literal', value: t.text }
    if (t.type === 'number') return { kind: 'literal', value: Number(t.text) }
    if (t.type === 'ident') {
      const next = this.peek()
      if (next?.text === '(') {
        this.next()
        const args: Node[] = []
        if (this.peek()?.text !== ')') {
          args.push(this.parsePrimary())
          while (this.peek()?.text === ',') {
            this.next()
            args.push(this.parsePrimary())
          }
        }
        this.expectPunct(')')
        return { kind: 'func', name: t.text, args }
      }
      return { kind: 'attr', path: t.text.split('.') }
    }
    throw new Error(`Unexpected token "${t.text}"`)
  }
}

function resolveAttr(item: Item | undefined, path: string[]): unknown {
  if (!item) return undefined
  let current: AttrValue | undefined = item[path[0]]
  for (let i = 1; i < path.length && current; i++) {
    if ('M' in current) current = current.M[path[i]]
    else return undefined
  }
  return current ? unmarshalValue(current) : undefined
}

function compareValues(a: unknown, b: unknown, op: string): boolean {
  if (op === '=') return deepEqual(a, b)
  if (op === '<>') return !deepEqual(a, b)
  if (typeof a === 'number' && typeof b === 'number') {
    if (op === '<') return a < b
    if (op === '<=') return a <= b
    if (op === '>') return a > b
    if (op === '>=') return a >= b
  }
  if (typeof a === 'string' && typeof b === 'string') {
    if (op === '<') return a < b
    if (op === '<=') return a <= b
    if (op === '>') return a > b
    if (op === '>=') return a >= b
  }
  return false
}

function deepEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (a instanceof Set && b instanceof Set) {
    if (a.size !== b.size) return false
    for (const v of a) if (!b.has(v)) return false
    return true
  }
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((v, i) => deepEqual(v, b[i]))
  }
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    const ak = Object.keys(a as object)
    const bk = Object.keys(b as object)
    return ak.length === bk.length && ak.every((k) => deepEqual((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]))
  }
  return false
}

function evalNode(node: Node, item: Item | undefined): unknown {
  switch (node.kind) {
    case 'attr':
      return resolveAttr(item, node.path)
    case 'literal':
      return node.value
    case 'and':
      return Boolean(evalNode(node.left, item)) && Boolean(evalNode(node.right, item))
    case 'or':
      return Boolean(evalNode(node.left, item)) || Boolean(evalNode(node.right, item))
    case 'not':
      return !evalNode(node.operand, item)
    case 'cmp':
      return compareValues(evalNode(node.left, item), evalNode(node.right, item), node.op)
    case 'between': {
      const subject = evalNode(node.subject, item)
      return compareValues(subject, evalNode(node.low, item), '>=') && compareValues(subject, evalNode(node.high, item), '<=')
    }
    case 'in': {
      const subject = evalNode(node.subject, item)
      return node.list.some((n) => deepEqual(subject, evalNode(n, item)))
    }
    case 'func':
      return evalFunction(node.name, node.args, item)
  }
}

function evalFunction(name: string, args: Node[], item: Item | undefined): unknown {
  const attrPath = (n: Node): string[] | null => (n.kind === 'attr' ? n.path : null)
  switch (name) {
    case 'attribute_exists': {
      const path = attrPath(args[0])
      return path ? resolveAttr(item, path) !== undefined : false
    }
    case 'attribute_not_exists': {
      const path = attrPath(args[0])
      return path ? resolveAttr(item, path) === undefined : false
    }
    case 'attribute_type': {
      const path = attrPath(args[0])
      if (!path || !item) return false
      const raw = resolveAttr(item, path)
      const expected = evalNode(args[1], item)
      if (raw === undefined) return false
      return typeName(raw) === expected
    }
    case 'begins_with': {
      const a = evalNode(args[0], item)
      const b = evalNode(args[1], item)
      return typeof a === 'string' && typeof b === 'string' && a.startsWith(b)
    }
    case 'contains': {
      const a = evalNode(args[0], item)
      const b = evalNode(args[1], item)
      if (typeof a === 'string' && typeof b === 'string') return a.includes(b)
      if (Array.isArray(a)) return a.some((v) => deepEqual(v, b))
      if (a instanceof Set) return a.has(b)
      return false
    }
    case 'size': {
      const v = evalNode(args[0], item)
      if (typeof v === 'string') return v.length
      if (Array.isArray(v)) return v.length
      if (v instanceof Set) return v.size
      if (v && typeof v === 'object') return Object.keys(v).length
      return 0
    }
    default:
      throw new Error(`Invalid function name; function: ${name}`)
  }
}

function typeName(value: unknown): string {
  if (typeof value === 'string') return 'S'
  if (typeof value === 'number') return 'N'
  if (typeof value === 'boolean') return 'BOOL'
  if (value === null) return 'NULL'
  if (value instanceof Uint8Array) return 'B'
  if (Array.isArray(value)) return 'L'
  if (value instanceof Set) return 'SS'
  if (value && typeof value === 'object') return 'M'
  return 'NULL'
}

export function evaluateCondition(expression: string, ctx: ExpressionContext): boolean {
  const tokens = tokenize(expression)
  const parser = new Parser(tokens, ctx)
  const node = parser.parseCondition()
  return Boolean(evalNode(node, ctx.item))
}

export function assertNoUnusedPlaceholders(expression: string, ctx: ExpressionContext) {
  const tokens = tokenize(expression)
  const usedNames = new Set<string>()
  const usedValues = new Set<string>()
  for (const t of tokens) {
    if (t.type === 'placeholder') usedNames.add(t.text)
    if (t.type === 'value') usedValues.add(t.text)
  }
  for (const key of Object.keys(ctx.names ?? {})) {
    if (!usedNames.has(key)) {
      throw new Error(`Value provided in ExpressionAttributeNames unused in expressions: keys: {${key}}`)
    }
  }
  for (const key of Object.keys(ctx.values ?? {})) {
    if (!usedValues.has(key)) {
      throw new Error(`Value provided in ExpressionAttributeValues unused in expressions: keys: {${key}}`)
    }
  }
}

export interface KeyConditionResult {
  hash: { attr: string; value: unknown }
  range?: {
    op: '=' | '<' | '<=' | '>' | '>=' | 'between' | 'begins_with'
    low?: unknown
    high?: unknown
  }
}

export function evaluateKeyCondition(expression: string, ctx: ExpressionContext): KeyConditionResult {
  const tokens = tokenize(expression)
  const parser = new Parser(tokens, ctx)
  const node = parser.parseCondition()
  return extractKeyCondition(node)
}

function extractKeyCondition(node: Node): KeyConditionResult {
  if (node.kind === 'and') {
    const left = tryExtract(node.left)
    const right = tryExtract(node.right)
    if (left?.range && right?.hash) return { hash: right.hash, range: left.range }
    if (right?.range && left?.hash) return { hash: left.hash, range: right.range }
    if (left?.hash && right?.hash) throw new Error('Query key condition not supported: multiple partition key conditions')
    if (left?.range || right?.range) throw new Error('Query key condition not supported: sort key condition requires partition key')
    throw new Error('Query key condition not supported')
  }
  const single = tryExtract(node)
  if (!single) throw new Error('Invalid KeyConditionExpression: only partition key and sort key comparisons are supported')
  return single
}

function tryExtract(node: Node): KeyConditionResult | null {
  if (node.kind === 'cmp' && node.left.kind === 'attr' && node.right.kind === 'literal') {
    const attr = node.left.path[node.left.path.length - 1]
    if (node.op === '=') return { hash: { attr, value: node.right.value } }
    return { hash: { attr, value: undefined }, range: { op: node.op as '=' | '<' | '<=' | '>' | '>=', low: node.right.value } }
  }
  if (node.kind === 'between' && node.subject.kind === 'attr' && node.low.kind === 'literal' && node.high.kind === 'literal') {
    const attr = node.subject.path[node.subject.path.length - 1]
    return { hash: { attr, value: undefined }, range: { op: 'between', low: node.low.value, high: node.high.value } }
  }
  if (
    node.kind === 'func' &&
    node.name === 'begins_with' &&
    node.args[0]?.kind === 'attr' &&
    node.args[1]?.kind === 'literal'
  ) {
    const attr = (node.args[0] as { path: string[] }).path
    return {
      hash: { attr: attr[attr.length - 1], value: undefined },
      range: { op: 'begins_with', low: (node.args[1] as { value: unknown }).value },
    }
  }
  return null
}

export function keyConditionUsesHashOnly(result: KeyConditionResult): boolean {
  return result.range === undefined
}

export function matchesRange(value: unknown, range: NonNullable<KeyConditionResult['range']>): boolean {
  switch (range.op) {
    case '=':
      return deepEqual(value, range.low)
    case '<':
      return compareValues(value, range.low, '<')
    case '<=':
      return compareValues(value, range.low, '<=')
    case '>':
      return compareValues(value, range.low, '>')
    case '>=':
      return compareValues(value, range.low, '>=')
    case 'between':
      return compareValues(value, range.low, '>=') && compareValues(value, range.high, '<=')
    case 'begins_with':
      return typeof value === 'string' && typeof range.low === 'string' && value.startsWith(range.low)
  }
}

export { deepEqual, compareValues }
