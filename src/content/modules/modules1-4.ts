import type { LearningModule } from '../types'

export const module1: LearningModule = {
  id: 'm1',
  number: 1,
  title: 'Tablas, Partition Key y Sort Key',
  subtitle: 'El modelo de datos que lo cambia todo',
  difficulty: 'beginner',
  summary:
    'Una tabla DynamoDB no es una tabla SQL. No hay esquema fijo ni joins. Lo único que define la tabla son sus claves: Partition Key (obligatoria) y Sort Key (opcional). Dominar esto es el 80% de DynamoDB.',
  theory: [
    {
      heading: 'Partition Key (PK)',
      body: 'La PK determina en qué partición física vive el item. DynamoDB hashea la PK y la asigna a una partición. Todos los items con la misma PK viven juntos — esto es lo que permite queries eficientes sobre rangos de una misma PK.',
      bullets: [
        'Debe ser única si NO hay Sort Key (un solo item por PK).',
        'Si HAY Sort Key, la combinación (PK, SK) es única.',
        'Elige una PK con alta cardinalidad para distribuir la carga.',
      ],
    },
    {
      heading: 'Sort Key (SK)',
      body: 'Opcional. Si existe, los items con la misma PK se ordenan por SK. Esto habilita queries por rango (BETWEEN, begins_with) dentro de una misma partición sin escanear la tabla entera.',
      bullets: [
        'Permite múltiples items por PK.',
        'Se ordena lexicográficamente para strings, numéricamente para números.',
        'Patrón común: SK con timestamp para queries temporales.',
      ],
    },
    {
      heading: 'Billing Mode: On-Demand vs Provisioned',
      body: 'On-Demand (PAY_PER_REQUEST) cobra por request y escala automáticamente. Provisioned defines RCU/WCU fijas y es más barato a carga predecible pero te expones a throttling si te pasas.',
      bullets: [
        'On-Demand: ideal para tráfico impredecible o picos.',
        'Provisioned: más barato si conoces tu carga. Usa Auto Scaling.',
        'Provisioned puede lanzar ProvisionedThroughputExceededException.',
      ],
    },
  ],
  diagram: 'pk-sk',
  codeSnippet: `import { DynamoDBClient } from '@aws-sdk/client-dynamodb'
import { DynamoDBDocumentClient, PutCommand } from '@aws-sdk/lib-dynamodb'

const client = DynamoDBDocumentClient.from(new DynamoDBClient({}))

await client.send(new PutCommand({
  TableName: 'Users',
  Item: {
    PK: 'USER#123',
    SK: 'PROFILE',
    name: 'John',
    email: 'john@example.com'
  }
}))`,
  preset: {
    id: 'm1-preset',
    label: 'Explorar PK/SK',
    env: { TABLE_NAME: 'iPhone-Store', AWS_REGION: 'us-east-1' },
    code: `import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, QueryCommand } from '@aws-sdk/lib-dynamodb';

const client = DynamoDBDocumentClient.from(new DynamoDBClient({}));

const command = new QueryCommand({
  TableName: TABLE_NAME,
  KeyConditionExpression: 'PK = :pk',
  ExpressionAttributeValues: { ':pk': 'MODEL#iPhone-15-Pro' },
  Limit: 5,
  ReturnConsumedCapacity: 'TOTAL'
});

const { Items, Count, ConsumedCapacity } = await client.send(command);
console.log('Items con PK = MODEL#iPhone-15-Pro:', Count);
console.log('RCU:', ConsumedCapacity?.CapacityUnits);
return Items;`,
  },
  pitfalls: [
    {
      title: 'PK de baja cardinalidad',
      body: 'Si todas las PK valen "active", todos los items van a una sola partición y te limitas a ~1000 WCU. La clave debe distribuir.',
    },
    {
      title: 'No puedes cambiar la PK/SK después',
      body: 'La clave se define al crear la tabla y es inmutable. Cambiarla requiere crear una tabla nueva y migrar. Modela bien desde el inicio.',
    },
    {
      title: 'DynamoDB no valida tipos de datos',
      body: 'No hay esquema. Puedes meter un string en un campo que antes era número. El DocumentClient marshalea automáticamente — cuidado con new Date().',
    },
  ],
  firestoreNotes: [
    {
      concept: 'Clave primaria',
      firestore: 'ID de documento (string) en un path',
      dynamo: 'PK (+ SK opcional)',
      difference: 'Firestore tiene un ID por documento dentro de una colección. DynamoDB permite (PK, SK) compuesto para múltiples items por partición.',
    },
    {
      concept: 'Modelo de facturación',
      firestore: 'Por operación + almacenamiento',
      dynamo: 'On-Demand (por request) o Provisioned (RCU/WCU)',
      difference: 'DynamoDB permite Provisioned para ahorrar; Firestore es siempre "on-demand" efectivo.',
    },
  ],
  quiz: [
    {
      question: '¿Qué pasa si defines una tabla con PK pero SIN Sort Key?',
      options: ['Puedes tener múltiples items por PK', 'Solo puede haber un item por valor de PK', 'La tabla no puede crearse', 'Los items se ordenan automáticamente'],
      correctIndex: 1,
      explanation: 'Sin Sort Key, la PK es la clave única. Dos PutItem con la misma PK sobrescriben el mismo item.',
    },
    {
      question: '¿Cuál es la ventaja principal de tener Sort Key?',
      options: ['Ahorrar dinero', 'Permitir múltiples items por PK y queries por rango', 'Hacer la tabla más rápida siempre', 'Evitar el throttling'],
      correctIndex: 1,
      explanation: 'La SK permite (a) varios items por PK y (b) queries por rango como BETWEEN o begins_with dentro de la misma partición.',
    },
    {
      question: 'En modo Provisioned, ¿qué error ves si excedes el throughput?',
      options: ['ValidationException', 'ProvisionedThroughputExceededException', 'ResourceNotFoundException', 'ItemCollectionSizeLimitExceededException'],
      correctIndex: 1,
      explanation: 'ProvisionedThroughputExceededException indica que excediste las RCU/WCU configuradas. Es retryable con backoff.',
    },
  ],
  challengeId: 'c1',
  keyQuestions: [
    { question: '¿Cuándo necesitas Sort Key?', answer: 'Cuando necesitas múltiples items relacionados bajo la misma PK, o cuando necesitas queries por rango/orden.' },
    { question: '¿Qué es On-Demand vs Provisioned?', answer: 'On-Demand cobra por request y escala sola. Provisioned reserva RCU/WCU fijas, más barato pero con riesgo de throttling.' },
  ],
}

export const module2: LearningModule = {
  id: 'm2',
  number: 2,
  title: 'CRUD: Put, Get, Update, Delete',
  subtitle: 'Las cuatro operaciones que usarás siempre',
  difficulty: 'beginner',
  summary:
    'Toda operación de DynamoDB opera por clave. GetItem y DeleteItem necesitan la clave exacta. PutItem reemplaza. UpdateItem modifica parcialmente. Cada una tiene su costo en RCU/WCU.',
  theory: [
    {
      heading: 'PutItem — reemplazo total',
      body: 'PutItem escribe un item completo. Si ya existe uno con la misma clave, lo REEMPLAZA por completo (los atributos no incluidos desaparecen).',
      bullets: [
        'Cobra WCU según el tamaño del item nuevo.',
        'Usa ConditionExpression: attribute_not_exists(PK) para evitar sobrescribir.',
        'No es un merge. Para merge usa UpdateItem.',
      ],
    },
    {
      heading: 'GetItem — por clave exacta',
      body: 'Necesita la clave completa (PK + SK si aplica). Es la lectura más rápida y barata: apunta directamente a la partición.',
      bullets: [
        'Cobra RCU según el tamaño del item (mínimo 0.5 RCU eventualmente consistente).',
        'ConsistentRead: true duplica el RCU pero te da el valor más reciente.',
        'Devuelve Item: undefined si no existe (no es error).',
      ],
    },
    {
      heading: 'UpdateItem — modificación parcial',
      body: 'Usa UpdateExpression con SET, REMOVE, ADD, DELETE. Es atómico y cobra según el mayor tamaño entre el item antes y después.',
      bullets: [
        'ADD sirve para contadores atómicos: ADD #count :one.',
        'SET #name = :val para asignar; REMOVE #attr para borrar.',
        'ReturnValues: ALL_NEW te devuelve el item actualizado.',
      ],
    },
    {
      heading: 'DeleteItem — por clave',
      body: 'Borra el item con esa clave exacta. Es idempotente: borrar algo inexistente no falla, pero sí cobra WCU.',
      bullets: [
        'Cobra WCU según el tamaño del item borrado.',
        'Puedes usar ConditionExpression para borrar solo si se cumple algo.',
        'No confundir con DeleteTable.',
      ],
    },
  ],
  diagram: 'crud',
  codeSnippet: `import { PutCommand, GetCommand, UpdateCommand, DeleteCommand } from '@aws-sdk/lib-dynamodb'

await client.send(new PutCommand({ TableName: 'Users', Item: { email: 'a@b.com', name: 'A' } }))

const { Item } = await client.send(new GetCommand({ TableName: 'Users', Key: { email: 'a@b.com' } }))

await client.send(new UpdateCommand({
  TableName: 'Users',
  Key: { email: 'a@b.com' },
  UpdateExpression: 'SET #n = :n',
  ExpressionAttributeNames: { '#n': 'name' },
  ExpressionAttributeValues: { ':n': 'B' },
  ReturnValues: 'ALL_NEW'
}))

await client.send(new DeleteCommand({ TableName: 'Users', Key: { email: 'a@b.com' } }))`,
  preset: {
    id: 'm2-preset',
    label: 'Ciclo CRUD',
    env: { TABLE_NAME: 'Users', AWS_REGION: 'us-east-1' },
    code: `import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, PutCommand, GetCommand, UpdateCommand, DeleteCommand } from '@aws-sdk/lib-dynamodb';

const client = DynamoDBDocumentClient.from(new DynamoDBClient({}));
const key = { email: 'crud.demo@example.com' };

await client.send(new PutCommand({
  TableName: TABLE_NAME,
  Item: { ...key, name: 'Demo', createdAt: new Date().toISOString() }
}));
console.log('1. PutItem OK');

const before = await client.send(new GetCommand({ TableName: TABLE_NAME, Key: key }));
console.log('2. GetItem:', before.Item?.name);

const updated = await client.send(new UpdateCommand({
  TableName: TABLE_NAME,
  Key: key,
  UpdateExpression: 'SET #n = :n ADD loginCount :one',
  ExpressionAttributeNames: { '#n': 'name' },
  ExpressionAttributeValues: { ':n': 'Demo Updated', ':one': 1 },
  ReturnValues: 'ALL_NEW'
}));
console.log('3. UpdateItem:', updated.Attributes?.name, 'logins:', updated.Attributes?.loginCount);

await client.send(new DeleteCommand({ TableName: TABLE_NAME, Key: key }));
console.log('4. DeleteItem OK');

return 'CRUD cycle complete';`,
  },
  pitfalls: [
    {
      title: 'PutItem borra atributos que no envías',
      body: 'Si un item tenía 5 atributos y haces PutItem con 3, los otros 2 desaparecen. Es reemplazo total, no merge.',
    },
    {
      title: 'new Date() explota',
      body: 'DynamoDB no tiene tipo fecha. El DocumentClient lanza "Unsupported type passed" con new Date(). Usa .toISOString() (string) o Date.now() (número).',
    },
    {
      title: 'UpdateItem crea el item si no existe',
      body: 'Si la clave no existe, UpdateItem la crea con los atributos del update. No es un error. Usa ConditionExpression: attribute_exists(PK) si quieres evitarlo.',
    },
  ],
  firestoreNotes: [
    {
      concept: 'Escritura',
      firestore: 'setDoc (reemplaza), updateDoc (merge)',
      dynamo: 'PutItem (reemplaza), UpdateItem (merge)',
      difference: 'DynamoDB no tiene un setDoc con merge nativo. PutItem siempre reemplaza; el merge es UpdateItem.',
    },
    {
      concept: 'Contador atómico',
      firestore: 'FieldValue.increment(1)',
      dynamo: 'UpdateExpression: ADD count :one',
      difference: 'Ambos atómicos. DynamoDB ADD es atómico a nivel de item; no hay lectura previa.',
    },
    {
      concept: 'Lectura consistente',
      firestore: 'Siempre consistente (single-region)',
      dynamo: 'Eventualmente consistente por defecto; ConsistentRead: true para fuerte',
      difference: 'DynamoDB cobra 2× RCU por lectura fuerte. Firestore no tiene este trade-off visible.',
    },
  ],
  quiz: [
    {
      question: 'Si haces PutItem en un item existente con menos atributos, ¿qué pasa?',
      options: ['Se mezclan los atributos', 'Se reemplaza el item completo', 'Lanza un error', 'Se ignora'],
      correctIndex: 1,
      explanation: 'PutItem reemplaza el item entero. Los atributos no incluidos se pierden.',
    },
    {
      question: '¿Cómo incrementas un contador atómicamente?',
      options: ['GetItem + PutItem', 'UpdateExpression: ADD', 'PutItem con el nuevo valor', 'No se puede'],
      correctIndex: 1,
      explanation: 'ADD es atómico y no requiere lectura previa. Es el Counter Pattern.',
    },
    {
      question: '¿Qué pasa si pasas new Date() a un PutCommand?',
      options: ['Se guarda como timestamp', 'Se guarda como string ISO', 'Lanza TypeError', 'Se guarda como número epoch'],
      correctIndex: 2,
      explanation: 'DynamoDB no tiene tipo fecha. Debes serializar: toISOString() o Date.now().',
    },
  ],
  keyQuestions: [
    { question: '¿PutItem hace merge?', answer: 'No. Reemplaza el item completo. Para merge parcial usa UpdateItem.' },
    { question: '¿Cómo se cobra una lectura?', answer: 'Por tamaño: 4KB = 1 RCU fuerte o 0.5 eventualmente consistente.' },
  ],
}

export const module3: LearningModule = {
  id: 'm3',
  number: 3,
  title: 'Scan vs Query',
  subtitle: 'La diferencia entre 5ms y 5 segundos',
  difficulty: 'intermediate',
  summary:
    'Query apunta a una partición específica usando la clave. Scan recorre la tabla ENTERA. Usar Scan en producción con datos grandes es el error #1 de costos y latencia en DynamoDB.',
  theory: [
    {
      heading: 'Query — acceso dirigido',
      body: 'Query requiere una KeyConditionExpression con la PK exacta. DynamoDB va directo a la partición y lee solo esos items. Costo proporcional a los items de esa PK, no al total de la tabla.',
      bullets: [
        'Requiere PK exacta (=). SK puede usar BETWEEN, <, >, begins_with.',
        'O(log n) efectivo: no importa si la tabla tiene 10 items o 10 millones.',
        'Puedes añadir FilterExpression (pero cobra lo leído, no lo devuelto).',
      ],
    },
    {
      heading: 'Scan — recorrido total',
      body: 'Scan lee cada item de la tabla, página por página (1MB). Es O(n): con 10k items es lento y caro. Solo aceptable para tablas pequeñas, exports o admin tools.',
      bullets: [
        'Cobra RCU por CADA item leído, no por los que devuelves.',
        'Limit corta la página, pero no reduce el costo de lo leído.',
        'FilterExpression filtra después de leer: pagas todo.',
      ],
    },
    {
      heading: 'El costo de Scan con filtro',
      body: 'Si haces Scan con Limit: 100 y FilterExpression que deja 3 items, cobras 100 items de RCU. El filtro es post-lectura. Por eso Scan + filtro es caro y lento.',
      bullets: [
        'ScannedCount = items leídos (cobrados).',
        'Count = items devueltos (tras filtro).',
        'Si Count << ScannedCount, tu diseño de claves está mal.',
      ],
    },
  ],
  diagram: 'scan-query',
  schema: {
    title: 'Base de datos: Farmacia',
    description:
      'Este simulador trabaja sobre la tabla Farmacia. PK agrupa los lotes de cada medicamento y SK ordena los lotes por número y fecha de caducidad. Usa esta estructura para idear tus propios retos de Scan vs Query.',
    json: `{
  "TableName": "Farmacia",
  "BillingMode": "PAY_PER_REQUEST",
  "KeySchema": [
    { "AttributeName": "PK", "KeyType": "HASH" },
    { "AttributeName": "SK", "KeyType": "RANGE" }
  ],
  "ItemCount": 38,
  "GlobalSecondaryIndexes": [
    {
      "IndexName": "GSI-Categoria",
      "KeySchema": [
        { "AttributeName": "categoria", "KeyType": "HASH" },
        { "AttributeName": "precio", "KeyType": "RANGE" }
      ],
      "Projection": { "ProjectionType": "ALL" }
    }
  ],
  "sampleItems": [
    {
      "PK": "MED#Paracetamol 500mg",
      "SK": "LOTE#L001#2024-01-15",
      "categoria": "analgesico",
      "precio": 25.5,
      "nombre": "Paracetamol 500mg",
      "lote": "L001",
      "cantidad": 320,
      "caducidad": "2024-01-15",
      "receta": false
    },
    {
      "PK": "MED#Paracetamol 500mg",
      "SK": "LOTE#L002#2024-04-20",
      "categoria": "analgesico",
      "precio": 25.5,
      "nombre": "Paracetamol 500mg",
      "lote": "L002",
      "cantidad": 180,
      "caducidad": "2024-04-20",
      "receta": false
    },
    {
      "PK": "MED#Amoxicilina 500mg",
      "SK": "LOTE#L001#2024-02-10",
      "categoria": "antibiotico",
      "precio": 78.9,
      "nombre": "Amoxicilina 500mg",
      "lote": "L001",
      "cantidad": 95,
      "caducidad": "2024-02-10",
      "receta": true
    }
  ]
}`,
  },
  codeSnippet: `// MAL: Scan con filtro (cobra todo)
await client.send(new ScanCommand({
  TableName: 'Orders',
  FilterExpression: '#s = :s',
  ExpressionAttributeNames: { '#s': 'status' },
  ExpressionAttributeValues: { ':s': 'pending' }
}))

// BIEN: Query por clave (cobra solo lo que coincide)
await client.send(new QueryCommand({
  TableName: 'Orders',
  KeyConditionExpression: 'PK = :pk',
  ExpressionAttributeValues: { ':pk': 'ORDER#123' }
}))`,
  preset: {
    id: 'm3-preset',
    label: 'Farmacia: Scan vs Query',
    env: { TABLE_NAME: 'Farmacia', AWS_REGION: 'us-east-1' },
    code: `import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, ScanCommand, QueryCommand } from '@aws-sdk/lib-dynamodb';

const client = DynamoDBDocumentClient.from(new DynamoDBClient({}));

/*const scanRes = await client.send(new ScanCommand({
  TableName: TABLE_NAME,
  Limit: 100,
  FilterExpression: '#c = :c',
  ExpressionAttributeNames: { '#c': 'categoria' },
  ExpressionAttributeValues: { ':c': 'analgesico' },
  ReturnConsumedCapacity: 'TOTAL'
}));
console.log('SCAN -> leídos:', scanRes.ScannedCount, 'devueltos:', scanRes.Count);
console.log('SCAN RCU:', scanRes.ConsumedCapacity?.CapacityUnits);

const queryRes = await client.send(new QueryCommand({
  TableName: TABLE_NAME,
  KeyConditionExpression: 'PK = :pk',
  ExpressionAttributeValues: { ':pk': 'MED#Paracetamol 500mg' },
  ReturnConsumedCapacity: 'TOTAL'
}));
console.log('QUERY -> leídos:', queryRes.ScannedCount, 'devueltos:', queryRes.Count);
console.log('QUERY RCU:', queryRes.ConsumedCapacity?.CapacityUnits);

return { scanRCU: scanRes.ConsumedCapacity?.CapacityUnits, queryRCU: queryRes.ConsumedCapacity?.CapacityUnits };*/`,
  },
  pitfalls: [
    {
      title: 'Scan no escala',
      body: 'Con 10k items y 1KB cada uno, un Scan completo lee ~10MB = ~2500 RCU. Un Query por PK lee 1 item = 0.5 RCU. La diferencia es 5000x.',
    },
    {
      title: 'FilterExpression no es gratis',
      body: 'Muchos creen que el filtro reduce el costo. NO. Se cobra todo lo leído antes de filtrar.',
    },
    {
      title: 'Parallel Scan para tablas grandes',
      body: 'Si de verdad necesitas Scan (migración, export), usa Parallel Scan con Segment/TotalSegments para dividir el trabajo.',
    },
  ],
  firestoreNotes: [
    {
      concept: 'Filtrar por campo',
      firestore: 'where("status", "==", "pending") — eficiente con índice',
      dynamo: 'Solo eficiente sobre PK/SK. Otros campos: FilterExpression (cobra todo) o GSI',
      difference: 'La diferencia más dolorosa al migrar. Firestore indexa cualquier campo; DynamoDB solo claves.',
    },
    {
      concept: 'Recorrer todo',
      firestore: 'getDocs(collection) — lee todo (paginado)',
      dynamo: 'Scan — lee todo (paginado, 1MB)',
      difference: 'Ambos son caros a escala. Firestore factura por documento leído; DynamoDB por RCU (4KB).',
    },
  ],
  quiz: [
    {
      question: '¿Qué hace Scan que lo hace tan caro?',
      options: ['Lee solo las claves', 'Lee cada item de la tabla', 'Requiere un índice', 'Cobra solo lo devuelto'],
      correctIndex: 1,
      explanation: 'Scan lee todos los items de la tabla (paginado a 1MB). Cobra RCU por todo lo leído.',
    },
    {
      question: 'Si Scan con Limit 100 y filtro devuelve 3 items, ¿cuánto cobras?',
      options: ['3 items', '100 items', '0 items', 'Depende del filtro'],
      correctIndex: 1,
      explanation: 'El filtro es post-lectura. Pagas los 100 items evaluados, devuelvas 3 o no.',
    },
    {
      question: '¿Cuándo usarías Scan legítimamente?',
      options: ['Búsqueda en producción', 'Export/migración o tablas pequeñas', 'Queries por PK', 'Nunca'],
      correctIndex: 1,
      explanation: 'Scan es aceptable para exports, migraciones, tablas pequeñas o herramientas admin — no para queries de producción.',
    },
  ],
  challengeId: 'c2',
  keyQuestions: [
    { question: '¿Por qué mi app se vuelve lenta con 10k items?', answer: 'Probablemente usas Scan. Query por clave es O(items de esa PK), no O(total).' },
    { question: '¿FilterExpression reduce el costo?', answer: 'No. Filtra después de leer; cobras todos los items evaluados.' },
  ],
}

export const module4: LearningModule = {
  id: 'm4',
  number: 4,
  title: 'Global Secondary Index (GSI)',
  subtitle: 'Consultar por otros campos sin escanear',
  difficulty: 'intermediate',
  summary:
    'Un GSI es una copia de la tabla con una PK/SK distinta. Te permite consultar por un campo que no es la clave de la tabla. Es la respuesta a "¿por qué no puedo hacer WHERE libremente?".',
  theory: [
    {
      heading: 'Qué es un GSI',
      body: 'Un GSI proyecta algunos o todos los atributos de la tabla bajo una clave alternativa. Tiene su propia PK/SK y su propio throughput. Puedes tener hasta 20 GSIs.',
      bullets: [
        'Solo lecturas EVENTUALMENTE consistentes (no hay ConsistentRead).',
        'Tiene su propio throughput (RCU/WCU separadas de la tabla).',
        'Se puede crear/borrar en cualquier momento (a diferencia de LSI).',
        'Cada item que cumple la clave del índice se replica automáticamente.',
      ],
    },
    {
      heading: 'Projection',
      body: 'Controla qué atributos se copian al índice. KEYS_ONLY (más barato), INCLUDE (atributos específicos), ALL (todo, más caro pero flexible).',
      bullets: [
        'KEYS_ONLY: solo claves. Necesitas GetItem extra para el resto.',
        'INCLUDE: claves + atributos elegidos. Equilibrio.',
        'ALL: todo. Más storage, pero Query devuelve el item completo.',
      ],
    },
    {
      heading: 'Patrones con GSI',
      body: 'El GSI sobrecargado es clave en Single Table Design: usas atributos genéricos GSI1PK/GSI1SK para representar múltiples access patterns con un solo índice.',
      bullets: [
        'Sparse index: solo items con el atributo del índice aparecen.',
        'GSI1PK/GSI1SK permiten invertir relaciones (ver posts de un usuario).',
        'Cuidado con el throttling: el GSI tiene su propia capacidad.',
      ],
    },
  ],
  diagram: 'gsi',
  codeSnippet: `// Definir GSI al crear tabla
await client.send(new CreateTableCommand({
  TableName: 'Products',
  KeySchema: [{ AttributeName: 'productId', KeyType: 'HASH' }],
  AttributeDefinitions: [
    { AttributeName: 'productId', AttributeType: 'S' },
    { AttributeName: 'category', AttributeType: 'S' },
    { AttributeName: 'price', AttributeType: 'N' }
  ],
  GlobalSecondaryIndexes: [{
    IndexName: 'GSI-Category',
    KeySchema: [
      { AttributeName: 'category', KeyType: 'HASH' },
      { AttributeName: 'price', KeyType: 'RANGE' }
    ],
    Projection: { ProjectionType: 'ALL' }
  }],
  BillingMode: 'PAY_PER_REQUEST'
}))

// Consultar por GSI
await client.send(new QueryCommand({
  TableName: 'Products',
  IndexName: 'GSI-Category',
  KeyConditionExpression: 'category = :c',
  ExpressionAttributeValues: { ':c': 'phones' },
  ScanIndexForward: false
}))`,
  preset: {
    id: 'm4-preset',
    label: 'Query por GSI-Category',
    env: { TABLE_NAME: 'Products', GSI_NAME: 'GSI-Category', AWS_REGION: 'us-east-1' },
    code: `import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, QueryCommand } from '@aws-sdk/lib-dynamodb';

const client = DynamoDBDocumentClient.from(new DynamoDBClient({}));

const res = await client.send(new QueryCommand({
  TableName: TABLE_NAME,
  IndexName: GSI_NAME,
  KeyConditionExpression: 'category = :c',
  ExpressionAttributeValues: { ':c': 'phones' },
  ScanIndexForward: false,
  Limit: 10,
  ReturnConsumedCapacity: 'TOTAL'
}));

console.log('Top 10 phones por precio DESC:');
res.Items?.forEach(p => console.log(' -', p.name, '$' + p.price));
console.log('RCU:', res.ConsumedCapacity?.CapacityUnits);

return res.Items;`,
  },
  pitfalls: [
    {
      title: 'GSI no es consistente fuerte',
      body: 'No puedes hacer ConsistentRead: true en un GSI. Lanza ValidationException. Los datos pueden ir con retraso de milisegundos.',
    },
    {
      title: 'GSI tiene su propio throttling',
      body: 'Si provisionas poco throughput en el GSI, puedes throttlear ahí aunque la tabla tenga capacidad de sobra.',
    },
    {
      title: 'GSI duplica el costo de escritura',
      body: 'Cada write en la tabla se propaga al GSI. Si tienes 3 GSIs con Projection ALL, escribes 4× los datos.',
    },
  ],
  firestoreNotes: [
    {
      concept: 'Índice secundario',
      firestore: 'Índice compuesto (declarativo, automático)',
      dynamo: 'GSI (explícito, con throughput y projection)',
      difference: 'Firestore crea índices solos. DynamoDB los diseñas a mano, con costo y consistencia propia.',
    },
    {
      concept: 'Consistencia en índice',
      firestore: 'Consistente (el índice es parte del query engine)',
      dynamo: 'Eventual (GSI se replica async)',
      difference: 'Un Query en GSI de DynamoDB puede no ver un item recién escrito durante milisegundos.',
    },
  ],
  quiz: [
    {
      question: '¿Qué consistencia soporta un GSI?',
      options: ['Fuerte', 'Eventual', 'Ambas', 'Depende del billing mode'],
      correctIndex: 1,
      explanation: 'Los GSIs solo soportan lecturas eventualmente consistentes. ConsistentRead: true lanza ValidationException.',
    },
    {
      question: '¿Cuántos GSIs puedes tener por tabla?',
      options: ['5', '10', '20', 'Ilimitados'],
      correctIndex: 2,
      explanation: 'El límite por defecto es 20 GSIs por tabla.',
    },
    {
      question: '¿Qué hace Projection KEYS_ONLY?',
      options: ['Copia todo', 'Copia solo las claves', 'No copia nada', 'Copia atributos específicos'],
      correctIndex: 1,
      explanation: 'KEYS_ONLY proyecta solo las claves del índice y de la tabla. Para el resto necesitas GetItem.',
    },
  ],
  keyQuestions: [
    { question: '¿Por qué no puedo usar WHERE columna = valor libremente?', answer: 'Porque DynamoDB solo indexa claves. Para consultar otro campo necesitas un GSI.' },
    { question: '¿Cómo busco por category sin escanear?', answer: 'Creas un GSI con category como PK y consultas con Query sobre el índice.' },
  ],
}
