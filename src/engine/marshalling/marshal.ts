import type { AttrValue, Item } from '../types'

export interface MarshalOptions {
  removeUndefinedValues?: boolean
  convertClassInstanceToMap?: boolean
  convertEmptyValues?: boolean
}

const MAX_NUMBER = 9.999999999999999e125

function numberToDynamo(n: number): string {
  if (!Number.isFinite(n)) {
    throw new TypeError(`Cannot marshall ${n}: DynamoDB does not support NaN or Infinity`)
  }
  if (Math.abs(n) > MAX_NUMBER) {
    throw new TypeError(`Number ${n} is greater than the maximum supported value ${MAX_NUMBER}`)
  }
  if (Object.is(n, -0)) return '0'
  if (Number.isInteger(n) && Math.abs(n) < 1e21) return n.toFixed(0)
  return String(n)
}

function unsupported(value: unknown): never {
  const ctor = (value as object)?.constructor?.name ?? typeof value
  throw new TypeError(
    `Unsupported type passed: ${ctor}. Pass options.removeUndefinedValues=true to remove undefined values from map/array/set. ` +
      `DynamoDB has no native date type: store dates as ISO-8601 strings (S) or epoch numbers (N).`,
  )
}

export function marshalValue(value: unknown, options: MarshalOptions = {}): AttrValue | undefined {
  if (value === undefined) {
    if (options.removeUndefinedValues) return undefined
    throw new TypeError(
      'Unsupported type passed: undefined. Pass options.removeUndefinedValues=true to remove undefined values from map/array/set.',
    )
  }
  if (value === null) return { NULL: true }

  switch (typeof value) {
    case 'string':
      if (value.length === 0 && !options.convertEmptyValues) return { S: '' }
      return { S: value }
    case 'number':
      return { N: numberToDynamo(value) }
    case 'bigint':
      return { N: value.toString() }
    case 'boolean':
      return { BOOL: value }
    case 'function':
    case 'symbol':
      return unsupported(value)
  }

  if (value instanceof Uint8Array) return { B: value }
  if (value instanceof Date) return unsupported(value)
  if (Array.isArray(value)) {
    return {
      L: value
        .map((v) => marshalValue(v, options))
        .filter((v): v is AttrValue => v !== undefined),
    }
  }
  if (value instanceof Set) {
    if (value.size === 0) return undefined
    const values = [...value]
    if (values.every((v) => typeof v === 'string')) return { SS: values as string[] }
    if (values.every((v) => typeof v === 'number')) return { NS: values.map((v) => numberToDynamo(v as number)) }
    if (values.every((v) => v instanceof Uint8Array)) return { BS: values as Uint8Array[] }
    throw new TypeError('Sets can only contain all strings, all numbers, or all binary values')
  }
  if (value instanceof Map) {
    const map: Record<string, AttrValue> = {}
    for (const [k, v] of value) {
      const marshalled = marshalValue(v, options)
      if (marshalled !== undefined) map[String(k)] = marshalled
    }
    return { M: map }
  }
  if (typeof value === 'object') {
    const proto = Object.getPrototypeOf(value)
    const isPlain = proto === Object.prototype || proto === null
    if (!isPlain && !options.convertClassInstanceToMap) return unsupported(value)
    const map: Record<string, AttrValue> = {}
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      const marshalled = marshalValue(v, options)
      if (marshalled !== undefined) map[k] = marshalled
    }
    return { M: map }
  }
  return unsupported(value)
}

export function marshal(item: Record<string, unknown>, options: MarshalOptions = {}): Item {
  const out: Item = {}
  for (const [k, v] of Object.entries(item)) {
    const marshalled = marshalValue(v, options)
    if (marshalled !== undefined) out[k] = marshalled
  }
  return out
}

export function unmarshalValue(value: AttrValue): unknown {
  if ('S' in value) return value.S
  if ('N' in value) return Number(value.N)
  if ('B' in value) return value.B
  if ('BOOL' in value) return value.BOOL
  if ('NULL' in value) return null
  if ('L' in value) return value.L.map(unmarshalValue)
  if ('M' in value) {
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(value.M)) out[k] = unmarshalValue(v)
    return out
  }
  if ('SS' in value) return new Set(value.SS)
  if ('NS' in value) return new Set(value.NS.map(Number))
  if ('BS' in value) return new Set(value.BS)
  throw new TypeError('Unknown attribute value')
}

export function unmarshal(item: Item): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(item)) out[k] = unmarshalValue(v)
  return out
}

export function attrTypeName(value: AttrValue): string {
  return Object.keys(value)[0]
}
