import type { AttrValue, Item, KeySchemaElement, SecondaryIndexDef, StoredTable, TableDef } from '../types'
import { itemSizeBytes } from '../capacity/capacity'
import { ValidationException, ResourceNotFoundException } from '../errors/DynamoErrors'
import { unmarshalValue } from '../marshalling/marshal'

export const MAX_ITEM_BYTES = 400 * 1024

export function extractKey(item: Item, keySchema: KeySchemaElement[]): Record<string, AttrValue> {
  const key: Record<string, AttrValue> = {}
  for (const el of keySchema) {
    const val = item[el.AttributeName]
    if (!val) throw new ValidationException(`One or more parameter values were invalid: Missing the key ${el.AttributeName} in the item`)
    key[el.AttributeName] = val
  }
  return key
}

export function keyToJson(key: Record<string, AttrValue>): string {
  return JSON.stringify(key)
}

export function sortBySchema(a: Item, b: Item, keySchema: KeySchemaElement[]): number {
  const hashEl = keySchema.find((k) => k.KeyType === 'HASH')!
  const rangeEl = keySchema.find((k) => k.KeyType === 'RANGE')
  const ha = a[hashEl.AttributeName]
  const hb = b[hashEl.AttributeName]
  const hashCmp = compareAttr(ha, hb)
  if (hashCmp !== 0) return hashCmp
  if (!rangeEl) return 0
  return compareAttr(a[rangeEl.AttributeName], b[rangeEl.AttributeName])
}

export function compareAttr(a: AttrValue | undefined, b: AttrValue | undefined): number {
  if (!a || !b) return 0
  if ('S' in a && 'S' in b) return a.S < b.S ? -1 : a.S > b.S ? 1 : 0
  if ('N' in a && 'N' in b) {
    const na = Number(a.N)
    const nb = Number(b.N)
    return na < nb ? -1 : na > nb ? 1 : 0
  }
  if ('B' in a && 'B' in b) {
    for (let i = 0; i < Math.min(a.B.length, b.B.length); i++) {
      if (a.B[i] !== b.B[i]) return a.B[i] < b.B[i] ? -1 : 1
    }
    return a.B.length - b.B.length
  }
  return 0
}

export function projectItem(item: Item, projection: SecondaryIndexDef['Projection'], keySchema: KeySchemaElement[], tableKeySchema: KeySchemaElement[]): Item | null {
  if (projection.ProjectionType === 'ALL') return item
  const keys = new Set<string>()
  for (const el of keySchema) keys.add(el.AttributeName)
  for (const el of tableKeySchema) keys.add(el.AttributeName)
  if (projection.ProjectionType === 'INCLUDE') {
    for (const name of projection.NonKeyAttributes ?? []) keys.add(name)
  }
  const projected: Item = {}
  for (const name of keys) {
    if (item[name]) projected[name] = item[name]
  }
  return projected
}

export function indexKeysPresent(item: Item, index: SecondaryIndexDef): boolean {
  return index.KeySchema.every((el) => item[el.AttributeName] !== undefined)
}

export class TableStore {
  tables = new Map<string, StoredTable>()
  onMutate?: (tableName: string) => void

  private touch(tableName: string) {
    this.onMutate?.(tableName)
  }

  createTable(def: TableDef): StoredTable {
    if (this.tables.has(def.TableName)) {
      throw new ValidationException(`Cannot create preexisting table`)
    }
    validateTableDef(def)
    const table: StoredTable = { def, items: [], itemCollectionBytes: 0 }
    this.tables.set(def.TableName, table)
    return table
  }

  getTable(name: string): StoredTable {
    const table = this.tables.get(name)
    if (!table) {
      throw new ResourceNotFoundException(`Requested resource not found: Table: ${name} not found`)
    }
    return table
  }

  listTables(): string[] {
    return [...this.tables.keys()]
  }

  putItem(tableName: string, item: Item, options: { updateCollection?: boolean } = {}): { old?: Item; newSize: number; oldSize: number } {
    const table = this.getTable(tableName)
    const size = itemSizeBytes(item)
    if (size > MAX_ITEM_BYTES) {
      throw new ValidationException(`Item size has exceeded the maximum allowed size`)
    }
    const key = extractKey(item, table.def.KeySchema)
    const keyJson = keyToJson(key)
    const existingIndex = table.items.findIndex((it) => keyToJson(extractKey(it, table.def.KeySchema)) === keyJson)
    const old = existingIndex >= 0 ? table.items[existingIndex] : undefined
    const oldSize = old ? itemSizeBytes(old) : 0
    if (existingIndex >= 0) table.items[existingIndex] = item
    else table.items.push(item)
    if (options.updateCollection !== false) {
      table.itemCollectionBytes += size - oldSize
      this.assertCollectionLimit(table, keyJson)
    }
    this.touch(tableName)
    return { old, newSize: size, oldSize }
  }

  getItem(tableName: string, key: Record<string, AttrValue>): Item | undefined {
    const table = this.getTable(tableName)
    const keyJson = keyToJson(key)
    return table.items.find((it) => keyToJson(extractKey(it, table.def.KeySchema)) === keyJson)
  }

  deleteItem(tableName: string, key: Record<string, AttrValue>): Item | undefined {
    const table = this.getTable(tableName)
    const keyJson = keyToJson(key)
    const idx = table.items.findIndex((it) => keyToJson(extractKey(it, table.def.KeySchema)) === keyJson)
    if (idx < 0) return undefined
    const [removed] = table.items.splice(idx, 1)
    table.itemCollectionBytes -= itemSizeBytes(removed)
    this.touch(tableName)
    return removed
  }

  private assertCollectionLimit(table: StoredTable, _keyJson: string) {
    const hasLsi = (table.def.LocalSecondaryIndexes?.length ?? 0) > 0
    if (hasLsi && table.itemCollectionBytes > 10 * 1024 * 1024 * 1024) {
      throw new Error('ItemCollectionSizeLimitExceededException')
    }
  }

  findIndex(table: StoredTable, indexName: string): { index: SecondaryIndexDef; isGlobal: boolean } {
    const gsi = table.def.GlobalSecondaryIndexes?.find((i) => i.IndexName === indexName)
    if (gsi) return { index: gsi, isGlobal: true }
    const lsi = table.def.LocalSecondaryIndexes?.find((i) => i.IndexName === indexName)
    if (lsi) return { index: lsi, isGlobal: false }
    throw new ValidationException(`The table does not have the specified index: ${indexName}`)
  }

  itemsForIndex(table: StoredTable, index: SecondaryIndexDef): Item[] {
    const items = table.items.filter((item) => indexKeysPresent(item, index))
    const projected = items
      .map((item) => projectItem(item, index.Projection, index.KeySchema, table.def.KeySchema))
      .filter((it): it is Item => it !== null)
    return projected.sort((a, b) => sortBySchema(a, b, index.KeySchema))
  }
}

function validateTableDef(def: TableDef) {
  const hashKeys = def.KeySchema.filter((k) => k.KeyType === 'HASH')
  if (hashKeys.length !== 1) throw new ValidationException('Invalid KeySchema: exactly one HASH key is required')
  const gsis = def.GlobalSecondaryIndexes?.length ?? 0
  const lsis = def.LocalSecondaryIndexes?.length ?? 0
  if (gsis > 20) throw new ValidationException('Cannot create more than 20 global secondary indexes per table')
  if (lsis > 5) throw new ValidationException('Cannot create more than 5 local secondary indexes per table')
  const tableHash = hashKeys[0].AttributeName
  for (const lsi of def.LocalSecondaryIndexes ?? []) {
    const lsiHash = lsi.KeySchema.find((k) => k.KeyType === 'HASH')?.AttributeName
    if (lsiHash !== tableHash) throw new ValidationException('Local secondary index hash key must be the same as the table hash key')
  }
}

export function describeKey(key: Record<string, AttrValue>): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(key)) out[k] = unmarshalValue(v)
  return out
}
