import type { SimulatorPreset } from './types'

function clientSetup(commands: string[]): string {
  return `import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, ${commands.join(', ')} } from '@aws-sdk/lib-dynamodb';

const TABLE = TABLE_NAME;
const client = DynamoDBDocumentClient.from(new DynamoDBClient({ region: AWS_REGION }));`
}

export const presets: SimulatorPreset[] = [
  {
    id: 'scan-all',
    label: 'Scan all (costoso)',
    env: { TABLE_NAME: 'iPhone-Store', AWS_REGION: 'us-east-1' },
    code: `${clientSetup(['ScanCommand'])}

const command = new ScanCommand({
  TableName: TABLE,
  Limit: 50,
  ReturnConsumedCapacity: 'TOTAL',
});

const { Items, Count, ScannedCount, ConsumedCapacity } = await client.send(command);

console.log('Items returned:', Count);
console.log('Items scanned:', ScannedCount);
console.log('RCU consumed:', ConsumedCapacity?.CapacityUnits);

return Items?.slice(0, 3);`,
  },
  {
    id: 'query-by-pk',
    label: 'Query por Partition Key',
    env: { TABLE_NAME: 'iPhone-Store', AWS_REGION: 'us-east-1' },
    code: `${clientSetup(['QueryCommand'])}

const command = new QueryCommand({
  TableName: TABLE,
  KeyConditionExpression: 'PK = :pk',
  ExpressionAttributeValues: { ':pk': 'MODEL#iPhone-15-Pro' },
  ReturnConsumedCapacity: 'TOTAL',
});

const { Items, Count, ConsumedCapacity } = await client.send(command);

console.log('Found', Count, 'items for iPhone-15-Pro');
console.log('RCU consumed:', ConsumedCapacity?.CapacityUnits);

return Items;`,
  },
  {
    id: 'put-item-basic',
    label: 'PutItem básico',
    env: { TABLE_NAME: 'Users', AWS_REGION: 'us-east-1' },
    code: `${clientSetup(['PutCommand'])}

const command = new PutCommand({
  TableName: TABLE,
  Item: {
    email: 'new.user@example.com',
    name: 'New User',
    createdAt: new Date().toISOString(),
    active: true,
  },
  ConditionExpression: 'attribute_not_exists(email)',
});

try {
  await client.send(command);
  console.log('User created successfully');
} catch (err) {
  console.error('Failed:', err.name, err.message);
}`,
  },
  {
    id: 'gsi-query',
    label: 'Query por GSI',
    env: { TABLE_NAME: 'Products', GSI_NAME: 'GSI-Category', AWS_REGION: 'us-east-1' },
    code: `${clientSetup(['QueryCommand'])}

const command = new QueryCommand({
  TableName: TABLE,
  IndexName: GSI_NAME,
  KeyConditionExpression: 'category = :c',
  ExpressionAttributeValues: { ':c': 'phones' },
  ScanIndexForward: false,
  Limit: 10,
  ReturnConsumedCapacity: 'TOTAL',
});

const { Items, Count } = await client.send(command);

console.log('Phones sorted by price DESC:', Count);
return Items;`,
  },
  {
    id: 'update-counter',
    label: 'Update counter',
    env: { TABLE_NAME: 'Products', AWS_REGION: 'us-east-1' },
    code: `${clientSetup(['UpdateCommand'])}

const command = new UpdateCommand({
  TableName: TABLE,
  Key: { productId: 'PROD-00001' },
  UpdateExpression: 'ADD #r :inc',
  ExpressionAttributeNames: { '#r': 'rating' },
  ExpressionAttributeValues: { ':inc': 1 },
  ReturnValues: 'ALL_NEW',
});

const { Attributes } = await client.send(command);
console.log('Updated rating:', Attributes?.rating);
return Attributes;`,
  },
  {
    id: 'transact-write',
    label: 'TransactWriteItems',
    env: { TABLE_NAME: 'Users', AWS_REGION: 'us-east-1' },
    code: `${clientSetup(['TransactWriteCommand'])}

const command = new TransactWriteCommand({
  TransactItems: [
    {
      Put: {
        TableName: TABLE,
        Item: { email: 'tx.user@example.com', name: 'Tx User', active: true },
        ConditionExpression: 'attribute_not_exists(email)',
      },
    },
    {
      Update: {
        TableName: TABLE,
        Key: { email: 'john@example.com' },
        UpdateExpression: 'SET lastLogin = :now',
        ExpressionAttributeValues: { ':now': new Date().toISOString() },
      },
    },
  ],
});

try {
  await client.send(command);
  console.log('Transaction committed');
} catch (err) {
  console.error('Transaction failed:', err.name);
  console.error(err.CancellationReasons);
}`,
  },
]

export function getPreset(id: string): SimulatorPreset | undefined {
  return presets.find((p) => p.id === id)
}
