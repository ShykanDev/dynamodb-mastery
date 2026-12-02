import { test, expect } from 'bun:test'
import { TableStore } from '../src/engine/storage/TableStore'
import { allSeedTables } from '../src/engine/datasets/seed'
import {
  MockDocumentClient,
  ScanCommand,
  QueryCommand,
  GetCommand,
  PutCommand,
  UpdateCommand,
  DeleteCommand,
  TransactWriteCommand,
} from '../src/engine/shim/DocumentClient'

function stripTS(code: string): string {
  const withoutBlocks = code.replace(/^\s*import\s+[\s\S]*?from\s*['"][^'"]+['"]\s*;?\s*$/gm, '')
  return withoutBlocks
    .replace(/^\s*import\s+['"][^'"]+['"]\s*;?\s*$/gm, '')
    .replace(/^\s*(const|let|var)\s+[\s\S]*?=\s*require\(\s*['"][^'"]+['"]\s*\)\s*;?\s*$/gm, '')
}

class DynamoDBClient {
  constructor(_config?: unknown) {}
  destroy() {}
}

async function runUserCode(code: string, env: Record<string, string>) {
  const store = new TableStore()
  for (const seed of allSeedTables()) {
    const t = store.createTable(seed.def)
    t.items = seed.generate()
  }
  const client = MockDocumentClient.from(store)
  const logs: string[] = []
  const consoleShim = { log: (...a: unknown[]) => logs.push(a.join(' ')), info: () => {}, warn: () => {}, error: (...a: unknown[]) => logs.push(a.join(' ')) }
  const scope: Record<string, unknown> = {
    DynamoDBClient,
    DynamoDBDocumentClient: { from: (_client?: unknown) => client },
    ScanCommand,
    QueryCommand,
    GetCommand,
    PutCommand,
    UpdateCommand,
    DeleteCommand,
    TransactWriteCommand,
    client,
    console: consoleShim,
    TABLE_NAME: env.TABLE_NAME,
    AWS_REGION: env.AWS_REGION,
    GSI_NAME: env.GSI_NAME,
  }
  const body = `return (async () => {\n${stripTS(code)}\n})()`
  const argNames = Object.keys(scope)
  const fn = new Function(...argNames, body)
  const result = await fn(...argNames.map((n) => scope[n]))
  return { result, logs }
}

test('worker flow: production imports (multiline) are stripped and code runs', async () => {
  const code = `import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import {
  DynamoDBDocumentClient,
  GetCommand,
} from '@aws-sdk/lib-dynamodb';

const client = DynamoDBDocumentClient.from(new DynamoDBClient({ region: AWS_REGION }));

const { Item } = await client.send(new GetCommand({
  TableName: 'Users',
  Key: { email: 'john@example.com' }
}));

if (!Item) {
  console.log('Usuario no encontrado');
} else {
  console.log('Encontrado:', Item.name);
}

return Item;`
  const { result, logs } = await runUserCode(code, { TABLE_NAME: 'Users', AWS_REGION: 'us-east-1', GSI_NAME: 'GSI-Category' })
  expect((result as Record<string, unknown>).email).toBe('john@example.com')
  expect(logs.join(' ')).toContain('Encontrado:')
})

test('worker flow: scan-all preset runs and logs', async () => {
  const code = `const client = DynamoDBDocumentClient.from();
const command = new ScanCommand({ TableName: TABLE_NAME, Limit: 50, ReturnConsumedCapacity: 'TOTAL' });
const { Items, Count, ConsumedCapacity } = await client.send(command);
console.log('Items returned:', Count);
console.log('RCU consumed:', ConsumedCapacity?.CapacityUnits);
return Items?.slice(0, 3);`
  const { result, logs } = await runUserCode(code, { TABLE_NAME: 'iPhone-Store', AWS_REGION: 'us-east-1', GSI_NAME: 'GSI-Category' })
  expect(Array.isArray(result)).toBe(true)
  expect((result as unknown[]).length).toBe(3)
  expect(logs.join(' ')).toContain('Items returned: 50')
})

test('worker flow: query-by-pk preset', async () => {
  const code = `const client = DynamoDBDocumentClient.from();
const command = new QueryCommand({
  TableName: TABLE_NAME,
  KeyConditionExpression: 'PK = :pk',
  ExpressionAttributeValues: { ':pk': 'MODEL#iPhone-15-Pro' },
  ReturnConsumedCapacity: 'TOTAL',
});
const { Items, Count } = await client.send(command);
console.log('Found', Count);
return Items;`
  const { result, logs } = await runUserCode(code, { TABLE_NAME: 'iPhone-Store', AWS_REGION: 'us-east-1', GSI_NAME: 'GSI-Category' })
  expect(Array.isArray(result)).toBe(true)
  expect((result as unknown[]).length).toBeGreaterThan(0)
  expect(logs[0]).toContain('Found')
})

test('worker flow: gsi-query preset sorted DESC', async () => {
  const code = `const client = DynamoDBDocumentClient.from();
const command = new QueryCommand({
  TableName: TABLE_NAME,
  IndexName: GSI_NAME,
  KeyConditionExpression: 'category = :c',
  ExpressionAttributeValues: { ':c': 'phones' },
  ScanIndexForward: false,
  Limit: 10,
});
const { Items } = await client.send(command);
return Items;`
  const { result } = await runUserCode(code, { TABLE_NAME: 'Products', AWS_REGION: 'us-east-1', GSI_NAME: 'GSI-Category' })
  const items = result as Record<string, number>[]
  expect(items.length).toBe(10)
  const prices = items.map((i) => Number(i.price))
  expect(prices.every((p, i) => i === 0 || prices[i - 1] >= p)).toBe(true)
})

test('worker flow: put-item-basic catches new Date() error', async () => {
  const code = `const client = DynamoDBDocumentClient.from();
try {
  await client.send(new PutCommand({
    TableName: TABLE_NAME,
    Item: { email: 'x@y.com', when: new Date() }
  }));
  console.log('should not reach');
} catch (err) {
  console.log('caught:', err.name);
}
return 'done';`
  const { logs } = await runUserCode(code, { TABLE_NAME: 'Users', AWS_REGION: 'us-east-1', GSI_NAME: 'GSI-Category' })
  expect(logs.join(' ')).toContain('caught: TypeError')
})

test('worker flow: update-counter preset', async () => {
  const code = `const client = DynamoDBDocumentClient.from();
const command = new UpdateCommand({
  TableName: TABLE_NAME,
  Key: { productId: 'PROD-00001' },
  UpdateExpression: 'ADD #r :inc',
  ExpressionAttributeNames: { '#r': 'rating' },
  ExpressionAttributeValues: { ':inc': 1 },
  ReturnValues: 'ALL_NEW',
});
const { Attributes } = await client.send(command);
console.log('Updated rating:', Attributes?.rating);
return Attributes;`
  const { result } = await runUserCode(code, { TABLE_NAME: 'Products', AWS_REGION: 'us-east-1', GSI_NAME: 'GSI-Category' })
  expect((result as Record<string, unknown>).productId).toBe('PROD-00001')
  expect((result as Record<string, number>).rating).toBeGreaterThan(0)
})

test('worker flow: transact-write preset commits', async () => {
  const code = `const client = DynamoDBDocumentClient.from();
const command = new TransactWriteCommand({
  TransactItems: [
    { Put: { TableName: TABLE_NAME, Item: { email: 'tx.user@example.com', name: 'Tx', active: true }, ConditionExpression: 'attribute_not_exists(email)' } },
    { Update: { TableName: TABLE_NAME, Key: { email: 'john@example.com' }, UpdateExpression: 'SET lastLogin = :now', ExpressionAttributeValues: { ':now': '2024-01-01' } } }
  ]
});
await client.send(command);
console.log('Transaction committed');
return 'ok';`
  const { logs } = await runUserCode(code, { TABLE_NAME: 'Users', AWS_REGION: 'us-east-1', GSI_NAME: 'GSI-Category' })
  expect(logs.join(' ')).toContain('Transaction committed')
})
