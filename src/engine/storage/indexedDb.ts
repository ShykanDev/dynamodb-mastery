import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import type { Item, TableDef } from '../types'
import { TableStore } from './TableStore'
import { allSeedTables } from '../datasets/seed'

interface DynamoDB extends DBSchema {
  tables: {
    key: string
    value: { def: TableDef; items: Item[] }
  }
  meta: {
    key: string
    value: unknown
  }
}

const DB_NAME = 'dynamodb-mastery'
const DB_VERSION = 1
const SEED_FLAG = 'seeded-v5'

let dbPromise: Promise<IDBPDatabase<DynamoDB>> | null = null

function getDB() {
  if (!dbPromise) {
    dbPromise = openDB<DynamoDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('tables')) db.createObjectStore('tables')
        if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta')
      },
    })
  }
  return dbPromise
}

export async function seedIfNeeded(): Promise<void> {
  const db = await getDB()
  const seeded = await db.get('meta', SEED_FLAG)
  if (seeded) return
  for (const seed of allSeedTables()) {
    await db.put('tables', { def: seed.def, items: seed.generate() }, seed.def.TableName)
  }
  await db.put('meta', true, SEED_FLAG)
}

export async function loadStore(): Promise<TableStore> {
  await seedIfNeeded()
  const db = await getDB()
  const store = new TableStore()
  const names = await db.getAllKeys('tables')
  for (const name of names) {
    const record = await db.get('tables', name)
    if (!record) continue
    const table = store.createTable(record.def)
    table.items = record.items
    table.itemCollectionBytes = record.items.reduce((acc, it) => acc + JSON.stringify(it).length, 0)
  }
  store.onMutate = (tableName) => {
    const table = store.tables.get(tableName)
    if (!table) return
    void persistTable(tableName, table.def, table.items)
  }
  return store
}

export async function persistTable(tableName: string, def: TableDef, items: Item[]): Promise<void> {
  const db = await getDB()
  await db.put('tables', { def, items }, tableName)
}

export async function resetAll(): Promise<void> {
  const db = await getDB()
  await db.clear('tables')
  await db.clear('meta')
  dbPromise = null
}
