import { test, expect } from 'bun:test'
import { TableStore } from '../src/engine/storage/TableStore'
import { allSeedTables } from '../src/engine/datasets/seed'
import { MockDocumentClient, QueryCommand, ScanCommand, GetCommand, PutCommand } from '../src/engine/shim/DocumentClient'
import { putItem } from '../src/engine/shim/commands'

function seededStore() {
  const store = new TableStore()
  for (const seed of allSeedTables()) {
    const table = store.createTable(seed.def)
    table.items = seed.generate()
  }
  return store
}

test('seeded datasets load with realistic volume', () => {
  const store = seededStore()
  expect(store.getTable('iPhone-Store').items.length).toBe(2000)
  expect(store.getTable('Users').items.length).toBe(5000)
  expect(store.getTable('Orders').items.length).toBe(10003)
  expect(store.getTable('Products').items.length).toBe(1000)
  expect(store.getTable('Posts').items.length).toBe(96)
  expect(store.getTable('Farmacia').items.length).toBe(38)
})

test('farmacia: sample JSON items exist exactly as documented', async () => {
  const store = seededStore()
  const client = MockDocumentClient.from(store)
  const res = await client.send(
    new GetCommand({
      TableName: 'Farmacia',
      Key: { PK: 'MED#Paracetamol 500mg', SK: 'LOTE#L001#2024-01-15' },
    }),
  )
  const item = res.Item as Record<string, unknown> | undefined
  expect(item).toBeDefined()
  expect(item!.stock).toBe(320)
  expect(item!.category).toBe('analgesico')
  expect(item!.batch).toBe('L001')
})

test('farmacia: attribute_not_exists on documented item fails as expected', async () => {
  const store = seededStore()
  expect(() =>
    putItem(store, {
      TableName: 'Farmacia',
      Item: { PK: 'MED#Paracetamol 500mg', SK: 'LOTE#L001#2024-01-15', name: 'dup' },
      ConditionExpression: 'attribute_not_exists(PK)',
    }),
  ).toThrow(/conditional request failed/)
})

test('farmacia: query batches of a medicine ordered by SK', async () => {
  const store = seededStore()
  const client = MockDocumentClient.from(store)
  const res = await client.send(
    new QueryCommand({
      TableName: 'Farmacia',
      KeyConditionExpression: 'PK = :pk',
      ExpressionAttributeValues: { ':pk': 'MED#Paracetamol 500mg' },
    }),
  )
  const items = res.Items as Record<string, unknown>[]
  expect(items.length).toBeGreaterThanOrEqual(2)
  expect(items.every((i) => i.name === 'Paracetamol 500mg')).toBe(true)
  const sks = items.map((i) => String(i.SK))
  expect(sks.every((s) => s.startsWith('LOTE#'))).toBe(true)
})

test('farmacia: GSI by category works', async () => {
  const store = seededStore()
  const client = MockDocumentClient.from(store)
  const res = await client.send(
    new QueryCommand({
      TableName: 'Farmacia',
      IndexName: 'GSI-Category',
      KeyConditionExpression: 'category = :c',
      ExpressionAttributeValues: { ':c': 'analgesico' },
    }),
  )
  const items = res.Items as Record<string, unknown>[]
  expect(items.length).toBeGreaterThan(0)
  expect(items.every((i) => i.category === 'analgesico')).toBe(true)
})

test('shim end-to-end: query seeded iPhone-Store', async () => {
  const store = seededStore()
  const client = MockDocumentClient.from(store)
  const res = await client.send(
    new QueryCommand({
      TableName: 'iPhone-Store',
      KeyConditionExpression: 'PK = :pk',
      ExpressionAttributeValues: { ':pk': 'MODEL#iPhone-15-Pro' },
      ReturnConsumedCapacity: 'TOTAL',
    }),
  )
  expect(Array.isArray(res.Items)).toBe(true)
  expect((res.Items as unknown[]).length).toBeGreaterThan(0)
  expect(res.ConsumedCapacity).toBeDefined()
})

test('shim end-to-end: get john@example.com', async () => {
  const store = seededStore()
  const client = MockDocumentClient.from(store)
  const res = await client.send(new GetCommand({ TableName: 'Users', Key: { email: 'john@example.com' } }))
  expect((res.Item as Record<string, unknown>).email).toBe('john@example.com')
})

test('shim end-to-end: GSI query phones sorted DESC', async () => {
  const store = seededStore()
  const client = MockDocumentClient.from(store)
  const res = await client.send(
    new QueryCommand({
      TableName: 'Products',
      IndexName: 'GSI-Category',
      KeyConditionExpression: 'category = :c',
      ExpressionAttributeValues: { ':c': 'phones' },
      ScanIndexForward: false,
      Limit: 10,
    }),
  )
  const items = res.Items as Record<string, number>[]
  expect(items.length).toBe(10)
  const prices = items.map((i) => Number(i.price))
  expect(prices.every((p, i) => i === 0 || prices[i - 1] >= p)).toBe(true)
})

test('shim end-to-end: put with new Date() fails, ISO succeeds', async () => {
  const store = seededStore()
  const client = MockDocumentClient.from(store)
  await expect(
    client.send(new PutCommand({ TableName: 'Users', Item: { email: 'x@y.com', when: new Date() } })),
  ).rejects.toThrow(/Unsupported type/)
  const ok = await client.send(new PutCommand({ TableName: 'Users', Item: { email: 'x@y.com', when: new Date().toISOString() } }))
  expect(ok).toBeDefined()
})

test('challenge c2: query pending orders for ORDER#000001 returns pending items', async () => {
  const store = seededStore()
  const client = MockDocumentClient.from(store)
  const res = await client.send(
    new QueryCommand({
      TableName: 'Orders',
      KeyConditionExpression: 'PK = :pk AND SK BETWEEN :start AND :end',
      ExpressionAttributeValues: {
        ':pk': 'ORDER#000001',
        ':start': 'STATUS#pending#',
        ':end': 'STATUS#pending#9999',
      },
    }),
  )
  const items = res.Items as Record<string, unknown>[]
  expect(items.length).toBe(3)
  expect(items.every((i) => i.status === 'pending')).toBe(true)
})

test('challenge c4: composite PK query returns alice published posts DESC', async () => {
  const store = seededStore()
  const client = MockDocumentClient.from(store)
  const res = await client.send(
    new QueryCommand({
      TableName: 'Posts',
      KeyConditionExpression: 'PK = :pk',
      ExpressionAttributeValues: { ':pk': 'AUTHOR#alice#STATUS#published' },
      ScanIndexForward: false,
      Limit: 20,
    }),
  )
  const items = res.Items as Record<string, unknown>[]
  expect(items.length).toBe(20)
  expect(items.every((i) => i.author === 'alice' && i.status === 'published')).toBe(true)
  const dates = items.map((i) => String(i.date))
  expect(dates.every((d, i) => i === 0 || dates[i - 1] >= d)).toBe(true)
})

test('shim end-to-end: scan reports ScannedCount vs Count with filter', async () => {
  const store = seededStore()
  const client = MockDocumentClient.from(store)
  const res = await client.send(
    new ScanCommand({
      TableName: 'Orders',
      Limit: 200,
      FilterExpression: '#s = :s',
      ExpressionAttributeNames: { '#s': 'status' },
      ExpressionAttributeValues: { ':s': 'pending' },
    }),
  )
  expect(res.ScannedCount).toBe(200)
  expect((res.Count as number) <= 200).toBe(true)
})
