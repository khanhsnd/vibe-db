export type ErrorCode =
  | 'INVALID_PROFILE'
  | 'INVALID_NAME'
  | 'PROFILE_NOT_FOUND'
  | 'SESSION_NOT_FOUND'
  | 'BAD_CREDENTIALS'
  | 'UNKNOWN_DATABASE'
  | 'UNKNOWN_SCHEMA'
  | 'UNKNOWN_TABLE'
  | 'UNKNOWN_DEFINITION'
  | 'TABLE_NOT_EDITABLE'
  /** A write whose key named no stored row: refresh and look again, never retry. */
  | 'ROW_GONE'
  /** A long value asked for after its rows were let go of: refresh the rows — see `bridge/values`. */
  | 'VALUE_GONE'
  | 'EMPTY_STATEMENT'
  /** A snippet saved with no body. Its own code because nothing was being run — see `snippets.ts`. */
  | 'EMPTY_SNIPPET'
  | 'SQL_ERROR'
  | 'FILE_UNREADABLE'
  | 'UNSUPPORTED'
  | 'QUERY_CANCELLED'
  | 'HOST_UNREACHABLE'
  /** A write a replica set's secondary would not take. The connection itself is fine. */
  | 'NOT_PRIMARY'
  | 'TIMEOUT'
  /**
   * A connection that was open and was cut — the server closed it, the network dropped it. Not
   * `HOST_UNREACHABLE`, because the host was reached: what the reader needs to know is that the
   * statement may or may not have run, and that an open transaction is gone — see `errors.md`.
   */
  | 'CONNECTION_LOST'
  /**
   * This app's own clock ran out, which is **not** `TIMEOUT`: the server may still be running the
   * statement. Nothing here knows whether it finished, so it is never something to retry blindly —
   * see `features/query-tab.md`.
   */
  | 'RUN_DEADLINE'
  | 'TLS_UNSUPPORTED'
  | 'TLS_NOT_VERIFIED'
  | 'PASSWORD_NOT_FOUND'
  // The two ways the hop in front of everything else fails. The reader fixes each in a different
  // box of the Proxy tab — see `features/connections.md`.
  | 'PROXY_FAILED'
  | 'PROXY_CREDENTIALS'
  /**
   * Something this app refused to send because the connection was opened read-only. Its own code
   * because nothing reached the server: there is nothing to retry, and the `detail` is the statement
   * or the change that was held back — see `features/connections.md`.
   */
  | 'READ_ONLY'
  // A manual transaction asked for something it is not in a state to give — see
  // `features/transaction.md`. `TRANSACTION_ELSEWHERE` is a statement aimed at another database
  // than the one a PostgreSQL transaction is in, and was not sent.
  | 'TRANSACTION_ACTIVE'
  | 'NO_TRANSACTION'
  | 'TRANSACTION_ELSEWHERE'
  // The two ways one of an engine's *own* programs fails: it is not on this machine, or it ran and
  // refused. Neither is a server saying anything — see `features/tools.md`.
  | 'TOOL_NOT_FOUND'
  | 'TOOL_FAILED'
  // The four ways an **object store** refuses. They are their own codes because the reader answers
  // each of them somewhere else — a bucket name, a listing to refresh, a *policy* that has nothing
  // to do with the key being right, and the service's own words. `FORBIDDEN` is deliberately not
  // `BAD_CREDENTIALS`: the key is accepted, and sending a reader to the password box would be
  // sending them to the wrong one. See `features/object-storage.md`.
  | 'UNKNOWN_BUCKET'
  | 'UNKNOWN_OBJECT'
  | 'FORBIDDEN'
  | 'SERVICE_REFUSED'
  | 'UPDATE_FAILED'
  | 'INTERNAL'

export class AppError extends Error {
  readonly code: ErrorCode
  readonly field: string | undefined
  readonly detail: string | undefined

  constructor(code: ErrorCode, message: string, field?: string, detail?: string) {
    super(message)
    this.name = 'AppError'
    this.code = code
    this.field = field
    this.detail = detail
  }
}

function isErrorCode(value: unknown): value is ErrorCode {
  return typeof value === 'string'
}

export function toAppError(thrown: unknown): AppError {
  // `call` already converted it. Parsing an AppError's message again would lose the
  // code and report every failure as INTERNAL.
  if (thrown instanceof AppError) return thrown

  const raw =
    thrown instanceof Error ? thrown.message : typeof thrown === 'string' ? thrown : String(thrown)

  try {
    const parsed: unknown = JSON.parse(raw)
    if (parsed && typeof parsed === 'object' && 'code' in parsed && 'message' in parsed) {
      const { code, message, field, detail } = parsed as Record<string, unknown>
      if (isErrorCode(code) && typeof message === 'string') {
        return new AppError(
          code,
          message,
          typeof field === 'string' ? field : undefined,
          typeof detail === 'string' ? detail : undefined,
        )
      }
    }
  } catch {
    // Not our envelope; fall through to the generic case below.
  }

  return new AppError('INTERNAL', 'Something went wrong.', undefined, raw)
}

/**
 * The failures that say a server may have gone away rather than that a statement was wrong. Any
 * bound call answering one of them asks for the liveness check at once, instead of leaving the
 * window saying `Connected` until the next tick of its clock.
 */
const TROUBLE: ReadonlySet<ErrorCode> = new Set<ErrorCode>([
  'CONNECTION_LOST',
  'HOST_UNREACHABLE',
  'TIMEOUT',
  'SESSION_NOT_FOUND',
])

const troubleListeners = new Set<() => void>()

/** Hears every bound call that failed with a `TROUBLE` code. Answers the unsubscribe. */
export function onConnectionTrouble(listener: () => void): () => void {
  troubleListeners.add(listener)
  return () => troubleListeners.delete(listener)
}

export async function call<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation()
  } catch (thrown) {
    const error = toAppError(thrown)
    if (TROUBLE.has(error.code)) troubleListeners.forEach((listener) => listener())
    throw error
  }
}
