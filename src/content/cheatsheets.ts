export interface CheatSheetSection {
  id: string
  title: string
  description: string
  entries: { label: string; code: string; note?: string }[]
}

export const cheatSheets: CheatSheetSection[] = [
  {
    id: 'sdk-commands',
    title: 'Comandos AWS SDK v3',
    description: 'Los comandos que usarás el 95% del tiempo, en español.',
    entries: [
      {
        label: 'GetItem — leer por clave',
        code: `const { Item } = await client.send(new GetCommand({
  TableName: 'Users',
  Key: { email: 'a@b.com' },
  ConsistentRead: false
}))`,
        note: 'Consistente = 2× RCU. Devuelve undefined si no existe.',
      },
      {
        label: 'PutItem — escribir (reemplaza)',
        code: `await client.send(new PutCommand({
  TableName: 'Users',
  Item: { email: 'a@b.com', name: 'A' },
  ConditionExpression: 'attribute_not_exists(email)'
}))`,
        note: 'Reemplaza el item completo. La condición evita sobrescribir.',
      },
      {
        label: 'UpdateItem — modificar parcialmente',
        code: `await client.send(new UpdateCommand({
  TableName: 'Users',
  Key: { email: 'a@b.com' },
  UpdateExpression: 'SET #n = :n ADD visits :one',
  ExpressionAttributeNames: { '#n': 'name' },
  ExpressionAttributeValues: { ':n': 'B', ':one': 1 },
  ReturnValues: 'ALL_NEW'
}))`,
        note: '#name para reservados. ReturnValues para ver el resultado.',
      },
      {
        label: 'DeleteItem — borrar por clave',
        code: `await client.send(new DeleteCommand({
  TableName: 'Users',
  Key: { email: 'a@b.com' }
}))`,
        note: 'Idempotente. Cobra WCU aunque no exista.',
      },
      {
        label: 'Query — por clave, eficiente',
        code: `await client.send(new QueryCommand({
  TableName: 'Orders',
  KeyConditionExpression: 'PK = :pk AND SK BETWEEN :a AND :b',
  ExpressionAttributeValues: { ':pk': 'O#1', ':a': 'S#a', ':b': 'S#z' },
  ScanIndexForward: false,
  Limit: 50
}))`,
        note: 'La forma correcta de leer. Requiere PK exacta.',
      },
      {
        label: 'Scan — evitar en producción',
        code: `await client.send(new ScanCommand({
  TableName: 'Orders',
  Limit: 100,
  ExclusiveStartKey: lastKey
}))`,
        note: 'Lee todo. Solo para exports/admin.',
      },
      {
        label: 'TransactWriteItems — atómico',
        code: `await client.send(new TransactWriteCommand({
  TransactItems: [
    { Put: { TableName: 'Orders', Item: {...} } },
    { Update: { TableName: 'Products', Key: {...}, UpdateExpression: 'ADD stock :neg' } }
  ]
}))`,
        note: 'Máx 100 items, 2× WCU.',
      },
    ],
  },
  {
    id: 'data-types',
    title: 'Tipos DynamoDB ↔ JavaScript',
    description: 'Cómo el DocumentClient marshalea los valores.',
    entries: [
      { label: 'String → S', code: `"hola"  →  { S: "hola" }` },
      { label: 'Number → N', code: `42  →  { N: "42" }`, note: 'Números se guardan como string.' },
      { label: 'Boolean → BOOL', code: `true  →  { BOOL: true }` },
      { label: 'null → NULL', code: `null  →  { NULL: true }` },
      { label: 'Array → L', code: `[1, "a"]  →  { L: [{ N: "1" }, { S: "a" }] }` },
      { label: 'Object → M', code: `{ a: 1 }  →  { M: { a: { N: "1" } } }` },
      { label: 'Set<string> → SS', code: `new Set(["a","b"])  →  { SS: ["a","b"] }` },
      { label: 'Uint8Array → B', code: `new Uint8Array([1])  →  { B: <bytes> }` },
      { label: 'Date → ❌ ERROR', code: `new Date()  →  TypeError`, note: 'Usa .toISOString() (S) o Date.now() (N).' },
      { label: 'undefined → ❌ ERROR', code: `{ a: undefined }  →  TypeError`, note: 'Salvo removeUndefinedValues: true.' },
    ],
  },
  {
    id: 'patterns',
    title: 'Patrones de diseño',
    description: 'Los patrones que resuelven el 90% de los casos.',
    entries: [
      {
        label: 'Single Table Design',
        code: `PK: USER#123    SK: PROFILE
PK: USER#123    SK: ORDER#2024-01-01
PK: ORDER#456   SK: ITEM#product-1`,
        note: 'Una tabla, múltiples entidades. Queries por item collection.',
      },
      {
        label: 'Temporal Queries',
        code: `PK: USER#123
SK: POST#2024-01-15T10:00:00Z
KeyCondition: PK = :u AND SK BETWEEN :start AND :end`,
        note: 'SK con timestamp ISO permite rangos ordenados.',
      },
      {
        label: 'Counter Pattern',
        code: `UpdateExpression: 'ADD #count :one'
ExpressionAttributeValues: { ':one': 1 }`,
        note: 'Incremento atómico sin lectura previa.',
      },
      {
        label: 'Enum-like fields',
        code: `status: 'active' | 'inactive' | 'pending'
// sin FK, validado en la app
ConditionExpression: '#s = :active'`,
        note: 'DynamoDB no valida enums. Valida con condiciones o en código.',
      },
      {
        label: 'Many-to-Many',
        code: `PK: USER#1   SK: GROUP#A
PK: GROUP#A  SK: USER#1
// dos items para la relación bidireccional`,
        note: 'Escribes dos items para consultar por ambos lados.',
      },
      {
        label: 'GSI sobrecargado',
        code: `GSI1PK: USER#123   GSI1SK: POST#2024-01-01
GSI1PK: GROUP#A     GSI1SK: USER#1`,
        note: 'Un solo GSI resuelve múltiples access patterns.',
      },
    ],
  },
  {
    id: 'errors',
    title: 'Errores comunes y qué significan',
    description: 'Los que verás y cómo resolverlos.',
    entries: [
      { label: 'ValidationException', code: `400 — request mal formada`, note: 'Expresión inválida, clave faltante, nombre reservado sin #alias, item >400KB.' },
      { label: 'ConditionalCheckFailedException', code: `400 — condición no cumplida`, note: 'Tu ConditionExpression falló. No se escribió nada.' },
      { label: 'ProvisionedThroughputExceededException', code: `400 — throttling`, note: 'Excediste RCU/WCU. Reintenta con backoff exponencial.' },
      { label: 'ResourceNotFoundException', code: `400 — tabla/índice no existe`, note: 'Revisa el TableName y la región.' },
      { label: 'ItemCollectionSizeLimitExceededException', code: `400 — item collection >10GB`, note: 'Solo con LSI. Una PK acumuló demasiado.' },
      { label: 'TransactionCanceledException', code: `400 — transacción abortada`, note: 'Revisa CancellationReasons para saber qué item falló.' },
    ],
  },
]
