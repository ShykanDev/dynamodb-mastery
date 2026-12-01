export type AttrValue =
  | { S: string }
  | { N: string }
  | { B: Uint8Array }
  | { BOOL: boolean }
  | { NULL: true }
  | { L: AttrValue[] }
  | { M: Record<string, AttrValue> }
  | { SS: string[] }
  | { NS: string[] }
  | { BS: Uint8Array[] }

export type Item = Record<string, AttrValue>

export interface KeySchemaElement {
  AttributeName: string
  KeyType: 'HASH' | 'RANGE'
}

export interface Projection {
  ProjectionType: 'ALL' | 'KEYS_ONLY' | 'INCLUDE'
  NonKeyAttributes?: string[]
}

export interface SecondaryIndexDef {
  IndexName: string
  KeySchema: KeySchemaElement[]
  Projection: Projection
  ProvisionedThroughput?: { ReadCapacityUnits: number; WriteCapacityUnits: number }
}

export interface TableDef {
  TableName: string
  KeySchema: KeySchemaElement[]
  AttributeDefinitions: { AttributeName: string; AttributeType: 'S' | 'N' | 'B' }[]
  BillingMode: 'PROVISIONED' | 'PAY_PER_REQUEST'
  ProvisionedThroughput?: { ReadCapacityUnits: number; WriteCapacityUnits: number }
  GlobalSecondaryIndexes?: SecondaryIndexDef[]
  LocalSecondaryIndexes?: SecondaryIndexDef[]
  StreamSpecification?: { StreamEnabled: boolean; StreamViewType?: string }
  TimeToLiveSpecification?: { Enabled: boolean; AttributeName: string }
  TableStatus?: 'ACTIVE' | 'CREATING'
  CreationDateTime?: number
}

export interface StoredTable {
  def: TableDef
  items: Item[]
  itemCollectionBytes: number
}

export type Consistency = 'STRONG' | 'EVENTUAL'

export interface CapacityReport {
  CapacityUnits: number
  ReadCapacityUnits?: number
  WriteCapacityUnits?: number
  TableName: string
  ConsumedCapacity: number
}
