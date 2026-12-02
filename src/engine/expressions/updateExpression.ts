import type { AttrValue, Item } from '../types'
import { marshalValue, unmarshalValue } from '../marshalling/marshal'
import { ValidationException } from '../errors/DynamoErrors'

export interface UpdateContext {
  names?: Record<string, string>
  values?: Record<string, AttrValue>
}

type SetOperand =
  | { kind: 'value'; placeholder: string }
  | { kind: 'path'; path: string[] }
  | { kind: 'plus'; left: SetOperand; right: SetOperand }
  | { kind: 'minus'; left: SetOperand; right: SetOperand }
  | { kind: 'if_not_exists'; path: string[]; fallback: SetOperand }
  | { kind: 'list_append'; a: SetOperand; b: SetOperand }

interface ParsedUpdate {
  sets: { path: string[]; operand: SetOperand }[]
  removes: string[][]
  adds: { path: string[]; placeholder: string }[]
  deletes: { path: string[]; placeholder: string }[]
}

function splitTopLevel(input: string, sep = ','): string[] {
  const parts: string[] = []
  let depth = 0
  let current = ''
  for (const ch of input) {
    if (ch === '(') depth++
    if (ch === ')') depth--
    if (ch === sep && depth === 0) {
      parts.push(current.trim())
      current = ''
    } else {
      current += ch
    }
  }
  if (current.trim()) parts.push(current.trim())
  return parts
}

function resolveName(token: string, ctx: UpdateContext): string[] {
  const clean = token.trim()
  const real = clean.startsWith('#') ? ctx.names?.[clean] : clean
  if (real === undefined) throw new ValidationException(`Invalid UpdateExpression: An expression attribute name used in the document path is not defined; attribute name: ${clean}`)
  return real.split('.')
}

class SetOperandParser {
  private pos = 0
  private input: string
  private ctx: UpdateContext
  constructor(input: string, ctx: UpdateContext) {
    this.input = input
    this.ctx = ctx
  }

  private skipWs() {
    while (this.pos < this.input.length && /\s/.test(this.input[this.pos])) this.pos++
  }

  parse(): SetOperand {
    const node = this.parseAdditive()
    this.skipWs()
    if (this.pos < this.input.length) {
      throw new ValidationException(`Invalid UpdateExpression: Syntax error; token: "${this.input.slice(this.pos)}"`)
    }
    return node
  }

  private parseAdditive(): SetOperand {
    let left = this.parsePrimary()
    for (;;) {
      this.skipWs()
      const ch = this.input[this.pos]
      if (ch === '+') {
        this.pos++
        left = { kind: 'plus', left, right: this.parsePrimary() }
      } else if (ch === '-') {
        this.pos++
        left = { kind: 'minus', left, right: this.parsePrimary() }
      } else break
    }
    return left
  }

  private parsePrimary(): SetOperand {
    this.skipWs()
    if (this.input.startsWith('if_not_exists(', this.pos)) {
      this.pos += 'if_not_exists('.length
      const path = this.parsePath()
      this.skipWs()
      if (this.input[this.pos] !== ',') throw new ValidationException('Invalid UpdateExpression: if_not_exists requires two arguments')
      this.pos++
      const fallback = this.parseAdditive()
      this.skipWs()
      if (this.input[this.pos] !== ')') throw new ValidationException('Invalid UpdateExpression: if_not_exists missing closing parenthesis')
      this.pos++
      return { kind: 'if_not_exists', path, fallback }
    }
    if (this.input.startsWith('list_append(', this.pos)) {
      this.pos += 'list_append('.length
      const a = this.parseAdditive()
      this.skipWs()
      if (this.input[this.pos] !== ',') throw new ValidationException('Invalid UpdateExpression: list_append requires two arguments')
      this.pos++
      const b = this.parseAdditive()
      this.skipWs()
      if (this.input[this.pos] !== ')') throw new ValidationException('Invalid UpdateExpression: list_append missing closing parenthesis')
      this.pos++
      return { kind: 'list_append', a, b }
    }
    if (this.input[this.pos] === '(') {
      this.pos++
      const inner = this.parseAdditive()
      this.skipWs()
      if (this.input[this.pos] !== ')') throw new ValidationException('Invalid UpdateExpression: missing closing parenthesis')
      this.pos++
      return inner
    }
    if (this.input[this.pos] === ':') {
      let j = this.pos + 1
      while (j < this.input.length && /[A-Za-z0-9_]/.test(this.input[j])) j++
      const ph = this.input.slice(this.pos, j)
      this.pos = j
      return { kind: 'value', placeholder: ph }
    }
    return { kind: 'path', path: this.parsePath() }
  }

  private parsePath(): string[] {
    this.skipWs()
    let j = this.pos
    while (j < this.input.length && /[#A-Za-z0-9_.]/.test(this.input[j])) j++
    const token = this.input.slice(this.pos, j)
    this.pos = j
    return resolveName(token, this.ctx)
  }
}

function splitClauses(expression: string): { verb: string; body: string }[] {
  const VERBS = ['SET', 'REMOVE', 'ADD', 'DELETE']
  const segments: { verb: string; start: number }[] = []
  let depth = 0
  let i = 0
  while (i < expression.length) {
    const ch = expression[i]
    if (ch === '(') depth++
    else if (ch === ')') depth--
    if (depth === 0 && (i === 0 || /\s/.test(expression[i - 1]))) {
      for (const v of VERBS) {
        if (expression.slice(i, i + v.length).toUpperCase() === v && !/[A-Za-z0-9_]/.test(expression[i + v.length] ?? '')) {
          if (segments.length > 0 && segments[segments.length - 1].start === i) break
          segments.push({ verb: v, start: i })
          i += v.length
          break
        }
      }
    }
    i++
  }
  if (segments.length === 0 || segments[0].start !== expression.search(/\S/)) {
    throw new ValidationException(`Invalid UpdateExpression: Syntax error; token: "${expression.trim().split(/\s/)[0]}"`)
  }
  return segments.map((seg, idx) => ({
    verb: seg.verb,
    body: expression.slice(seg.start + seg.verb.length, idx + 1 < segments.length ? segments[idx + 1].start : undefined).trim(),
  }))
}

export function parseUpdateExpression(expression: string, ctx: UpdateContext): ParsedUpdate {
  const result: ParsedUpdate = { sets: [], removes: [], adds: [], deletes: [] }
  const clauses = splitClauses(expression)
  const seen = new Set<string>()
  for (const clause of clauses) {
    const verb = clause.verb
    if (seen.has(verb)) throw new ValidationException(`Invalid UpdateExpression: The "${verb}" section can only be used once in an update expression;`)
    seen.add(verb)
    const body = clause.body
    const actions = splitTopLevel(body)
    for (const action of actions) {
      if (verb === 'SET') {
        const eq = action.indexOf('=')
        if (eq < 0) throw new ValidationException('Invalid UpdateExpression: Syntax error; missing = in SET')
        const path = resolveName(action.slice(0, eq), ctx)
        const operand = new SetOperandParser(action.slice(eq + 1), ctx).parse()
        result.sets.push({ path, operand })
      } else if (verb === 'REMOVE') {
        result.removes.push(resolveName(action, ctx))
      } else if (verb === 'ADD') {
        const parts = action.split(/\s+/)
        if (parts.length !== 2) throw new ValidationException('Invalid UpdateExpression: ADD requires a path and a value')
        result.adds.push({ path: resolveName(parts[0], ctx), placeholder: parts[1] })
      } else if (verb === 'DELETE') {
        const parts = action.split(/\s+/)
        if (parts.length !== 2) throw new ValidationException('Invalid UpdateExpression: DELETE requires a path and a value')
        result.deletes.push({ path: resolveName(parts[0], ctx), placeholder: parts[1] })
      }
    }
  }
  return result
}

function getPath(item: Item, path: string[]): AttrValue | undefined {
  let current: AttrValue | undefined = item[path[0]]
  for (let i = 1; i < path.length && current; i++) {
    if ('M' in current) current = current.M[path[i]]
    else return undefined
  }
  return current
}

function setPath(item: Item, path: string[], value: AttrValue) {
  if (path.length === 1) {
    item[path[0]] = value
    return
  }
  let current: AttrValue = item[path[0]]
  if (!current || !('M' in current)) {
    current = { M: {} }
    item[path[0]] = current
  }
  for (let i = 1; i < path.length - 1; i++) {
    const map: Record<string, AttrValue> = (current as { M: Record<string, AttrValue> }).M
    let next: AttrValue = map[path[i]]
    if (!next || !('M' in next)) {
      next = { M: {} }
      map[path[i]] = next
    }
    current = next
  }
  ;(current as { M: Record<string, AttrValue> }).M[path[path.length - 1]] = value
}

function removePath(item: Item, path: string[]) {
  if (path.length === 1) {
    delete item[path[0]]
    return
  }
  const parent = getPath(item, path.slice(0, -1))
  if (parent && 'M' in parent) delete parent.M[path[path.length - 1]]
}

function evalOperand(item: Item, operand: SetOperand, ctx: UpdateContext): AttrValue {
  switch (operand.kind) {
    case 'value': {
      const val = ctx.values?.[operand.placeholder]
      if (val === undefined) throw new ValidationException(`Invalid UpdateExpression: An expression attribute value used in expression is not defined; attribute value: ${operand.placeholder}`)
      return val
    }
    case 'path': {
      const val = getPath(item, operand.path)
      if (val === undefined) throw new ValidationException('The provided expression refers to an attribute that does not exist in the item')
      return val
    }
    case 'plus': {
      const a = evalOperand(item, operand.left, ctx)
      const b = evalOperand(item, operand.right, ctx)
      if ('N' in a && 'N' in b) return { N: String(Number(a.N) + Number(b.N)) }
      throw new ValidationException('Incorrect operand type for operator or function; operator: +')
    }
    case 'minus': {
      const a = evalOperand(item, operand.left, ctx)
      const b = evalOperand(item, operand.right, ctx)
      if ('N' in a && 'N' in b) return { N: String(Number(a.N) - Number(b.N)) }
      throw new ValidationException('Incorrect operand type for operator or function; operator: -')
    }
    case 'if_not_exists': {
      const existing = getPath(item, operand.path)
      if (existing !== undefined) return existing
      return evalOperand(item, operand.fallback, ctx)
    }
    case 'list_append': {
      const a = evalOperand(item, operand.a, ctx)
      const b = evalOperand(item, operand.b, ctx)
      if (!('L' in a) || !('L' in b)) throw new ValidationException('Incorrect operand type for operator or function; operator: list_append')
      return { L: [...a.L, ...b.L] }
    }
  }
}

export function applyUpdate(item: Item, expression: string, ctx: UpdateContext): Item {
  const parsed = parseUpdateExpression(expression, ctx)
  const next: Item = structuredClone(item)
  for (const set of parsed.sets) {
    setPath(next, set.path, evalOperand(next, set.operand, ctx))
  }
  for (const remove of parsed.removes) {
    removePath(next, remove)
  }
  for (const add of parsed.adds) {
    const delta = ctx.values?.[add.placeholder]
    if (!delta) throw new ValidationException(`Invalid UpdateExpression: value ${add.placeholder} is not defined`)
    const existing = getPath(next, add.path)
    if ('N' in delta) {
      const base = existing && 'N' in existing ? Number(existing.N) : 0
      setPath(next, add.path, { N: String(base + Number(delta.N)) })
    } else if ('SS' in delta || 'NS' in delta || 'BS' in delta) {
      if (!existing) {
        setPath(next, add.path, delta)
      } else if ('SS' in existing && 'SS' in delta) {
        setPath(next, add.path, { SS: [...new Set([...existing.SS, ...delta.SS])] })
      } else if ('NS' in existing && 'NS' in delta) {
        setPath(next, add.path, { NS: [...new Set([...existing.NS, ...delta.NS])] })
      } else {
        throw new ValidationException('An operand in the update expression has an incorrect data type')
      }
    } else {
      throw new ValidationException('ADD can only be used with Number or Set types')
    }
  }
  for (const del of parsed.deletes) {
    const delta = ctx.values?.[del.placeholder]
    if (!delta) throw new ValidationException(`Invalid UpdateExpression: value ${del.placeholder} is not defined`)
    const existing = getPath(next, del.path)
    if (!existing) continue
    if ('SS' in existing && 'SS' in delta) {
      setPath(next, del.path, { SS: existing.SS.filter((v) => !delta.SS.includes(v)) })
    } else if ('NS' in existing && 'NS' in delta) {
      setPath(next, del.path, { NS: existing.NS.filter((v) => !delta.NS.includes(v)) })
    } else {
      throw new ValidationException('DELETE can only be used with Set types')
    }
  }
  return next
}

export function resolveUpdateName(token: string, ctx: UpdateContext): string[] {
  return resolveName(token, ctx)
}

export function marshalSetValue(value: unknown): AttrValue {
  const marshalled = marshalValue(value)
  if (!marshalled) throw new ValidationException('Cannot marshall empty value in update expression')
  return marshalled
}

export function unmarshalItemValue(item: Item, path: string[]): unknown {
  const val = getPath(item, path)
  return val ? unmarshalValue(val) : undefined
}
