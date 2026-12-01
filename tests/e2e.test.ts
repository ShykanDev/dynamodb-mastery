import { test, expect } from 'bun:test'
import { TableStore } from '../src/engine/storage/TableStore'
import { allSeedTables } from '../src/engine/datasets/seed'
import { MockDocumentClient, QueryCommand, ScanCommand, GetCommand, PutCommand } from '../src/engine/shim/DocumentClient'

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
  expect(store.getTable('Orders').items.length).toBe(10000)
  expect(store.getTable('Products').items.length).toBe(1000)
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
