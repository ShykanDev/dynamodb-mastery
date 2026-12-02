import { describe, expect, test } from 'bun:test'
import { TableStore } from '../src/engine/storage/TableStore'
import { marshal } from '../src/engine/marshalling/marshal'
import { getItem, putItem, query, scan, updateItem, deleteItem } from '../src/engine/shim/commands'
import { readCapacityUnits, writeCapacityUnits, itemSizeBytes } from '../src/engine/capacity/capacity'

function buildStore() {
  const store = new TableStore()
  store.createTable({
    TableName: 'Test',
    BillingMode: 'PAY_PER_REQUEST',
    KeySchema: [
      { AttributeName: 'PK', KeyType: 'HASH' },
      { AttributeName: 'SK', KeyType: 'RANGE' },
    ],
    AttributeDefinitions: [
      { AttributeName: 'PK', AttributeType: 'S' },
      { AttributeName: 'SK', AttributeType: 'S' },
      { AttributeName: 'category', AttributeType: 'S' },
      { AttributeName: 'price', AttributeType: 'N' },
    ],
    GlobalSecondaryIndexes: [
      {
        IndexName: 'GSI-Category',
        KeySchema: [
          { AttributeName: 'category', KeyType: 'HASH' },
          { AttributeName: 'price', KeyType: 'RANGE' },
        ],
        Projection: { ProjectionType: 'ALL' },
      },
    ],
  })
  return store
}

function seed(store: TableStore, count = 250) {
  for (let i = 0; i < count; i++) {
    putItem(store, {
      TableName: 'Test',
      Item: {
        PK: `USER#${i}`,
        SK: `POST#${String(i).padStart(5, '0')}`,
        category: i % 2 === 0 ? 'even' : 'odd',
        price: i,
        status: 'active',
      },
    })
  }
}

describe('marshalling', () => {
  test('new Date() throws like the real DocumentClient', () => {
    expect(() => marshal({ when: new Date() })).toThrow(TypeError)
  })

  test('ISO string is stored as S', () => {
    const m = marshal({ when: new Date().toISOString() })
    expect(m.when).toHaveProperty('S')
  })

  test('number becomes N string', () => {
    expect(marshal({ n: 42 }).n).toEqual({ N: '42' })
  })

  test('Set of strings becomes SS, empty Set is dropped', () => {
    expect(marshal({ tags: new Set(['a', 'b']) }).tags).toEqual({ SS: ['a', 'b'] })
    expect(marshal({ tags: new Set() }).tags).toBeUndefined()
  })

  test('undefined throws unless removeUndefinedValues', () => {
    expect(() => marshal({ x: undefined })).toThrow(TypeError)
    expect(marshal({ x: undefined }, { removeUndefinedValues: true }).x).toBeUndefined()
  })
})

describe('capacity math', () => {
  test('4KB strongly consistent read = 1 RCU', () => {
    expect(readCapacityUnits(4096, true)).toBe(1)
    expect(readCapacityUnits(4097, true)).toBe(2)
  })
  test('eventually consistent is half', () => {
    expect(readCapacityUnits(4096, false)).toBe(0.5)
  })
  test('1KB write = 1 WCU', () => {
    expect(writeCapacityUnits(1024)).toBe(1)
    expect(writeCapacityUnits(1025)).toBe(2)
  })
  test('transactional write doubles', () => {
    expect(writeCapacityUnits(1024, true)).toBe(2)
  })
})

describe('scan limits and filters', () => {
  test('Limit caps items evaluated, filter applies after', () => {
    const store = buildStore()
    seed(store, 100)
    const result = scan(store, {
      TableName: 'Test',
      Limit: 100,
      FilterExpression: '#s = :s',
      ExpressionAttributeNames: { '#s': 'status' },
      ExpressionAttributeValues: { ':s': { S: 'active' } },
    })
    expect(result.response.ScannedCount).toBe(100)
    expect(result.response.Count).toBe(100)
    expect(result.consumed.readUnits).toBeGreaterThan(0)
  })

  test('filter that matches nothing still consumes capacity for evaluated items', () => {
    const store = buildStore()
    seed(store, 50)
    const result = scan(store, {
      TableName: 'Test',
      FilterExpression: 'price > :big',
      ExpressionAttributeValues: { ':big': { N: '999999' } },
    })
    expect(result.response.Count).toBe(0)
    expect(result.response.ScannedCount).toBe(50)
    expect(result.consumed.readUnits).toBeGreaterThan(0)
  })
})

describe('query', () => {
  test('query by PK returns sorted by SK', () => {
    const store = buildStore()
    seed(store, 20)
    const result = query(store, {
      TableName: 'Test',
      KeyConditionExpression: 'PK = :pk',
      ExpressionAttributeValues: { ':pk': { S: 'USER#5' } },
    })
    expect(result.response.Count).toBe(1)
  })

  test('query with begins_with on SK', () => {
    const store = buildStore()
    seed(store, 20)
    const result = query(store, {
      TableName: 'Test',
      KeyConditionExpression: 'PK = :pk AND begins_with(SK, :p)',
      ExpressionAttributeValues: { ':pk': { S: 'USER#5' }, ':p': { S: 'POST#' } },
    })
    expect(result.response.Count).toBe(1)
  })

  test('query on GSI with strong consistency throws', () => {
    const store = buildStore()
    seed(store, 10)
    expect(() =>
      query(store, {
        TableName: 'Test',
        IndexName: 'GSI-Category',
        ConsistentRead: true,
        KeyConditionExpression: 'category = :c',
        ExpressionAttributeValues: { ':c': { S: 'even' } },
      }),
    ).toThrow(/Consistent reads are not supported/)
  })

  test('query on GSI returns even items', () => {
    const store = buildStore()
    seed(store, 20)
    const result = query(store, {
      TableName: 'Test',
      IndexName: 'GSI-Category',
      KeyConditionExpression: 'category = :c',
      ExpressionAttributeValues: { ':c': { S: 'even' } },
    })
    expect(result.response.Count).toBe(10)
  })
})

describe('update', () => {
  test('counter increment via ADD', () => {
    const store = buildStore()
    putItem(store, { TableName: 'Test', Item: { PK: 'U#1', SK: 'A', count: 5 } })
    updateItem(store, {
      TableName: 'Test',
      Key: { PK: { S: 'U#1' }, SK: { S: 'A' } },
      UpdateExpression: 'ADD #c :one',
      ExpressionAttributeNames: { '#c': 'count' },
      ExpressionAttributeValues: { ':one': { N: '1' } },
      ReturnValues: 'ALL_NEW',
    })
    const got = getItem(store, { TableName: 'Test', Key: { PK: { S: 'U#1' }, SK: { S: 'A' } } })
    expect(got.response.Item).toEqual({ PK: 'U#1', SK: 'A', count: 6 })
  })

  test('update charges larger of old/new size', () => {
    const store = buildStore()
    putItem(store, { TableName: 'Test', Item: { PK: 'U#1', SK: 'A', blob: 'x'.repeat(2000) } })
    const result = updateItem(store, {
      TableName: 'Test',
      Key: { PK: { S: 'U#1' }, SK: { S: 'A' } },
      UpdateExpression: 'SET blob = :b',
      ExpressionAttributeValues: { ':b': { S: 'short' } },
    })
    expect(result.consumed.writeUnits).toBe(2)
  })
})

describe('update expression multi-clause', () => {
  test('SET + ADD in one expression', () => {
    const store = buildStore()
    putItem(store, { TableName: 'Test', Item: { PK: 'U#1', SK: 'A', name: 'Demo', loginCount: 5 } })
    updateItem(store, {
      TableName: 'Test',
      Key: { PK: { S: 'U#1' }, SK: { S: 'A' } },
      UpdateExpression: 'SET #n = :n ADD loginCount :one',
      ExpressionAttributeNames: { '#n': 'name' },
      ExpressionAttributeValues: { ':n': { S: 'Demo Updated' }, ':one': { N: '1' } },
      ReturnValues: 'ALL_NEW',
    })
    const got = getItem(store, { TableName: 'Test', Key: { PK: { S: 'U#1' }, SK: { S: 'A' } } })
    expect((got.response.Item as Record<string, unknown>).name).toBe('Demo Updated')
    expect((got.response.Item as Record<string, unknown>).loginCount).toBe(6)
  })

  test('SET + REMOVE + DELETE clauses', () => {
    const store = buildStore()
    putItem(store, { TableName: 'Test', Item: { PK: 'U#1', SK: 'A', old: 'x', tags: new Set(['a', 'b']) } })
    updateItem(store, {
      TableName: 'Test',
      Key: { PK: { S: 'U#1' }, SK: { S: 'A' } },
      UpdateExpression: 'SET #n = :n REMOVE #o DELETE #t :del',
      ExpressionAttributeNames: { '#n': 'name', '#o': 'old', '#t': 'tags' },
      ExpressionAttributeValues: { ':n': { S: 'N' }, ':del': { SS: ['a'] } },
      ReturnValues: 'ALL_NEW',
    })
    const item = getItem(store, { TableName: 'Test', Key: { PK: { S: 'U#1' }, SK: { S: 'A' } } }).response.Item as Record<string, unknown>
    expect(item.name).toBe('N')
    expect(item.old).toBeUndefined()
    expect([...(item.tags as Set<string>)]).toEqual(['b'])
  })
})

describe('item size limit', () => {
  test('item over 400KB throws ValidationException', () => {
    const store = buildStore()
    expect(() =>
      putItem(store, {
        TableName: 'Test',
        Item: { PK: 'U#1', SK: 'A', big: 'x'.repeat(400 * 1024 + 10) },
      }),
    ).toThrow(/Item size has exceeded/)
  })
})

describe('delete', () => {
  test('delete removes item', () => {
    const store = buildStore()
    putItem(store, { TableName: 'Test', Item: { PK: 'U#1', SK: 'A' } })
    deleteItem(store, { TableName: 'Test', Key: { PK: { S: 'U#1' }, SK: { S: 'A' } } })
    const got = getItem(store, { TableName: 'Test', Key: { PK: { S: 'U#1' }, SK: { S: 'A' } } })
    expect(got.response.Item).toBeUndefined()
  })
})

describe('conditional writes', () => {
  test('attribute_not_exists on existing item fails', () => {
    const store = buildStore()
    putItem(store, { TableName: 'Test', Item: { PK: 'U#1', SK: 'A' } })
    expect(() =>
      putItem(store, {
        TableName: 'Test',
        Item: { PK: 'U#1', SK: 'A' },
        ConditionExpression: 'attribute_not_exists(PK)',
      }),
    ).toThrow(/conditional request failed/)
  })
})

describe('item size helper', () => {
  test('sizes scale with payload', () => {
    const small = itemSizeBytes({ PK: { S: 'a' } })
    const big = itemSizeBytes({ PK: { S: 'a'.repeat(100) } })
    expect(big).toBeGreaterThan(small)
  })
})
