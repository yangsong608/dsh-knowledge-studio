export class StudioError extends Error {
  readonly code: string
  readonly details?: unknown
  constructor(code: string, details?: unknown) { super(code); this.details = details; this.name = 'StudioError'; this.code = code }
}
export function fail(code: string, details?: unknown): never { throw new StudioError(code, details) }
