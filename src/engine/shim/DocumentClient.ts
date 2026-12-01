import type { TableStore } from '../storage/TableStore'
import { deleteItem, getItem, putItem, query, scan, transactWriteItems, updateItem } from './commands'
import { DynamoError } from '../errors/DynamoErrors'

export class DynamoCommand<TInput = Record<string, unknown>> {
  readonly input: TInput
  readonly operation: string
  constructor(operation: string, input: TInput) {
    this.operation = operation
    this.input = input
  }
  static operationName = 'Command'
}

export class ScanCommand extends DynamoCommand {
  static override operationName = 'Scan'
  constructor(input: Record<string, unknown>) {
    super('Scan', input)
  }
}
export class QueryCommand extends DynamoCommand {
  static override operationName = 'Query'
  constructor(input: Record<string, unknown>) {
    super('Query', input)
  }
}
export class GetCommand extends DynamoCommand {
  static override operationName = 'GetItem'
  constructor(input: Record<string, unknown>) {
    super('GetItem', input)
  }
}
export class PutCommand extends DynamoCommand {
  static override operationName = 'PutItem'
  constructor(input: Record<string, unknown>) {
    super('PutItem', input)
  }
}
export class UpdateCommand extends DynamoCommand {
  static override operationName = 'UpdateItem'
  constructor(input: Record<string, unknown>) {
    super('UpdateItem', input)
  }
}
export class DeleteCommand extends DynamoCommand {
  static override operationName = 'DeleteItem'
  constructor(input: Record<string, unknown>) {
    super('DeleteItem', input)
  }
}
export class TransactWriteCommand extends DynamoCommand {
  static override operationName = 'TransactWriteItems'
  constructor(input: Record<string, unknown>) {
    super('TransactWriteItems', input)
  }
}

export interface SendMeta {
  request: Record<string, unknown>
  durationMs: number
  consumed: { capacityUnits: number; readUnits: number; writeUnits: number }
}

type Dispatch = (store: TableStore, input: Record<string, unknown>) => {
  response: Record<string, unknown>
  request: Record<string, unknown>
  consumed: { capacityUnits: number; readUnits: number; writeUnits: number }
}

const DISPATCH: Record<string, Dispatch> = {
  Scan: scan,
  Query: query,
  GetItem: getItem,
  PutItem: putItem,
  UpdateItem: updateItem,
  DeleteItem: deleteItem,
  TransactWriteItems: transactWriteItems,
}

export class MockDocumentClient {
  private store: TableStore
  private log: (meta: SendMeta) => void

  constructor(store: TableStore, onSend: (meta: SendMeta) => void = () => {}) {
    this.store = store
    this.log = onSend
  }

  static from(store: TableStore, onSend?: (meta: SendMeta) => void): MockDocumentClient {
    return new MockDocumentClient(store, onSend)
  }

  async send(command: DynamoCommand): Promise<Record<string, unknown>> {
    const dispatch = DISPATCH[command.operation]
    if (!dispatch) {
      throw new DynamoError('UnknownOperationException', `Unsupported operation: ${command.operation}`, 400)
    }
    const started = performance.now()
    await new Promise((resolve) => setTimeout(resolve, 0))
    try {
      const result = dispatch(this.store, command.input as Record<string, unknown>)
      const durationMs = performance.now() - started
      this.log({ request: result.request, durationMs, consumed: result.consumed })
      return result.response
    } catch (err) {
      const durationMs = performance.now() - started
      this.log({ request: { [command.operation]: command.input }, durationMs, consumed: { capacityUnits: 0, readUnits: 0, writeUnits: 0 } })
      throw err
    }
  }
}

export type DynamoDBDocumentClient = MockDocumentClient
