import type { AttrValue, Item } from '../types'

const KB = 1024
const READ_UNIT_BYTES = 4 * KB
const WRITE_UNIT_BYTES = 1 * KB
const TX_READ_UNIT_BYTES = 2 * KB

export function itemSizeBytes(item: Item): number {
  let total = 0
  for (const [name, value] of Object.entries(item)) {
    total += utf8Length(name)
    total += attrValueSize(value)
  }
  return total
}

function utf8Length(str: string): number {
  return new TextEncoder().encode(str).length
}

function attrValueSize(value: AttrValue): number {
  if ('S' in value) return utf8Length(value.S)
  if ('N' in value) return utf8Length(value.N)
  if ('B' in value) return value.B.length
  if ('BOOL' in value) return 1
  if ('NULL' in value) return 1
  if ('L' in value) return value.L.reduce((acc, v) => acc + attrValueSize(v), 3)
  if ('M' in value) {
    return Object.entries(value.M).reduce((acc, [k, v]) => acc + utf8Length(k) + attrValueSize(v), 3)
  }
  if ('SS' in value) return value.SS.reduce((acc, v) => acc + utf8Length(v), 3)
  if ('NS' in value) return value.NS.reduce((acc, v) => acc + utf8Length(v), 3)
  if ('BS' in value) return value.BS.reduce((acc, v) => acc + v.length, 3)
  return 0
}

export function readCapacityUnits(itemBytes: number, consistent: boolean, transactional = false): number {
  const unit = transactional ? TX_READ_UNIT_BYTES : READ_UNIT_BYTES
  const blocks = Math.max(1, Math.ceil(itemBytes / unit))
  if (transactional) return blocks
  return consistent ? blocks : blocks / 2
}

export function writeCapacityUnits(itemBytes: number, transactional = false): number {
  const blocks = Math.max(1, Math.ceil(itemBytes / WRITE_UNIT_BYTES))
  return transactional ? blocks * 2 : blocks
}

export function roundUpHalf(value: number): number {
  return Math.ceil(value * 2) / 2
}

export function sumReadUnits(items: Item[], consistent: boolean): number {
  const total = items.reduce((acc, item) => acc + readCapacityUnits(itemSizeBytes(item), consistent), 0)
  return roundUpHalf(total)
}

export function estimateScanCost(items: Item[], consistent: boolean) {
  const bytes = items.reduce((acc, item) => acc + itemSizeBytes(item), 0)
  return {
    bytes,
    rcu: roundUpHalf(items.reduce((acc, item) => acc + readCapacityUnits(itemSizeBytes(item), consistent), 0)),
  }
}

export interface CostBreakdown {
  capacityUnits: number
  readUnits: number
  writeUnits: number
  itemsEvaluated: number
  itemsReturned: number
  bytesRead: number
}

export function emptyBreakdown(): CostBreakdown {
  return { capacityUnits: 0, readUnits: 0, writeUnits: 0, itemsEvaluated: 0, itemsReturned: 0, bytesRead: 0 }
}
