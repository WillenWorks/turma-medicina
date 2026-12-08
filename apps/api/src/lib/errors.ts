export type ErrorCode =
  | 'UNAUTHENTICATED'
  | 'FORBIDDEN'
  | 'DOMAIN_NOT_ALLOWED'
  | 'EMAIL_NOT_VERIFIED'
  | 'INVALID_GOOGLE_TOKEN'
  | 'STUDENT_NOT_FOUND'
  | 'STUDENT_INACTIVE'
  | 'ALREADY_LINKED'
  | 'NOT_FOUND'
  | 'VALIDATION'
  | 'CONFLICT'
  | 'INVALID_CODE'
  | 'INVALID_CREDENTIALS'
  | 'RATE_LIMITED'
  | 'EMAIL_UNAVAILABLE'

const STATUS: Record<ErrorCode, number> = {
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  DOMAIN_NOT_ALLOWED: 403,
  EMAIL_NOT_VERIFIED: 403,
  INVALID_GOOGLE_TOKEN: 401,
  STUDENT_NOT_FOUND: 404,
  STUDENT_INACTIVE: 403,
  ALREADY_LINKED: 409,
  NOT_FOUND: 404,
  VALIDATION: 400,
  CONFLICT: 409,
  INVALID_CODE: 401,
  INVALID_CREDENTIALS: 401,
  RATE_LIMITED: 429,
  EMAIL_UNAVAILABLE: 503,
}

/** Erro de negócio com mensagem pronta para mostrar ao usuário. */
export class AppError extends Error {
  readonly status: number

  constructor(
    readonly code: ErrorCode,
    message: string,
    readonly details?: { field: string; message: string }[],
    cause?: unknown,
  ) {
    super(message, { cause })
    this.status = STATUS[code]
  }
}
