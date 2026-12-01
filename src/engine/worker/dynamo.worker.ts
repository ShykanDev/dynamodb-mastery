import { loadStore } from '../storage/indexedDb'
import {
  MockDocumentClient,
  ScanCommand,
  QueryCommand,
  GetCommand,
  PutCommand,
  UpdateCommand,
  DeleteCommand,
  TransactWriteCommand,
  type SendMeta,
} from '../shim/DocumentClient'
import { DynamoError } from '../errors/DynamoErrors'
import type { RunLog, RunRequest, RunResponse, WorkerInbound } from './runProtocol'

let storePromise: ReturnType<typeof loadStore> | null = null

function getStore() {
  if (!storePromise) storePromise = loadStore()
  return storePromise
}

function serializeLog(value: unknown): string {
  if (typeof value === 'string') return value
  try {
    return JSON.stringify(value, (_k, v) => (v instanceof Set ? [...v] : v), 2)
  } catch {
    return String(value)
  }
}

function stripTS(code: string): string {
  return code.replace(/^\s*import\s+[^;\n]+;?\s*$/gm, '')
}

async function run(payload: RunRequest): Promise<RunResponse> {
  const started = performance.now()
  const logs: RunLog[] = []
  const meta: SendMeta[] = []
  let requests = 0

  const pushLog = (level: RunLog['level'], message: string) => {
    logs.push({ level, message, timestamp: performance.now() - started })
  }

  const store = await getStore()
  const client = MockDocumentClient.from(store, (m) => {
    meta.push(m)
    requests++
    pushLog('success', `Sent request to dynamodb.${payload.env.AWS_REGION ?? 'us-east-1'}.amazonaws.com (${m.durationMs.toFixed(1)}ms)`)
  })

  const sandboxConsole = {
    log: (...args: unknown[]) => pushLog('log', args.map(serializeLog).join(' ')),
    info: (...args: unknown[]) => pushLog('info', args.map(serializeLog).join(' ')),
    warn: (...args: unknown[]) => pushLog('warn', args.map(serializeLog).join(' ')),
    error: (...args: unknown[]) => pushLog('error', args.map(serializeLog).join(' ')),
  }

  const scope = {
    DynamoDBDocumentClient: { from: () => client },
    ScanCommand,
    QueryCommand,
    GetCommand,
    PutCommand,
    UpdateCommand,
    DeleteCommand,
    TransactWriteCommand,
    client,
    console: sandboxConsole,
    TABLE_NAME: payload.env.TABLE_NAME,
    AWS_REGION: payload.env.AWS_REGION,
    GSI_NAME: payload.env.GSI_NAME,
  }

  const code = stripTS(payload.code)
  const body = `
    return (async () => {
      ${code}
    })()
  `

  try {
    const fn = new Function(
      'DynamoDBDocumentClient',
      'ScanCommand',
      'QueryCommand',
      'GetCommand',
      'PutCommand',
      'UpdateCommand',
      'DeleteCommand',
      'TransactWriteCommand',
      'client',
      'console',
      'TABLE_NAME',
      'AWS_REGION',
      'GSI_NAME',
      body,
    )
    const result = await fn(
      scope.DynamoDBDocumentClient,
      scope.ScanCommand,
      scope.QueryCommand,
      scope.GetCommand,
      scope.PutCommand,
      scope.UpdateCommand,
      scope.DeleteCommand,
      scope.TransactWriteCommand,
      scope.client,
      scope.console,
      scope.TABLE_NAME,
      scope.AWS_REGION,
      scope.GSI_NAME,
    )

    const lastMeta = meta[meta.length - 1]
    const consumed = meta.reduce(
      (acc, m) => ({
        capacityUnits: acc.capacityUnits + m.consumed.capacityUnits,
        readUnits: acc.readUnits + m.consumed.readUnits,
        writeUnits: acc.writeUnits + m.consumed.writeUnits,
      }),
      { capacityUnits: 0, readUnits: 0, writeUnits: 0 },
    )

    if (result !== undefined) pushLog('info', `Result: ${serializeLog(result)}`)

    return {
      id: payload.id,
      ok: true,
      logs,
      request: lastMeta?.request,
      response: result ?? lastMeta,
      consumed,
      durationMs: performance.now() - started,
      requests,
    }
  } catch (err) {
    const isDynamo = err instanceof DynamoError
    pushLog('error', `${isDynamo ? err.name : (err as Error).name}: ${(err as Error).message}`)
    return {
      id: payload.id,
      ok: false,
      logs,
      request: meta[meta.length - 1]?.request,
      error: {
        name: isDynamo ? err.name : (err as Error).name,
        message: (err as Error).message,
        __type: isDynamo ? err.__type : undefined,
        statusCode: isDynamo ? err.statusCode : undefined,
      },
      consumed: meta.reduce(
        (acc, m) => ({
          capacityUnits: acc.capacityUnits + m.consumed.capacityUnits,
          readUnits: acc.readUnits + m.consumed.readUnits,
          writeUnits: acc.writeUnits + m.consumed.writeUnits,
        }),
        { capacityUnits: 0, readUnits: 0, writeUnits: 0 },
      ),
      durationMs: performance.now() - started,
      requests,
    }
  }
}

self.onmessage = async (event: MessageEvent<WorkerInbound>) => {
  if (event.data.type === 'run') {
    const result = await run(event.data.payload)
    self.postMessage(result)
  }
}
