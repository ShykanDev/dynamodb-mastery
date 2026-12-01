import type { AttrValue, Item } from '../types'
import {
  ConditionalCheckFailedException,
  TransactionCanceledException,
  ValidationException,
  type CancellationReason,
} from '../errors/DynamoErrors'
import { marshal, unmarshal } from '../marshalling/marshal'
import { readCapacityUnits, roundUpHalf, writeCapacityUnits, itemSizeBytes } from '../capacity/capacity'
import { TableStore, compareAttr, extractKey, keyToJson, sortBySchema } from '../storage/TableStore'
import {
  evaluateCondition,
  evaluateKeyCondition,
  matchesRange,
  assertNoUnusedPlaceholders,
  type ExpressionContext,
} from '../expressions/evaluator'
import { applyUpdate } from '../expressions/updateExpression'

const PAGE_LIMIT_BYTES = 1024 * 1024

function attrScalar(value: AttrValue | undefined): string | number | undefined {
  if (!value) return undefined
  if ('S' in value) return value.S
  if ('N' in value) return Number(value.N)
  return undefined
}

function isAttrValue(value: unknown): value is AttrValue {
  return typeof value === 'object' && value !== null && !Array.isArray(value) && Object.keys(value).length === 1
}

function normalizeKey(key: Record<string, unknown>): Record<string, AttrValue> {
  const out: Record<string, AttrValue> = {}
  for (const [k, v] of Object.entries(key)) {
    if (isAttrValue(v)) out[k] = v
    else {
      const marshalled = marshal({ [k]: v })
      out[k] = marshalled[k]
    }
  }
  return out
}

export interface CommandResult {
  response: Record<string, unknown>
  request: Record<string, unknown>
  consumed: { capacityUnits: number; readUnits: number; writeUnits: number }
}

interface BaseInput {
  TableName: string
  ReturnConsumedCapacity?: 'INDEXES' | 'TOTAL' | 'NONE'
}

function consumedCapacity(input: BaseInput, readUnits: number, writeUnits: number) {
  if (input.ReturnConsumedCapacity === 'NONE' || input.ReturnConsumedCapacity === undefined) return undefined
  return {
    TableName: input.TableName,
    CapacityUnits: roundUpHalf(readUnits + writeUnits),
    ReadCapacityUnits: readUnits || undefined,
    WriteCapacityUnits: writeUnits || undefined,
  }
}

function applyProjection(item: Item, projection?: string, names?: Record<string, string>): Item {
  if (!projection) return item
  const paths = projection.split(',').map((p) => p.trim())
  const out: Item = {}
  for (const path of paths) {
    const real = path.startsWith('#') ? names?.[path] : path
    if (real === undefined) throw new ValidationException(`An expression attribute name used in the document path is not defined; attribute name: ${path}`)
    const top = real.split('.')[0]
    if (item[top] !== undefined) out[top] = item[top]
  }
  return out
}

function normalizeValues(values?: Record<string, unknown>): Record<string, AttrValue> | undefined {
  if (!values) return undefined
  const out: Record<string, AttrValue> = {}
  for (const [k, v] of Object.entries(values)) {
    if (isAttrValue(v)) out[k] = v
    else {
      const marshalled = marshal({ v })
      out[k] = marshalled.v
    }
  }
  return out
}

function expressionCtx(input: { ExpressionAttributeNames?: Record<string, string>; ExpressionAttributeValues?: Record<string, AttrValue> }): ExpressionContext {
  return { names: input.ExpressionAttributeNames, values: normalizeValues(input.ExpressionAttributeValues) }
}

export function putItem(store: TableStore, raw: Record<string, unknown>): CommandResult {
  const input = raw as unknown as BaseInput & {
    Item: Record<string, unknown>
    ConditionExpression?: string
    ExpressionAttributeNames?: Record<string, string>
    ExpressionAttributeValues?: Record<string, AttrValue>
  }
  const table = store.getTable(input.TableName)
  if (!input.Item) throw new ValidationException('One or more parameter values were invalid: Missing the Item parameter')
  const item = marshal(input.Item)
  const key = extractKey(item, table.def.KeySchema)

  if (input.ConditionExpression) {
    const ctx = expressionCtx(input)
    ctx.item = store.getItem(input.TableName, key)
    assertNoUnusedPlaceholders(input.ConditionExpression, ctx)
    if (!evaluateCondition(input.ConditionExpression, ctx)) {
      throw new ConditionalCheckFailedException()
    }
  }

  const { newSize } = store.putItem(input.TableName, item)
  const wcu = writeCapacityUnits(newSize)
  const response: Record<string, unknown> = {}
  const cc = consumedCapacity(input, 0, wcu)
  if (cc) response.ConsumedCapacity = cc
  return { response, request: { PutItem: raw }, consumed: { capacityUnits: wcu, readUnits: 0, writeUnits: wcu } }
}

export function getItem(store: TableStore, raw: Record<string, unknown>): CommandResult {
  const input = raw as unknown as BaseInput & {
    Key: Record<string, AttrValue>
    ConsistentRead?: boolean
    ProjectionExpression?: string
    ExpressionAttributeNames?: Record<string, string>
  }
  store.getTable(input.TableName)
  const item = store.getItem(input.TableName, normalizeKey(input.Key))
  const response: Record<string, unknown> = {}
  let rcu = 0
  if (item) {
    rcu = readCapacityUnits(itemSizeBytes(item), input.ConsistentRead ?? false)
    response.Item = unmarshal(applyProjection(item, input.ProjectionExpression, input.ExpressionAttributeNames))
  }
  const cc = consumedCapacity(input, rcu, 0)
  if (cc) response.ConsumedCapacity = cc
  return { response, request: { GetItem: raw }, consumed: { capacityUnits: rcu, readUnits: rcu, writeUnits: 0 } }
}

export function deleteItem(store: TableStore, raw: Record<string, unknown>): CommandResult {
  const input = raw as unknown as BaseInput & {
    Key: Record<string, AttrValue>
    ConditionExpression?: string
    ExpressionAttributeNames?: Record<string, string>
    ExpressionAttributeValues?: Record<string, AttrValue>
  }
  store.getTable(input.TableName)
  const normalizedKey = normalizeKey(input.Key)
  const existing = store.getItem(input.TableName, normalizedKey)
  if (input.ConditionExpression) {
    const ctx = expressionCtx(input)
    ctx.item = existing
    assertNoUnusedPlaceholders(input.ConditionExpression, ctx)
    if (!evaluateCondition(input.ConditionExpression, ctx)) throw new ConditionalCheckFailedException()
  }
  const removed = store.deleteItem(input.TableName, normalizedKey)
  const wcu = removed ? writeCapacityUnits(itemSizeBytes(removed)) : 1
  const response: Record<string, unknown> = {}
  const cc = consumedCapacity(input, 0, wcu)
  if (cc) response.ConsumedCapacity = cc
  return { response, request: { DeleteItem: raw }, consumed: { capacityUnits: wcu, readUnits: 0, writeUnits: wcu } }
}

export function updateItem(store: TableStore, raw: Record<string, unknown>): CommandResult {
  const input = raw as unknown as BaseInput & {
    Key: Record<string, AttrValue>
    UpdateExpression?: string
    ConditionExpression?: string
    ExpressionAttributeNames?: Record<string, string>
    ExpressionAttributeValues?: Record<string, AttrValue>
    ReturnValues?: string
  }
  store.getTable(input.TableName)
  const normalizedKey = normalizeKey(input.Key)
  const existing = store.getItem(input.TableName, normalizedKey)

  if (input.ConditionExpression) {
    const ctx = expressionCtx(input)
    ctx.item = existing
    assertNoUnusedPlaceholders(input.ConditionExpression, ctx)
    if (!evaluateCondition(input.ConditionExpression, ctx)) throw new ConditionalCheckFailedException()
  }

  const base: Item = existing ? structuredClone(existing) : { ...normalizedKey }
  const updated = input.UpdateExpression
    ? applyUpdate(base, input.UpdateExpression, { names: input.ExpressionAttributeNames, values: normalizeValues(input.ExpressionAttributeValues) })
    : base
  for (const [k, v] of Object.entries(normalizedKey)) updated[k] = v

  const oldSize = existing ? itemSizeBytes(existing) : 0
  const newSize = itemSizeBytes(updated)
  store.putItem(input.TableName, updated)
  const wcu = writeCapacityUnits(Math.max(oldSize, newSize))

  const response: Record<string, unknown> = {}
  if (input.ReturnValues === 'ALL_NEW') response.Attributes = unmarshal(updated)
  else if (input.ReturnValues === 'ALL_OLD' && existing) response.Attributes = unmarshal(existing)
  const cc = consumedCapacity(input, 0, wcu)
  if (cc) response.ConsumedCapacity = cc
  return { response, request: { UpdateItem: raw }, consumed: { capacityUnits: wcu, readUnits: 0, writeUnits: wcu } }
}

interface ReadPage {
  items: Item[]
  lastEvaluatedKey?: Record<string, AttrValue>
  evaluated: number
  bytesRead: number
}

function paginate(
  candidates: Item[],
  keySchema: Parameters<typeof extractKey>[1],
  limit: number | undefined,
): ReadPage {
  const items: Item[] = []
  let bytesRead = 0
  let evaluated = 0
  for (let i = 0; i < candidates.length; i++) {
    const item = candidates[i]
    const size = itemSizeBytes(item)
    if (bytesRead + size > PAGE_LIMIT_BYTES && evaluated > 0) {
      return { items, lastEvaluatedKey: extractKey(candidates[i - 1], keySchema), evaluated, bytesRead }
    }
    if (limit !== undefined && evaluated >= limit) {
      return { items, lastEvaluatedKey: extractKey(candidates[i - 1], keySchema), evaluated, bytesRead }
    }
    items.push(item)
    bytesRead += size
    evaluated++
  }
  return { items, evaluated, bytesRead }
}

export function scan(store: TableStore, raw: Record<string, unknown>): CommandResult {
  const input = raw as unknown as BaseInput & {
    FilterExpression?: string
    ProjectionExpression?: string
    ExpressionAttributeNames?: Record<string, string>
    ExpressionAttributeValues?: Record<string, AttrValue>
    Limit?: number
    ExclusiveStartKey?: Record<string, AttrValue>
    ConsistentRead?: boolean
    IndexName?: string
    Segment?: number
    TotalSegments?: number
  }
  const table = store.getTable(input.TableName)
  let candidates = [...table.items]
  let keySchema = table.def.KeySchema

  if (input.IndexName) {
    const { index, isGlobal } = store.findIndex(table, input.IndexName)
    if (isGlobal && input.ConsistentRead) {
      throw new ValidationException('Consistent reads are not supported on global secondary indexes')
    }
    candidates = store.itemsForIndex(table, index)
    keySchema = index.KeySchema
  }

  if (input.ExclusiveStartKey) {
    const startJson = keyToJson(normalizeKey(input.ExclusiveStartKey))
    const startIdx = candidates.findIndex((it) => keyToJson(extractKey(it, keySchema)) === startJson)
    if (startIdx >= 0) candidates = candidates.slice(startIdx + 1)
  }

  const page = paginate(candidates, keySchema, input.Limit)
  const filterCtx = expressionCtx(input)
  let matched = page.items
  if (input.FilterExpression) {
    assertNoUnusedPlaceholders(input.FilterExpression, filterCtx)
    matched = page.items.filter((item) => evaluateCondition(input.FilterExpression!, { ...filterCtx, item }))
  }

  const consistent = input.ConsistentRead ?? false
  const rcu = roundUpHalf(page.items.reduce((acc, it) => acc + readCapacityUnits(itemSizeBytes(it), consistent), 0))

  const response: Record<string, unknown> = {
    Items: matched.map((it) => unmarshal(applyProjection(it, input.ProjectionExpression, input.ExpressionAttributeNames))),
    Count: matched.length,
    ScannedCount: page.items.length,
  }
  if (page.lastEvaluatedKey) response.LastEvaluatedKey = unmarshal(page.lastEvaluatedKey)
  const cc = consumedCapacity(input, rcu, 0)
  if (cc) response.ConsumedCapacity = cc
  return {
    response,
    request: { Scan: raw },
    consumed: { capacityUnits: rcu, readUnits: rcu, writeUnits: 0 },
  }
}

export function query(store: TableStore, raw: Record<string, unknown>): CommandResult {
  const input = raw as unknown as BaseInput & {
    KeyConditionExpression: string
    FilterExpression?: string
    ProjectionExpression?: string
    ExpressionAttributeNames?: Record<string, string>
    ExpressionAttributeValues?: Record<string, AttrValue>
    Limit?: number
    ExclusiveStartKey?: Record<string, AttrValue>
    ConsistentRead?: boolean
    IndexName?: string
    ScanIndexForward?: boolean
  }
  const table = store.getTable(input.TableName)
  if (!input.KeyConditionExpression) throw new ValidationException('Either the KeyConditions or KeyConditionExpression parameter must be specified in the request.')

  let source = table.items
  let keySchema = table.def.KeySchema
  if (input.IndexName) {
    const { index, isGlobal } = store.findIndex(table, input.IndexName)
    if (isGlobal && input.ConsistentRead) {
      throw new ValidationException('Consistent reads are not supported on global secondary indexes')
    }
    source = store.itemsForIndex(table, index)
    keySchema = index.KeySchema
  }

  const hashEl = keySchema.find((k) => k.KeyType === 'HASH')!
  const rangeEl = keySchema.find((k) => k.KeyType === 'RANGE')
  const ctx = expressionCtx(input)
  assertNoUnusedPlaceholders(input.KeyConditionExpression, ctx)
  const condition = evaluateKeyCondition(input.KeyConditionExpression, ctx)

  if (condition.hash.attr !== hashEl.AttributeName) {
    throw new ValidationException(`Query condition missed key schema element: ${hashEl.AttributeName}`)
  }
  if (condition.range && (!rangeEl || condition.range && condition.range !== undefined && !rangeEl)) {
    if (!rangeEl) throw new ValidationException('Query key condition not supported: table/index has no sort key')
  }

  let matched = source.filter((item) => {
    const hashVal = item[hashEl.AttributeName]
    if (!hashVal) return false
    if (JSON.stringify(attrScalar(hashVal)) !== JSON.stringify(condition.hash.value)) return false
    if (condition.range && rangeEl) {
      return matchesRange(attrScalar(item[rangeEl.AttributeName]), condition.range)
    }
    return true
  })

  matched = matched.sort((a, b) => sortBySchema(a, b, keySchema))
  if (input.ScanIndexForward === false) matched = matched.reverse()

  if (input.ExclusiveStartKey) {
    const startJson = keyToJson(normalizeKey(input.ExclusiveStartKey))
    const idx = matched.findIndex((it) => keyToJson(extractKey(it, keySchema)) === startJson)
    if (idx >= 0) matched = matched.slice(idx + 1)
  }

  const page = paginate(matched, keySchema, input.Limit)
  const filterCtx = expressionCtx(input)
  let returned = page.items
  if (input.FilterExpression) {
    assertNoUnusedPlaceholders(input.FilterExpression, filterCtx)
    returned = page.items.filter((item) => evaluateCondition(input.FilterExpression!, { ...filterCtx, item }))
  }

  const consistent = input.ConsistentRead ?? false
  const rcu = roundUpHalf(page.items.reduce((acc, it) => acc + readCapacityUnits(itemSizeBytes(it), consistent), 0))

  const response: Record<string, unknown> = {
    Items: returned.map((it) => unmarshal(applyProjection(it, input.ProjectionExpression, input.ExpressionAttributeNames))),
    Count: returned.length,
    ScannedCount: page.items.length,
  }
  if (page.lastEvaluatedKey) response.LastEvaluatedKey = unmarshal(page.lastEvaluatedKey)
  const cc = consumedCapacity(input, rcu, 0)
  if (cc) response.ConsumedCapacity = cc
  return { response, request: { Query: raw }, consumed: { capacityUnits: rcu, readUnits: rcu, writeUnits: 0 } }
}

interface TransactWriteItem {
  Put?: { TableName: string; Item: Record<string, unknown>; ConditionExpression?: string; ExpressionAttributeNames?: Record<string, string>; ExpressionAttributeValues?: Record<string, AttrValue> }
  Update?: { TableName: string; Key: Record<string, AttrValue>; UpdateExpression: string; ConditionExpression?: string; ExpressionAttributeNames?: Record<string, string>; ExpressionAttributeValues?: Record<string, AttrValue> }
  Delete?: { TableName: string; Key: Record<string, AttrValue>; ConditionExpression?: string; ExpressionAttributeNames?: Record<string, string>; ExpressionAttributeValues?: Record<string, AttrValue> }
  ConditionCheck?: { TableName: string; Key: Record<string, AttrValue>; ConditionExpression: string; ExpressionAttributeNames?: Record<string, string>; ExpressionAttributeValues?: Record<string, AttrValue> }
}

export function transactWriteItems(store: TableStore, raw: Record<string, unknown>): CommandResult {
  const input = raw as unknown as BaseInput & { TransactItems: TransactWriteItem[] }
  const items = input.TransactItems ?? []
  if (items.length === 0) throw new ValidationException('1 validation error detected: Value at \'transactItems\' failed to satisfy constraint: Member must have length greater than or equal to 1')
  if (items.length > 100) throw new ValidationException('Member must have length less than or equal to 100')

  const reasons: CancellationReason[] = []
  let writeUnits = 0
  const staged: (() => void)[] = []

  for (const entry of items) {
    try {
      if (entry.Put) {
        const table = store.getTable(entry.Put.TableName)
        const item = marshal(entry.Put.Item)
        const key = extractKey(item, table.def.KeySchema)
        if (entry.Put.ConditionExpression) {
          const ctx: ExpressionContext = {
            names: entry.Put.ExpressionAttributeNames,
            values: normalizeValues(entry.Put.ExpressionAttributeValues),
            item: store.getItem(entry.Put.TableName, key),
          }
          if (!evaluateCondition(entry.Put.ConditionExpression, ctx)) throw new ConditionalCheckFailedException()
        }
        writeUnits += writeCapacityUnits(itemSizeBytes(item), true)
        staged.push(() => store.putItem(entry.Put!.TableName, item))
        reasons.push({ Code: 'None' })
      } else if (entry.Update) {
        const table = store.getTable(entry.Update.TableName)
        const existing = store.getItem(entry.Update.TableName, normalizeKey(entry.Update.Key))
        if (entry.Update.ConditionExpression) {
          const ctx: ExpressionContext = {
            names: entry.Update.ExpressionAttributeNames,
            values: normalizeValues(entry.Update.ExpressionAttributeValues),
            item: existing,
          }
          if (!evaluateCondition(entry.Update.ConditionExpression, ctx)) throw new ConditionalCheckFailedException()
        }
        const base = existing ? structuredClone(existing) : { ...normalizeKey(entry.Update.Key) }
        const updated = applyUpdate(base, entry.Update.UpdateExpression, {
          names: entry.Update.ExpressionAttributeNames,
          values: normalizeValues(entry.Update.ExpressionAttributeValues),
        })
        for (const [k, v] of Object.entries(normalizeKey(entry.Update.Key))) updated[k] = v
        writeUnits += writeCapacityUnits(Math.max(existing ? itemSizeBytes(existing) : 0, itemSizeBytes(updated)), true)
        staged.push(() => store.putItem(entry.Update!.TableName, updated))
        reasons.push({ Code: 'None' })
        void table
      } else if (entry.Delete) {
        const table = store.getTable(entry.Delete.TableName)
        const existing = store.getItem(entry.Delete.TableName, normalizeKey(entry.Delete.Key))
        if (entry.Delete.ConditionExpression) {
          const ctx: ExpressionContext = {
            names: entry.Delete.ExpressionAttributeNames,
            values: normalizeValues(entry.Delete.ExpressionAttributeValues),
            item: existing,
          }
          if (!evaluateCondition(entry.Delete.ConditionExpression, ctx)) throw new ConditionalCheckFailedException()
        }
        writeUnits += writeCapacityUnits(existing ? itemSizeBytes(existing) : 1, true)
        staged.push(() => store.deleteItem(entry.Delete!.TableName, entry.Delete!.Key))
        reasons.push({ Code: 'None' })
        void table
      } else if (entry.ConditionCheck) {
        store.getTable(entry.ConditionCheck.TableName)
        const ctx: ExpressionContext = {
          names: entry.ConditionCheck.ExpressionAttributeNames,
          values: normalizeValues(entry.ConditionCheck.ExpressionAttributeValues),
          item: store.getItem(entry.ConditionCheck.TableName, normalizeKey(entry.ConditionCheck.Key)),
        }
        if (!evaluateCondition(entry.ConditionCheck.ConditionExpression, ctx)) throw new ConditionalCheckFailedException()
        reasons.push({ Code: 'None' })
      } else {
        throw new ValidationException('TransactItems member must have exactly one operation')
      }
    } catch (err) {
      const isConditional = err instanceof ConditionalCheckFailedException
      reasons.push({
        Code: isConditional ? 'ConditionalCheckFailed' : 'ValidationError',
        Message: isConditional ? 'The conditional request failed' : (err as Error).message,
      })
      throw new TransactionCanceledException('Transaction cancelled, please refer cancellation reasons for specific reasons [None, ConditionalCheckFailed]', reasons)
    }
  }

  for (const action of staged) action()
  const response: Record<string, unknown> = {}
  const cc = consumedCapacity(input, 0, writeUnits)
  if (cc) response.ConsumedCapacity = cc
  return { response, request: { TransactWriteItems: raw }, consumed: { capacityUnits: writeUnits, readUnits: 0, writeUnits } }
}

export { compareAttr }
