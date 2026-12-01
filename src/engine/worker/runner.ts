import type { RunRequest, RunResponse } from './runProtocol'
import DynamoWorker from './dynamo.worker?worker'

let worker: Worker | null = null
let counter = 0

function ensureWorker(): Worker {
  if (!worker) {
    worker = new DynamoWorker()
  }
  return worker
}

export function runCode(req: Omit<RunRequest, 'id'>, timeoutMs = 8000): Promise<RunResponse> {
  const w = ensureWorker()
  const id = `run-${++counter}`
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      w.removeEventListener('message', onMessage)
      resetWorker()
      resolve({
        id,
        ok: false,
        logs: [
          {
            level: 'error',
            message: `Execution timed out after ${timeoutMs}ms. Possible infinite loop — the worker was restarted.`,
            timestamp: timeoutMs,
          },
        ],
        error: { name: 'TimeoutError', message: 'Script execution timed out' },
        durationMs: timeoutMs,
        requests: 0,
      })
    }, timeoutMs)

    const onMessage = (event: MessageEvent<RunResponse>) => {
      if (event.data.id !== id) return
      clearTimeout(timer)
      w.removeEventListener('message', onMessage)
      resolve(event.data)
    }

    w.addEventListener('message', onMessage)
    w.postMessage({ type: 'run', payload: { ...req, id } })
  })
}

export function resetWorker() {
  if (worker) {
    worker.terminate()
    worker = null
  }
}

export type { RunRequest, RunResponse, RunLog } from './runProtocol'
