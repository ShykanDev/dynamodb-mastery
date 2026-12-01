export class DynamoError extends Error {
  __type: string
  statusCode: number
  code: string

  constructor(code: string, message: string, statusCode = 400) {
    super(message)
    this.name = code
    this.code = code
    this.__type = `com.amazonaws.dynamodb.v20120810#${code}`
    this.statusCode = statusCode
  }
}

export class ValidationException extends DynamoError {
  constructor(message: string) {
    super('ValidationException', message, 400)
  }
}

export class ConditionalCheckFailedException extends DynamoError {
  item?: Record<string, unknown>
  constructor(message = 'The conditional request failed') {
    super('ConditionalCheckFailedException', message, 400)
  }
}

export class ResourceNotFoundException extends DynamoError {
  constructor(message: string) {
    super('ResourceNotFoundException', message, 400)
  }
}

export class ProvisionedThroughputExceededException extends DynamoError {
  constructor(message: string) {
    super('ProvisionedThroughputExceededException', message, 400)
  }
}

export class ItemCollectionSizeLimitExceededException extends DynamoError {
  constructor(message: string) {
    super('ItemCollectionSizeLimitExceededException', message, 400)
  }
}

export interface CancellationReason {
  Item?: Record<string, unknown>
  Code: 'None' | 'ConditionalCheckFailed' | 'ItemCollectionSizeLimitExceeded' | 'ProvisionedThroughputExceeded' | 'ValidationError'
  Message?: string
}

export class TransactionCanceledException extends DynamoError {
  CancellationReasons: CancellationReason[]
  constructor(message: string, reasons: CancellationReason[]) {
    super('TransactionCanceledException', message, 400)
    this.CancellationReasons = reasons
  }
}

export class InternalServerError extends DynamoError {
  constructor(message = 'Internal server error') {
    super('InternalServerError', message, 500)
  }
}

export function isDynamoError(e: unknown): e is DynamoError {
  return e instanceof DynamoError
}
