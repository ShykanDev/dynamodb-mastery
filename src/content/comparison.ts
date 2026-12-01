export interface ComparisonEntry {
  id: string
  category: 'read' | 'write' | 'query' | 'schema' | 'advanced'
  dynamoOperation: string
  dynamoCode: string
  firestoreOperation: string
  firestoreCode: string
  difference: string
}

export const comparisons: ComparisonEntry[] = [
  {
    id: 'get-by-key',
    category: 'read',
    dynamoOperation: 'GetItem',
    dynamoCode: `const { Item } = await client.send(new GetCommand({
  TableName: 'Users',
  Key: { email: 'john@example.com' }
}))`,
    firestoreOperation: 'getDoc',
    firestoreCode: `const snap = await getDoc(doc(db, 'users', 'john@example.com'))
const user = snap.data()`,
    difference: 'DynamoDB exige la clave completa (PK + SK si existe). Firestore solo el ID del documento. Latencia DynamoDB ~5-10ms single-digit, Firestore similar.',
  },
  {
    id: 'put',
    category: 'write',
    dynamoOperation: 'PutItem',
    dynamoCode: `await client.send(new PutCommand({
  TableName: 'Users',
  Item: { email: 'a@b.com', name: 'A' }
}))`,
    firestoreOperation: 'setDoc',
    firestoreCode: `await setDoc(doc(db, 'users', 'a@b.com'), {
  name: 'A'
})`,
    difference: 'PutItem REEMPLAZA el item completo. setDoc también reemplaza, pero puedes usar { merge: true }. En DynamoDB el merge se hace con UpdateItem.',
  },
  {
    id: 'update',
    category: 'write',
    dynamoOperation: 'UpdateItem',
    dynamoCode: `await client.send(new UpdateCommand({
  TableName: 'Users',
  Key: { email: 'a@b.com' },
  UpdateExpression: 'SET #n = :n',
  ExpressionAttributeNames: { '#n': 'name' },
  ExpressionAttributeValues: { ':n': 'B' }
}))`,
    firestoreOperation: 'updateDoc / setDoc merge',
    firestoreCode: `await updateDoc(doc(db, 'users', 'a@b.com'), {
  name: 'B'
})`,
    difference: 'DynamoDB usa UpdateExpression (SET/REMOVE/ADD/DELETE). Firestore pasa un objeto parcial. Los nombres reservados requieren ExpressionAttributeNames en DynamoDB.',
  },
  {
    id: 'delete',
    category: 'write',
    dynamoOperation: 'DeleteItem',
    dynamoCode: `await client.send(new DeleteCommand({
  TableName: 'Users',
  Key: { email: 'a@b.com' }
}))`,
    firestoreOperation: 'deleteDoc',
    firestoreCode: `await deleteDoc(doc(db, 'users', 'a@b.com'))`,
    difference: 'Ambos son idempotentes. DynamoDB cobra WCU aunque el item no exista; Firestore no cobra si no existía.',
  },
  {
    id: 'query-eq',
    category: 'query',
    dynamoOperation: 'Query (PK exacta)',
    dynamoCode: `await client.send(new QueryCommand({
  TableName: 'Orders',
  KeyConditionExpression: 'PK = :pk',
  ExpressionAttributeValues: { ':pk': 'ORDER#123' }
}))`,
    firestoreOperation: 'where ==',
    firestoreCode: `const q = query(
  collection(db, 'orders'),
  where('orderId', '==', '123')
)`,
    difference: 'Query en DynamoDB es O(items con esa PK) y súper eficiente. En Firestore un where en campo no-clave requiere un índice compuesto.',
  },
  {
    id: 'query-range',
    category: 'query',
    dynamoOperation: 'Query (BETWEEN en SK)',
    dynamoCode: `await client.send(new QueryCommand({
  TableName: 'Orders',
  KeyConditionExpression: 'PK = :pk AND SK BETWEEN :a AND :b',
  ExpressionAttributeValues: {
    ':pk': 'ORDER#123',
    ':a': 'STATUS#pending#2024-01',
    ':b': 'STATUS#pending#2024-12'
  }
}))`,
    firestoreOperation: 'where >= && where <=',
    firestoreCode: `query(collection(db, 'orders'),
  where('status', '==', 'pending'),
  where('date', '>=', start),
  where('date', '<=', end)
)`,
    difference: 'DynamoDB solo permite rango sobre la Sort Key. Firestore permite rangos sobre un campo arbitrario (con índice). Esta es la diferencia MÁS importante al migrar.',
  },
  {
    id: 'query-multi-field',
    category: 'query',
    dynamoOperation: 'Query con FilterExpression',
    dynamoCode: `await client.send(new QueryCommand({
  TableName: 'Orders',
  KeyConditionExpression: 'PK = :pk',
  FilterExpression: '#s = :status',
  ExpressionAttributeNames: { '#s': 'status' },
  ExpressionAttributeValues: { ':pk': 'ORDER#123', ':status': 'pending' }
}))`,
    firestoreOperation: 'where doble',
    firestoreCode: `query(collection(db, 'orders'),
  where('orderId', '==', '123'),
  where('status', '==', 'pending')
)`,
    difference: 'CRÍTICO: FilterExpression en DynamoDB NO reduce capacidad consumida — filtra DESPUÉS de leer. En Firestore el índice compuesto hace el filtro eficiente. Si necesitas filtrar por otro campo eficientemente, necesitas un GSI.',
  },
  {
    id: 'gsi',
    category: 'schema',
    dynamoOperation: 'Global Secondary Index',
    dynamoCode: `// Definido al crear tabla
GlobalSecondaryIndexes: [{
  IndexName: 'GSI-Category',
  KeySchema: [
    { AttributeName: 'category', KeyType: 'HASH' },
    { AttributeName: 'price', KeyType: 'RANGE' }
  ],
  Projection: { ProjectionType: 'ALL' }
}]`,
    firestoreOperation: 'Índice compuesto (automático)',
    firestoreCode: `// firestore.indexes.json
{
  "collectionGroup": "products",
  "fields": [
    { "fieldPath": "category", "order": "ASCENDING" },
    { "fieldPath": "price", "order": "DESCENDING" }
  ]
}`,
    difference: 'En Firestore los índices se crean automáticamente (o se declaran y se crean solos). En DynamoDB los GSIs son estructuras explícitas con su PROPIO throughput y costo, y solo soportan lecturas eventualmente consistentes.',
  },
  {
    id: 'transaction',
    category: 'advanced',
    dynamoOperation: 'TransactWriteItems',
    dynamoCode: `await client.send(new TransactWriteCommand({
  TransactItems: [
    { Put: { TableName: 'Users', Item: {...} } },
    { Update: { TableName: 'Orders', Key: {...}, UpdateExpression: '...' } }
  ]
}))`,
    firestoreOperation: 'runTransaction',
    firestoreCode: `await runTransaction(db, async (tx) => {
  const user = await tx.get(userRef)
  tx.set(userRef, {...})
  tx.update(orderRef, {...})
})`,
    difference: 'Ambos atómicos. DynamoDB limita a 100 items por transacción y cobra 2× WCU. Firestore limita a 500 operaciones. DynamoDB no tiene lecturas dentro de la transacción (necesitas TransactGetItems aparte).',
  },
  {
    id: 'pagination',
    category: 'advanced',
    dynamoOperation: 'LastEvaluatedKey',
    dynamoCode: `let lastKey;
do {
  const res = await client.send(new ScanCommand({
    TableName: 'Products',
    ExclusiveStartKey: lastKey,
    Limit: 100
  }));
  lastKey = res.LastEvaluatedKey;
} while (lastKey)`,
    firestoreOperation: 'startAfter + limit',
    firestoreCode: `let lastDoc;
do {
  const q = query(collection(db, 'products'),
    limit(100),
    ...(lastDoc ? [startAfter(lastDoc)] : [])
  );
  const snap = await getDocs(q);
  lastDoc = snap.docs[snap.docs.length - 1];
} while (lastDoc)`,
    difference: 'DynamoDB pagina por 1MB o por Limit. LastEvaluatedKey es la clave del último item. Firestore pagina por documento. Ambos son cursor-based, no offset.',
  },
  {
    id: 'ttl',
    category: 'advanced',
    dynamoOperation: 'TTL (Time To Live)',
    dynamoCode: `TimeToLiveSpecification: {
  Enabled: true,
  AttributeName: 'expiresAt'
}
// Item: { expiresAt: 1735689600 }`,
    firestoreOperation: 'TTL policy',
    firestoreCode: `// firestore: TTL policy on field
gcloud firestore fields ttls update expiresAt \\
  --collection-group=posts --enable-ttl`,
    difference: 'Ambos borran items expirados gratis. DynamoDB TTL es en segundos epoch y puede tardar hasta 48h en borrar. Firestore TTL también es asíncrono. Los items expirados en DynamoDB aún aparecen en Scan hasta que el proceso de TTL los borre.',
  },
]

export interface NoEquivalent {
  feature: string
  firestore: string
  dynamo: string
}

export const noEquivalents: NoEquivalent[] = [
  {
    feature: 'Búsqueda por LIKE / substring',
    firestore: 'No nativo (usa Algolia/Typesense)',
    dynamo: 'No existe. Solo begins_with sobre Sort Key. Para full-text necesitas OpenSearch o similar.',
  },
  {
    feature: 'WHERE sobre cualquier campo',
    firestore: 'Sí, con índice (simple o compuesto)',
    dynamo: 'Solo sobre PK/SK o claves de índices. Cualquier otro campo requiere FilterExpression (que escanea y cobra todo) o un GSI.',
  },
  {
    feature: 'Joins / subcollections',
    firestore: 'Subcollections anidadas, lookups por path',
    dynamo: 'No hay joins. Se resuelve con Single Table Design y desnormalización (item collections).',
  },
  {
    feature: 'ORDER BY campo arbitrario',
    firestore: 'Sí, con índice',
    dynamo: 'Solo por Sort Key (o SK de un índice). Cualquier otro orden requiere modelarlo en la SK o en un GSI.',
  },
  {
    feature: 'Array-contains / query en arrays',
    firestore: 'Sí (array-contains, array-contains-any)',
    dynamo: 'No hay operador de índice para arrays. Se modela con GSI sobre un campo escalar o con patrones de relación.',
  },
  {
    feature: 'Conteo de documentos (count)',
    firestore: 'count() aggregation query',
    dynamo: 'No nativo. Se mantiene con el Counter Pattern (UpdateItem ADD) o DescribeTable (que solo da tamaños).',
  },
]
