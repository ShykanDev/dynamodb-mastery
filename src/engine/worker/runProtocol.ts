export interface RunRequest {
  id: string
  code: string
  env: Record<string, string>
  mode: 'mock' | 'aws'
}

export interface RunLog {
  level: 'log' | 'info' | 'warn' | 'error' | 'success'
  message: string
  timestamp: number
}

export interface RunResponse {
  id: string
  ok: boolean
  logs: RunLog[]
  request?: Record<string, unknown>
  response?: unknown
  error?: { name: string; message: string; __type?: string; statusCode?: number }
  consumed?: { capacityUnits: number; readUnits: number; writeUnits: number }
  durationMs: number
  requests: number
}

export interface WorkerInbound {
  type: 'run'
  payload: RunRequest
}
