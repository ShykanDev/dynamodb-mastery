import type { LearningModule } from '../types'

export const module5: LearningModule = {
  id: 'm5',
  number: 5,
  title: 'Local Secondary Index (LSI)',
  subtitle: 'El índice que casi nunca necesitas',
  difficulty: 'advanced',
  summary:
    'Un LSI comparte la PK de la tabla pero usa otra Sort Key. A diferencia del GSI, soporta lecturas fuertemente consistentes y comparte la item collection de la tabla (límite 10GB). Solo se crea al crear la tabla.',
  theory: [
    {
      heading: 'LSI vs GSI',
      body: 'El LSI usa la MISMA Partition Key que la tabla, pero una Sort Key diferente. Eso significa que vive en la misma partición/item collection. Por eso soporta lecturas fuertes.',
      bullets: [
        'PK del LSI = PK de la tabla (obligatorio).',
        'Solo 5 LSIs por tabla.',
        'Solo se crean en CreateTable — no se pueden añadir después.',
        'Comparten la item collection: 10GB por PK.',
      ],
    },
    {
      heading: 'Cuándo usar LSI',
      body: 'Solo cuando necesitas (a) ordenar por un segundo atributo dentro de la misma PK Y (b) lecturas fuertemente consistentes sobre ese orden. Es raro. La mayoría de casos se resuelven con GSI.',
      bullets: [
        'Útil para: "posts de un usuario ordenados por likes" con consistencia fuerte.',
        'Evítalo si puedes usar GSI (más flexible, sin límite 10GB).',
        'El límite de 10GB por item collection es el gran peligro.',
      ],
    },
    {
      heading: 'El límite de 10GB',
      body: 'Todos los items con la misma PK (tabla + sus LSIs) forman una item collection limitada a 10GB. Si la superas, ItemCollectionSizeLimitExceededException. Los GSIs no tienen este límite.',
      bullets: [
        'Con LSI, una PK no puede crecer más de 10GB.',
        'Riesgo con PKs de baja cardinalidad o "hot partitions".',
        'GSIs no comparten item collection, así que no tienen este límite.',
      ],
    },
  ],
  diagram: 'lsi',
  codeSnippet: `// LSI se define SOLO en CreateTable
await client.send(new CreateTableCommand({
  TableName: 'Users',
  KeySchema: [
    { AttributeName: 'PK', KeyType: 'HASH' },
    { AttributeName: 'SK', KeyType: 'RANGE' }
  ],
  AttributeDefinitions: [
    { AttributeName: 'PK', AttributeType: 'S' },
    { AttributeName: 'SK', AttributeType: 'S' },
    { AttributeName: 'likes', AttributeType: 'N' }
  ],
  LocalSecondaryIndexes: [{
    IndexName: 'LSI-Likes',
    KeySchema: [
      { AttributeName: 'PK', KeyType: 'HASH' },
      { AttributeName: 'likes', KeyType: 'RANGE' }
    ],
    Projection: { ProjectionType: 'ALL' }
  }],
  BillingMode: 'PAY_PER_REQUEST'
}))`,
  preset: {
    id: 'm5-preset',
    label: 'LSI: misma PK, distinto orden',
    env: { TABLE_NAME: 'iPhone-Store', AWS_REGION: 'us-east-1' },
    code: `import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, QueryCommand } from '@aws-sdk/lib-dynamodb';

const client = DynamoDBDocumentClient.from(new DynamoDBClient({}));

const res = await client.send(new QueryCommand({
  TableName: TABLE_NAME,
  KeyConditionExpression: 'PK = :pk',
  ExpressionAttributeValues: { ':pk': 'MODEL#iPhone-15-Pro' },
  Limit: 5,
  ConsistentRead: true,
  ReturnConsumedCapacity: 'TOTAL'
}));

console.log('Query con ConsistentRead sobre la tabla (LSI permite esto):');
console.log('Items:', res.Count, 'RCU:', res.ConsumedCapacity?.CapacityUnits);

return res.Items;`,
  },
  pitfalls: [
    {
      title: 'No puedes añadir un LSI después',
      body: 'Si creas la tabla sin LSI, jamás podrás añadirlo. Solo creando una tabla nueva y migrando.',
    },
    {
      title: 'El límite 10GB mata PKs calientes',
      body: 'Si una sola PK acumula >10GB (tabla + LSI), las escrituras fallan. Con GSI esto no pasa.',
    },
    {
      title: 'Solo 5 por tabla',
      body: 'A diferencia de los 20 GSIs, solo puedes tener 5 LSIs.',
    },
  ],
  firestoreNotes: [
    {
      concept: 'Índice alternativo con consistencia fuerte',
      firestore: 'Índice compuesto (siempre consistente)',
      dynamo: 'LSI (consistente fuerte, comparte partición)',
      difference: 'El LSI es el único índice de DynamoDB con consistencia fuerte, igual que Firestore. Pero es inflexible.',
    },
  ],
  quiz: [
    {
      question: '¿Qué comparte un LSI con su tabla?',
      options: ['El throughput', 'La Partition Key y la item collection', 'Nada', 'Los atributos proyectados'],
      correctIndex: 1,
      explanation: 'El LSI usa la misma PK y comparte la item collection (límite 10GB).',
    },
    {
      question: '¿Cuándo puedes crear un LSI?',
      options: ['En cualquier momento', 'Solo al crear la tabla', 'Solo con Provisioned', 'Solo con On-Demand'],
      correctIndex: 1,
      explanation: 'Los LSIs solo se definen en CreateTable. No se añaden después.',
    },
    {
      question: '¿Qué error da superar los 10GB en una item collection con LSI?',
      options: ['ValidationException', 'ItemCollectionSizeLimitExceededException', 'ProvisionedThroughputExceededException', 'ResourceNotFoundException'],
      correctIndex: 1,
      explanation: 'ItemCollectionSizeLimitExceededException indica que la item collection (tabla + LSIs) superó 10GB.',
    },
  ],
  keyQuestions: [
    { question: '¿Cuándo usar LSI en vez de GSI?', answer: 'Solo si necesitas ordenar por un segundo atributo dentro de la misma PK con consistencia fuerte. Es raro.' },
  ],
}

export const module6: LearningModule = {
  id: 'm6',
  number: 6,
  title: 'Conditional Writes y Transacciones',
  subtitle: 'Atomicidad y concurrencia optimista',
  difficulty: 'advanced',
  summary:
    'Las ConditionExpression te permiten escribir solo si se cumple una condición (concurrencia optimista). Las transacciones agrupan hasta 100 operaciones atómicas. Son la base de la integridad en DynamoDB.',
  theory: [
    {
      heading: 'ConditionExpression',
      body: 'Una condición que debe cumplirse para que la escritura ocurra. Si falla, lanza ConditionalCheckFailedException y no escribe nada. Es la base del locking optimista.',
      bullets: [
        'attribute_not_exists(PK): solo escribe si no existe (evita sobrescribir).',
        'version = :expected: concurrencia optimista (CAS).',
        'attribute_exists(PK): solo actualiza si ya existe.',
      ],
    },
    {
      heading: 'TransactWriteItems',
      body: 'Agrupa hasta 100 operaciones (Put/Update/Delete/ConditionCheck) que se aplican todas o ninguna. Atómico y aislado.',
      bullets: [
        'Máximo 100 items, 4MB total.',
        'Cobra 2× WCU por cada item.',
        'No soporta lecturas dentro (para eso TransactGetItems).',
        'Si falla, TransactionCanceledException con CancellationReasons.',
      ],
    },
    {
      heading: 'Concurrencia optimista con versión',
      body: 'Patrón: lees el item con su versión, calculas el nuevo estado, escribes con ConditionExpression version = :leida y SET version = :leida + 1. Si alguien escribió entre medio, falla y reintentas.',
      bullets: [
        'Evita lost updates sin locks.',
        'El cliente debe reintentar en ConditionalCheckFailedException.',
        'Es el patrón de DynamoDB para concurrencia.',
      ],
    },
  ],
  diagram: 'transact',
  codeSnippet: `// Concurrencia optimista
const { Item } = await client.send(new GetCommand({ TableName: 'Products', Key: { productId: 'P1' } }))

await client.send(new UpdateCommand({
  TableName: 'Products',
  Key: { productId: 'P1' },
  UpdateExpression: 'SET stock = :new, version = :newv',
  ConditionExpression: 'version = :oldv',
  ExpressionAttributeValues: {
    ':new': Item.stock - 1,
    ':newv': Item.version + 1,
    ':oldv': Item.version
  }
}))

// Transacción atómica
await client.send(new TransactWriteCommand({
  TransactItems: [
    { Put: { TableName: 'Orders', Item: { orderId: 'O1', status: 'pending' } } },
    { Update: {
      TableName: 'Products',
      Key: { productId: 'P1' },
      UpdateExpression: 'ADD reserved :one',
      ExpressionAttributeValues: { ':one': 1 }
    }}
  ]
}))`,
  preset: {
    id: 'm6-preset',
    label: 'Concurrencia optimista + Transacción',
    env: { TABLE_NAME: 'Products', AWS_REGION: 'us-east-1' },
    code: `import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand, UpdateCommand, TransactWriteCommand } from '@aws-sdk/lib-dynamodb';

const client = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const key = { productId: 'PROD-00001' };

const current = await client.send(new GetCommand({ TableName: TABLE_NAME, Key: key }));
const version = current.Item?.version ?? 0;
console.log('Versión actual:', version);

try {
  await client.send(new UpdateCommand({
    TableName: TABLE_NAME,
    Key: key,
    UpdateExpression: 'SET #v = :newv, stock = :s',
    ConditionExpression: '#v = :oldv',
    ExpressionAttributeNames: { '#v': 'version' },
    ExpressionAttributeValues: { ':newv': version + 1, ':oldv': version, ':s': 99 },
    ReturnValues: 'ALL_NEW'
  }));
  console.log('Update exitoso con versión', version + 1);
} catch (err) {
  console.error('Conflicto de concurrencia:', err.name);
}

const tx = await client.send(new TransactWriteCommand({
  TransactItems: [
    { Put: { TableName: TABLE_NAME, Item: { productId: 'PROD-TX-1', name: 'Tx Product', category: 'phones', price: 999 } } },
    { Put: { TableName: TABLE_NAME, Item: { productId: 'PROD-TX-2', name: 'Tx Product 2', category: 'phones', price: 1099 } } }
  ]
}));
console.log('Transacción confirmada');
return 'done';`,
  },
  pitfalls: [
    {
      title: 'Las transacciones no son baratas',
      body: 'TransactWriteItems cobra 2× WCU por item. Una transacción de 10 items = 20× WCU de un write normal.',
    },
    {
      title: 'No hay lecturas en la transacción',
      body: 'TransactWriteItems no lee. Si necesitas leer y escribir atómicamente, necesitas TransactGetItems + TransactWriteItems, y no son atómicos entre sí.',
    },
    {
      title: 'ConditionalCheckFailed no se reintenta solo',
      body: 'El SDK no reintenta ConditionalCheckFailedException (es lógica de negocio). Tú decides si reintentar.',
    },
  ],
  firestoreNotes: [
    {
      concept: 'Condición en escritura',
      firestore: 'No nativo (usa transacciones o security rules)',
      dynamo: 'ConditionExpression',
      difference: 'DynamoDB tiene condiciones declarativas en cada write. Firestore lo resuelve con transacciones o reglas de seguridad.',
    },
    {
      concept: 'Transacción',
      firestore: 'runTransaction (500 ops)',
      dynamo: 'TransactWriteItems (100 items)',
      difference: 'Firestore permite leer dentro de la transacción; DynamoDB no. DynamoDB cobra 2× WCU.',
    },
  ],
  quiz: [
    {
      question: '¿Qué excepción lanza una ConditionExpression que falla?',
      options: ['ValidationException', 'ConditionalCheckFailedException', 'TransactionCanceledException', 'ProvisionedThroughputExceededException'],
      correctIndex: 1,
      explanation: 'ConditionalCheckFailedException indica que la condición no se cumplió y no se escribió nada.',
    },
    {
      question: '¿Cuántos items máximo en TransactWriteItems?',
      options: ['25', '50', '100', '500'],
      correctIndex: 2,
      explanation: 'El límite es 100 items por transacción (Firestore permite 500).',
    },
    {
      question: '¿Cómo se evita el lost update?',
      options: ['Usando PutItem', 'Concurrencia optimista con version + ConditionExpression', 'Scan antes de escribir', 'No se puede'],
      correctIndex: 1,
      explanation: 'El patrón version + ConditionExpression (CAS) detecta escrituras concurrentes y falla si hubo cambio.',
    },
  ],
  keyQuestions: [
    { question: '¿Cómo hago concurrencia optimista?', answer: 'Campo version + ConditionExpression version = :expected + SET version = version + 1.' },
  ],
}

export const module7: LearningModule = {
  id: 'm7',
  number: 7,
  title: 'Pagination, Limits y Best Practices',
  subtitle: 'Leer millones de items sin morir',
  difficulty: 'intermediate',
  summary:
    'DynamoDB pagina automáticamente por 1MB. LastEvaluatedKey es el cursor. Entender Limit vs FilterExpression y el patrón de paginación es esencial para tablas grandes.',
  theory: [
    {
      heading: 'El límite de 1MB',
      body: 'Query y Scan devuelven máximo 1MB de datos por página. Si hay más, devuelven LastEvaluatedKey (la clave del último item). Para continuar, pasas ExclusiveStartKey con ese valor.',
      bullets: [
        'Limit es opcional y limita items evaluados, no bytes.',
        '1MB se aplica siempre, incluso sin Limit.',
        'LastEvaluatedKey ausente = no hay más datos.',
      ],
    },
    {
      heading: 'Paginación correcta',
      body: 'Nunca uses offset (no existe). Usa un bucle con ExclusiveStartKey hasta que LastEvaluatedKey sea undefined. Cada página es una request separada con su propio costo.',
      bullets: [
        'Guarda LastEvaluatedKey serializado como cursor para el cliente.',
        'Cada página cobra RCU independientemente.',
        'No hay skip/offset como en SQL.',
      ],
    },
    {
      heading: 'Best practices',
      body: 'Diseña para queries, no para tablas. Evita Scan. Usa PKs de alta cardinalidad. Aplica TTL para limpiar datos. Usa ProjectionExpression para leer solo lo necesario (reduce RCU).',
      bullets: [
        'Modela por access pattern primero.',
        'PK de alta cardinalidad para distribuir carga.',
        'ProjectionExpression reduce el tamaño leído y el costo.',
        'Batch operations (BatchGetItem/BatchWriteItem) para volumen.',
      ],
    },
  ],
  diagram: 'pagination',
  codeSnippet: `let lastKey: Record<string, unknown> | undefined
const all: unknown[] = []

do {
  const res = await client.send(new QueryCommand({
    TableName: 'Orders',
    KeyConditionExpression: 'PK = :pk',
    ExpressionAttributeValues: { ':pk': 'ORDER#123' },
    Limit: 100,
    ExclusiveStartKey: lastKey
  }))
  all.push(...(res.Items ?? []))
  lastKey = res.LastEvaluatedKey
} while (lastKey)

console.log('Total:', all.length)`,
  preset: {
    id: 'm7-preset',
    label: 'Paginación completa',
    env: { TABLE_NAME: 'Orders', AWS_REGION: 'us-east-1' },
    code: `import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, ScanCommand } from '@aws-sdk/lib-dynamodb';

const client = DynamoDBDocumentClient.from(new DynamoDBClient({}));

let lastKey;
let pages = 0;
let total = 0;
let totalRCU = 0;

do {
  const res = await client.send(new ScanCommand({
    TableName: TABLE_NAME,
    Limit: 1000,
    ExclusiveStartKey: lastKey,
    ReturnConsumedCapacity: 'TOTAL'
  }));
  pages++;
  total += res.Count ?? 0;
  totalRCU += res.ConsumedCapacity?.CapacityUnits ?? 0;
  lastKey = res.LastEvaluatedKey;
  console.log('Página', pages, '->', res.Count, 'items, RCU:', res.ConsumedCapacity?.CapacityUnits);
} while (lastKey && pages < 5);

console.log('Total leído:', total, 'items en', pages, 'páginas');
console.log('RCU total:', totalRCU);
return { pages, total, totalRCU };`,
  },
  pitfalls: [
    {
      title: 'Limit no es "cuántos quiero"',
      body: 'Limit corta la lectura antes del filtro. Con filtro, puedes recibir menos items que Limit aunque haya más.',
    },
    {
      title: 'No hay offset',
      body: 'Para "saltar" a la página N necesitas iterar con ExclusiveStartKey. No hay OFFSET. Diseña la UI para cursor-based pagination.',
    },
    {
      title: 'ProjectionExpression ahorra RCU',
      body: 'Leer solo los atributos necesarios reduce el tamaño leído y por tanto las RCU. Si no necesitas el item completo, proyecta.',
    },
  ],
  firestoreNotes: [
    {
      concept: 'Paginación',
      firestore: 'startAfter(doc) + limit(n)',
      dynamo: 'ExclusiveStartKey + Limit',
      difference: 'Ambos son cursor-based. DynamoDB pagina por 1MB; Firestore por número de documentos.',
    },
    {
      concept: 'Leer solo algunos campos',
      firestore: 'select(...) en query',
      dynamo: 'ProjectionExpression',
      difference: 'Ambos reducen datos leídos. En DynamoDB reduce RCU directamente.',
    },
  ],
  quiz: [
    {
      question: '¿Qué devuelve DynamoDB cuando hay más datos que una página?',
      options: ['NextToken', 'LastEvaluatedKey', 'Cursor', 'ContinuationToken'],
      correctIndex: 1,
      explanation: 'LastEvaluatedKey es la clave del último item de la página. Se pasa como ExclusiveStartKey para continuar.',
    },
    {
      question: '¿Cuál es el tamaño máximo de página?',
      options: ['100 items', '1MB', '4MB', 'Sin límite'],
      correctIndex: 1,
      explanation: 'Query y Scan devuelven máximo 1MB por página, independientemente del Limit.',
    },
    {
      question: '¿Cómo lees solo algunos atributos?',
      options: ['FilterExpression', 'ProjectionExpression', 'KeyConditionExpression', 'Limit'],
      correctIndex: 1,
      explanation: 'ProjectionExpression selecciona atributos y reduce el tamaño leído (y RCU).',
    },
  ],
  keyQuestions: [
    { question: '¿Cómo pagino correctamente?', answer: 'Bucle con ExclusiveStartKey hasta que LastEvaluatedKey sea undefined.' },
  ],
}

export const module8: LearningModule = {
  id: 'm8',
  number: 8,
  title: 'DAX, TTL, Streams y avanzados',
  subtitle: 'Cuando DynamoDB ya no es suficiente solo',
  difficulty: 'advanced',
  summary:
    'DAX es caché en memoria. TTL borra items automáticamente. Streams captura cambios para event-driven. Estas features avanzadas resuelven problemas de performance, limpieza y reactividad.',
  theory: [
    {
      heading: 'DAX (DynamoDB Accelerator)',
      body: 'Caché en memoria frente a DynamoDB. Reduce latencia de milisegundos a microsegundos para lecturas calientes. Cuesta ~$0.12/hora por nodo, así que solo vale la pena con tráfico alto.',
      bullets: [
        'Latencia de microsegundos para reads.',
        'Compatible con la API (cambio de cliente, casi cero código).',
        'Caro: ~$100/mes por nodo mínimo. No para proyectos pequeños.',
      ],
    },
    {
      heading: 'TTL (Time To Live)',
      body: 'Un atributo numérico con epoch seconds. DynamoDB borra el item automáticamente cuando expira. Gratis. Pero el borrado puede tardar hasta 48h.',
      bullets: [
        'Epoch en SEGUNDOS (no milisegundos).',
        'El item sigue visible hasta que el proceso TTL lo borra (hasta 48h).',
        'No cobra WCU por el borrado.',
      ],
    },
    {
      heading: 'DynamoDB Streams',
      body: 'Captura un flujo ordenado de cambios (insert/update/delete) por 24h. Se usa con Lambda para event-driven: reaccionar a cambios, replicar, agregar, etc.',
      bullets: [
        'Retención 24h.',
        'View types: KEYS_ONLY, NEW_IMAGE, OLD_IMAGE, NEW_AND_OLD_IMAGES.',
        'Cada shard procesa en orden.',
        'Se usa con Kinesis o Lambda.',
      ],
    },
  ],
  diagram: 'advanced',
  codeSnippet: `// TTL al crear tabla
await client.send(new CreateTableCommand({
  TableName: 'Sessions',
  KeySchema: [{ AttributeName: 'sessionId', KeyType: 'HASH' }],
  AttributeDefinitions: [{ AttributeName: 'sessionId', AttributeType: 'S' }],
  TimeToLiveSpecification: { Enabled: true, AttributeName: 'expiresAt' },
  BillingMode: 'PAY_PER_REQUEST'
}))

// Item con TTL (epoch segundos)
await client.send(new PutCommand({
  TableName: 'Sessions',
  Item: {
    sessionId: 'sess-123',
    expiresAt: Math.floor(Date.now() / 1000) + 3600
  }
}))

// Streams: definir al crear tabla
StreamSpecification: {
  StreamEnabled: true,
  StreamViewType: 'NEW_AND_OLD_IMAGES'
}`,
  preset: {
    id: 'm8-preset',
    label: 'TTL y contadores',
    env: { TABLE_NAME: 'Users', AWS_REGION: 'us-east-1' },
    code: `import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, PutCommand, GetCommand } from '@aws-sdk/lib-dynamodb';

const client = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const email = 'ttl.demo@example.com';

const ttl = Math.floor(Date.now() / 1000) + 3600;
await client.send(new PutCommand({
  TableName: TABLE_NAME,
  Item: { email, name: 'TTL Demo', expiresAt: ttl, active: true }
}));
console.log('Item creado con TTL en', ttl);

const got = await client.send(new GetCommand({ TableName: TABLE_NAME, Key: { email } }));
console.log('expiresAt:', got.Item?.expiresAt);
console.log('Expira en', new Date(got.Item?.expiresAt * 1000).toISOString());

return got.Item;`,
  },
  pitfalls: [
    {
      title: 'TTL es en segundos, no milisegundos',
      body: 'Date.now() da milisegundos. Usa Math.floor(Date.now() / 1000). Si pones milisegundos, el item expira en el año 50000.',
    },
    {
      title: 'TTL no borra instantáneamente',
      body: 'Puede tardar hasta 48h. Si necesitas borrado inmediato, hazlo con DeleteItem.',
    },
    {
      title: 'DAX es caro',
      body: 'Mínimo ~$100/mes por nodo. Para proyectos pequeños, usa ElastiCache o caché en la app.',
    },
  ],
  firestoreNotes: [
    {
      concept: 'Borrado automático',
      firestore: 'TTL policy (asíncrono)',
      dynamo: 'TTL attribute (epoch segundos, hasta 48h)',
      difference: 'Ambos asíncronos. DynamoDB TTL es un atributo del item; Firestore es una política a nivel de colección.',
    },
    {
      concept: 'Cambios en tiempo real',
      firestore: 'onSnapshot (listeners en cliente)',
      dynamo: 'Streams + Lambda (server-side)',
      difference: 'Firestore empuja cambios al cliente directamente. DynamoDB Streams es server-side; necesitas Lambda/WebSocket para llegar al cliente.',
    },
    {
      concept: 'Caché',
      firestore: 'Caché offline en SDK + CDN',
      dynamo: 'DAX (caché in-memory dedicado)',
      difference: 'Firestore cachea en el cliente por defecto. DynamoDB requiere DAX (caro) para caché de lectura.',
    },
  ],
  quiz: [
    {
      question: '¿En qué unidad va el atributo de TTL?',
      options: ['Milisegundos', 'Segundos (epoch)', 'ISO string', 'Minutos'],
      correctIndex: 1,
      explanation: 'TTL usa epoch en SEGUNDOS. Math.floor(Date.now() / 1000).',
    },
    {
      question: '¿Cuánto puede tardar TTL en borrar un item?',
      options: ['Instantáneo', 'Hasta 48 horas', 'Hasta 7 días', 'Nunca'],
      correctIndex: 1,
      explanation: 'El proceso TTL es asíncrono y puede tardar hasta 48h en borrar el item expirado.',
    },
    {
      question: '¿Qué hace DynamoDB Streams?',
      options: ['Caché de lecturas', 'Captura cambios para event-driven', 'Comprime datos', 'Borra items'],
      correctIndex: 1,
      explanation: 'Streams captura el flujo de cambios (insert/update/delete) por 24h para procesamiento con Lambda/Kinesis.',
    },
  ],
  keyQuestions: [
    { question: '¿Cuándo usar DAX?', answer: 'Con tráfico de lectura alto y latencia crítica. Es caro (~$100/mes), no para proyectos pequeños.' },
  ],
}

export const modules5to8: LearningModule[] = [module5, module6, module7, module8]
