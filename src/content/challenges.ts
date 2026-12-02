import type { Challenge } from './types'

export const challenges: Challenge[] = [
  {
    id: 'c1',
    title: 'Obtener un usuario por email',
    difficulty: 'beginner',
    prompt:
      'Tienes una tabla Users con PK = email. Escribe código para obtener el usuario con email "john@example.com". Bonus: maneja el caso de que el usuario no exista.',
    hint: 'Usa GetCommand con Key: { email: "john@example.com" }. Revisa si Item es undefined.',
    starterCode: `import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand } from '@aws-sdk/lib-dynamodb';

const client = DynamoDBDocumentClient.from(new DynamoDBClient({}));

// Obtén el usuario con email john@example.com
// Bonus: maneja el caso de que no exista

`,
    solutionCode: `import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand } from '@aws-sdk/lib-dynamodb';

const client = DynamoDBDocumentClient.from(new DynamoDBClient({}));

const { Item } = await client.send(new GetCommand({
  TableName: 'Users',
  Key: { email: 'john@example.com' }
}));

if (!Item) {
  console.log('Usuario no encontrado');
} else {
  console.log('Encontrado:', Item.name);
}

return Item;`,
    tableName: 'Users',
    assert: (result: unknown) => {
      const item = result as Record<string, unknown> | null
      if (!item) return { pass: false, message: 'No se devolvió ningún item. Asegúrate de hacer return del Item.' }
      if (item.email !== 'john@example.com') return { pass: false, message: 'El item no es john@example.com.' }
      if (!item.name) return { pass: false, message: 'El item no tiene el campo name.' }
      return { pass: true, message: '¡Correcto! Obtuviste el usuario por su Partition Key.' }
    },
  },
  {
    id: 'c2',
    title: 'Query por estado y rango de fecha',
    difficulty: 'intermediate',
    prompt:
      'Tienes una tabla Orders con PK: orderId, SK: #STATUS#date. Usa Query para obtener todos los pedidos STATUS=pending ordenados por fecha. Hint: usa KeyConditionExpression con BETWEEN sobre la SK.',
    hint: 'KeyConditionExpression: "PK = :id AND SK BETWEEN :start AND :end" con valores "STATUS#pending#2024-01-01" y "STATUS#pending#2024-12-31".',
    starterCode: `import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, QueryCommand } from '@aws-sdk/lib-dynamodb';

const client = DynamoDBDocumentClient.from(new DynamoDBClient({}));

// Query de pedidos pending de un orderId
// PK = ORDER#000001, SK = STATUS#pending#<fecha>

`,
    solutionCode: `import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, QueryCommand } from '@aws-sdk/lib-dynamodb';

const client = DynamoDBDocumentClient.from(new DynamoDBClient({}));

const res = await client.send(new QueryCommand({
  TableName: 'Orders',
  KeyConditionExpression: 'PK = :pk AND SK BETWEEN :start AND :end',
  ExpressionAttributeValues: {
    ':pk': 'ORDER#000001',
    ':start': 'STATUS#pending#',
    ':end': 'STATUS#pending#9999'
  }
}));

console.log('Pedidos pending:', res.Count);
return res.Items;`,
    tableName: 'Orders',
    assert: (result: unknown) => {
      if (!Array.isArray(result)) return { pass: false, message: 'Debes devolver el array de Items.' }
      const items = result as Record<string, unknown>[]
      if (items.length === 0) return { pass: false, message: 'No se encontraron pedidos. Revisa la KeyConditionExpression.' }
      const allPending = items.every((it) => it.status === 'pending')
      if (!allPending) return { pass: false, message: 'Algunos items no son pending. Ajusta el rango de la SK.' }
      return { pass: true, message: `¡Correcto! ${items.length} pedidos pending ordenados por fecha.` }
    },
  },
  {
    id: 'c3',
    title: 'Query por GSI sin Scan',
    difficulty: 'advanced',
    prompt:
      'Tienes una tabla Products con GSI GSI-Category sobre el campo category. Escribe un Query que obtenga 10 productos de categoría "phones" ordenados por price DESC. Restricción: NO uses Scan en ningún momento.',
    hint: 'QueryCommand con IndexName: "GSI-Category", KeyConditionExpression: "category = :c", ScanIndexForward: false, Limit: 10.',
    starterCode: `import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, QueryCommand } from '@aws-sdk/lib-dynamodb';

const client = DynamoDBDocumentClient.from(new DynamoDBClient({}));

// Query sobre GSI-Category: 10 phones, price DESC
// NO uses Scan

`,
    solutionCode: `import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, QueryCommand } from '@aws-sdk/lib-dynamodb';

const client = DynamoDBDocumentClient.from(new DynamoDBClient({}));

const res = await client.send(new QueryCommand({
  TableName: 'Products',
  IndexName: 'GSI-Category',
  KeyConditionExpression: 'category = :c',
  ExpressionAttributeValues: { ':c': 'phones' },
  ScanIndexForward: false,
  Limit: 10
}));

return res.Items;`,
    tableName: 'Products',
    assert: (result: unknown) => {
      if (!Array.isArray(result)) return { pass: false, message: 'Debes devolver el array de Items.' }
      const items = result as Record<string, unknown>[]
      if (items.length === 0) return { pass: false, message: 'No se encontraron productos. ¿Usaste el IndexName correcto?' }
      if (items.length > 10) return { pass: false, message: 'Devuelve máximo 10 items (usa Limit: 10).' }
      const allPhones = items.every((it) => it.category === 'phones')
      if (!allPhones) return { pass: false, message: 'Algunos items no son de categoría phones.' }
      const prices = items.map((it) => Number(it.price))
      const sortedDesc = prices.every((p, i) => i === 0 || prices[i - 1] >= p)
      if (!sortedDesc) return { pass: false, message: 'Los precios no están en orden DESC. Usa ScanIndexForward: false.' }
      return { pass: true, message: `¡Correcto! ${items.length} phones ordenados por precio descendente.` }
    },
  },
  {
    id: 'c4',
    title: 'Migrar query de Firestore a DynamoDB',
    difficulty: 'advanced',
    prompt: `Migra esta operación de Firestore a DynamoDB:

db.collection('posts').where('author', '==', 'alice').where('status', '==', 'published').orderBy('date', 'desc').limit(20)

En DynamoDB no puedes filtrar por dos campos arbitrarios eficientemente. Necesitas modelar: usa una PK compuesta tipo "AUTHOR#alice#STATUS#published" y SK = "POST#<date>", consulta por PK y ordena DESC con Limit 20.`,
    hint: 'PK = "AUTHOR#alice#STATUS#published" (combina ambos campos), SK = "POST#<iso date>". Query por PK con ScanIndexForward: false y Limit: 20.',
    starterCode: `import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, QueryCommand } from '@aws-sdk/lib-dynamodb';

const client = DynamoDBDocumentClient.from(new DynamoDBClient({}));

// Migra el query de Firestore a DynamoDB
// Modelo: PK = AUTHOR#alice#STATUS#published, SK = POST#<fecha>
// Obtén 20 posts ordenados por fecha DESC

`,
    solutionCode: `import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, QueryCommand } from '@aws-sdk/lib-dynamodb';

const client = DynamoDBDocumentClient.from(new DynamoDBClient({}));

const res = await client.send(new QueryCommand({
  TableName: 'Posts',
  KeyConditionExpression: 'PK = :pk',
  ExpressionAttributeValues: {
    ':pk': 'AUTHOR#alice#STATUS#published'
  },
  ScanIndexForward: false,
  Limit: 20
}));

return res.Items;`,
    tableName: 'Posts',
    assert: (result: unknown) => {
      if (!Array.isArray(result)) return { pass: false, message: 'Debes devolver el array de Items.' }
      const items = result as Record<string, unknown>[]
      if (items.length === 0) return { pass: false, message: 'No se encontraron posts. Revisa el PK compuesto "AUTHOR#alice#STATUS#published".' }
      if (items.length > 20) return { pass: false, message: 'Devuelve máximo 20 items (usa Limit: 20).' }
      const allAlice = items.every((it) => it.author === 'alice')
      const allPublished = items.every((it) => it.status === 'published')
      if (!allAlice || !allPublished) return { pass: false, message: 'Algún item no es de alice o no está published. Revisa la PK compuesta.' }
      const dates = items.map((it) => String(it.date))
      const sortedDesc = dates.every((d, i) => i === 0 || dates[i - 1] >= d)
      if (!sortedDesc) return { pass: false, message: 'Los posts no están en orden DESC. Usa ScanIndexForward: false.' }
      return {
        pass: true,
        message: `¡Correcto! ${items.length} posts de alice (published), más recientes primero. Migraste el query multi-campo combinando author+status en la PK.`,
      }
    },
  },
]

export function getChallenge(id: string): Challenge | undefined {
  return challenges.find((c) => c.id === id)
}
