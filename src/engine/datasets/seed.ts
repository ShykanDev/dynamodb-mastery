import type { Item, TableDef } from '../types'

export interface SeedTable {
  def: TableDef
  generate: () => Item[]
}

function mulberry32(seed: number) {
  return function () {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const iphoneModels = [
  'iPhone-15-Pro',
  'iPhone-15',
  'iPhone-14-Pro',
  'iPhone-14',
  'iPhone-13',
  'iPhone-SE',
  'iPhone-12',
]
const colors = ['Titanium Blue', 'Natural Titanium', 'Black', 'White', 'Product Red']
const storages = [128, 256, 512, 1024]

export function iphoneStoreTable(): SeedTable {
  return {
    def: {
      TableName: 'iPhone-Store',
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
      TableStatus: 'ACTIVE',
    },
    generate() {
      const rand = mulberry32(42)
      const items: Item[] = []
      for (let i = 0; i < 2000; i++) {
        const model = iphoneModels[Math.floor(rand() * iphoneModels.length)]
        const storage = storages[Math.floor(rand() * storages.length)]
        const price = Math.round((699 + rand() * 900 + storage * 0.25) * 100) / 100
        const stock = Math.floor(rand() * 500)
        items.push({
          PK: { S: `MODEL#${model}` },
          SK: { S: `SKU#${String(i).padStart(5, '0')}` },
          category: { S: 'phones' },
          model: { S: model },
          color: { S: colors[Math.floor(rand() * colors.length)] },
          storage: { N: String(storage) },
          price: { N: String(price) },
          stock: { N: String(stock) },
          sku: { S: `SKU-${String(i).padStart(5, '0')}` },
        })
      }
      return items
    },
  }
}

export function usersTable(): SeedTable {
  return {
    def: {
      TableName: 'Users',
      BillingMode: 'PROVISIONED',
      ProvisionedThroughput: { ReadCapacityUnits: 25, WriteCapacityUnits: 25 },
      KeySchema: [{ AttributeName: 'email', KeyType: 'HASH' }],
      AttributeDefinitions: [{ AttributeName: 'email', AttributeType: 'S' }],
      TableStatus: 'ACTIVE',
    },
    generate() {
      const rand = mulberry32(7)
      const first = ['john', 'jane', 'alice', 'bob', 'carlos', 'maria', 'diego', 'lucia', 'sam', 'nina']
      const last = ['smith', 'doe', 'garcia', 'lee', 'martinez', 'lopez', 'kim', 'chen', 'patel', 'silva']
      const items: Item[] = [
        {
          email: { S: 'john@example.com' },
          name: { S: 'John Smith' },
          createdAt: { S: '2023-01-15T10:00:00.000Z' },
          active: { BOOL: true },
        },
      ]
      for (let i = 1; i < 5000; i++) {
        const f = first[Math.floor(rand() * first.length)]
        const l = last[Math.floor(rand() * last.length)]
        items.push({
          email: { S: `${f}.${l}${i}@example.com` },
          name: { S: `${f[0].toUpperCase()}${f.slice(1)} ${l[0].toUpperCase()}${l.slice(1)}` },
          createdAt: { S: new Date(Date.UTC(2023, 0, 1) + i * 3600_000).toISOString() },
          active: { BOOL: rand() > 0.15 },
        })
      }
      return items
    },
  }
}

export function ordersTable(): SeedTable {
  return {
    def: {
      TableName: 'Orders',
      BillingMode: 'PAY_PER_REQUEST',
      KeySchema: [
        { AttributeName: 'PK', KeyType: 'HASH' },
        { AttributeName: 'SK', KeyType: 'RANGE' },
      ],
      AttributeDefinitions: [
        { AttributeName: 'PK', AttributeType: 'S' },
        { AttributeName: 'SK', AttributeType: 'S' },
      ],
      TableStatus: 'ACTIVE',
    },
    generate() {
      const rand = mulberry32(99)
      const statuses = ['pending', 'shipped', 'delivered', 'cancelled']
      const items: Item[] = []
      for (let i = 0; i < 10000; i++) {
        const status = statuses[Math.floor(rand() * statuses.length)]
        const ts = new Date(Date.UTC(2024, 0, 1) + i * 60_000).toISOString()
        items.push({
          PK: { S: `ORDER#${String(i).padStart(6, '0')}` },
          SK: { S: `STATUS#${status}#${ts}` },
          orderId: { S: `ORD-${String(i).padStart(6, '0')}` },
          status: { S: status },
          total: { N: String(Math.round(rand() * 50000) / 100) },
          createdAt: { S: ts },
        })
      }
      const historyPk = 'ORDER#000001'
      items.unshift(
        {
          PK: { S: historyPk },
          SK: { S: 'STATUS#pending#2024-03-01T09:00:00.000Z' },
          orderId: { S: 'ORD-000001' },
          status: { S: 'pending' },
          total: { N: '249.99' },
          createdAt: { S: '2024-03-01T09:00:00.000Z' },
        },
        {
          PK: { S: historyPk },
          SK: { S: 'STATUS#pending#2024-03-02T14:30:00.000Z' },
          orderId: { S: 'ORD-000001' },
          status: { S: 'pending' },
          total: { N: '249.99' },
          createdAt: { S: '2024-03-02T14:30:00.000Z' },
        },
        {
          PK: { S: historyPk },
          SK: { S: 'STATUS#pending#2024-03-05T18:15:00.000Z' },
          orderId: { S: 'ORD-000001' },
          status: { S: 'pending' },
          total: { N: '249.99' },
          createdAt: { S: '2024-03-05T18:15:00.000Z' },
        },
      )
      return items
    },
  }
}

export function productsTable(): SeedTable {
  return {
    def: {
      TableName: 'Products',
      BillingMode: 'PAY_PER_REQUEST',
      KeySchema: [{ AttributeName: 'productId', KeyType: 'HASH' }],
      AttributeDefinitions: [
        { AttributeName: 'productId', AttributeType: 'S' },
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
      TableStatus: 'ACTIVE',
    },
    generate() {
      const rand = mulberry32(1234)
      const categories = ['phones', 'laptops', 'tablets', 'accessories', 'audio']
      const items: Item[] = []
      for (let i = 0; i < 1000; i++) {
        items.push({
          productId: { S: `PROD-${String(i).padStart(5, '0')}` },
          name: { S: `Product ${i}` },
          category: { S: categories[Math.floor(rand() * categories.length)] },
          price: { N: String(Math.round(rand() * 200000) / 100) },
          rating: { N: String(Math.round(rand() * 50) / 10) },
        })
      }
      return items
    },
  }
}

export function postsTable(): SeedTable {
  return {
    def: {
      TableName: 'Posts',
      BillingMode: 'PAY_PER_REQUEST',
      KeySchema: [
        { AttributeName: 'PK', KeyType: 'HASH' },
        { AttributeName: 'SK', KeyType: 'RANGE' },
      ],
      AttributeDefinitions: [
        { AttributeName: 'PK', AttributeType: 'S' },
        { AttributeName: 'SK', AttributeType: 'S' },
      ],
      TableStatus: 'ACTIVE',
    },
    generate() {
      const rand = mulberry32(555)
      const authors = ['alice', 'bob', 'carlos', 'diana']
      const statuses = ['published', 'draft', 'archived']
      const items: Item[] = []
      let n = 0
      for (const author of authors) {
        for (const status of statuses) {
          const count = author === 'alice' && status === 'published' ? 30 : 6
          for (let i = 0; i < count; i++) {
            const ts = new Date(Date.UTC(2024, 0, 1) + n * 3_600_000).toISOString()
            items.push({
              PK: { S: `AUTHOR#${author}#STATUS#${status}` },
              SK: { S: `POST#${ts}` },
              author: { S: author },
              status: { S: status },
              title: { S: `Post ${n} de ${author}` },
              date: { S: ts },
              likes: { N: String(Math.floor(rand() * 500)) },
            })
            n++
          }
        }
      }
      return items
    },
  }
}

export function farmaciaTable(): SeedTable {
  return {
    def: {
      TableName: 'Farmacia',
      BillingMode: 'PAY_PER_REQUEST',
      KeySchema: [
        { AttributeName: 'PK', KeyType: 'HASH' },
        { AttributeName: 'SK', KeyType: 'RANGE' },
      ],
      AttributeDefinitions: [
        { AttributeName: 'PK', AttributeType: 'S' },
        { AttributeName: 'SK', AttributeType: 'S' },
        { AttributeName: 'categoria', AttributeType: 'S' },
        { AttributeName: 'precio', AttributeType: 'N' },
      ],
      GlobalSecondaryIndexes: [
        {
          IndexName: 'GSI-Categoria',
          KeySchema: [
            { AttributeName: 'categoria', KeyType: 'HASH' },
            { AttributeName: 'precio', KeyType: 'RANGE' },
          ],
          Projection: { ProjectionType: 'ALL' },
        },
      ],
      TableStatus: 'ACTIVE',
    },
    generate() {
      const rand = mulberry32(2024)
      const medicamentos: { nombre: string; categoria: string; precio: number }[] = [
        { nombre: 'Paracetamol 500mg', categoria: 'analgesico', precio: 25.5 },
        { nombre: 'Ibuprofeno 400mg', categoria: 'analgesico', precio: 32.0 },
        { nombre: 'Amoxicilina 500mg', categoria: 'antibiotico', precio: 78.9 },
        { nombre: 'Omeprazol 20mg', categoria: 'gastrointestinal', precio: 45.0 },
        { nombre: 'Loratadina 10mg', categoria: 'antialergico', precio: 28.75 },
        { nombre: 'Metformina 850mg', categoria: 'diabetes', precio: 56.3 },
        { nombre: 'Losartan 50mg', categoria: 'cardiovascular', precio: 62.4 },
        { nombre: 'Salbutamol Inhalador', categoria: 'respiratorio', precio: 120.0 },
        { nombre: 'Vitamina C 1000mg', categoria: 'vitaminas', precio: 39.9 },
        { nombre: 'Diclofenaco Gel', categoria: 'analgesico', precio: 41.2 },
      ]
      const items: Item[] = []
      for (const med of medicamentos) {
        const numLotes = 2 + Math.floor(rand() * 4)
        for (let l = 0; l < numLotes; l++) {
          const fecha = new Date(Date.UTC(2024, 0, 1) + (l * 90 + Math.floor(rand() * 30)) * 86_400_000)
            .toISOString()
            .slice(0, 10)
          const lote = `L${String(l + 1).padStart(3, '0')}`
          items.push({
            PK: { S: `MED#${med.nombre}` },
            SK: { S: `LOTE#${lote}#${fecha}` },
            categoria: { S: med.categoria },
            precio: { N: String(med.precio) },
            nombre: { S: med.nombre },
            lote: { S: lote },
            cantidad: { N: String(50 + Math.floor(rand() * 450)) },
            caducidad: { S: fecha },
            receta: { BOOL: med.categoria === 'antibiotico' || med.categoria === 'cardiovascular' },
          })
        }
      }
      return items
    },
  }
}

export function allSeedTables(): SeedTable[] {
  return [iphoneStoreTable(), usersTable(), ordersTable(), productsTable(), postsTable(), farmaciaTable()]
}
