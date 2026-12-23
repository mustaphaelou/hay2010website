export interface OdooTestProcess {
  readonly url: string
  stop(): Promise<void>
}

export function startOdooTestProcess(options?: {
  apiKey?: string
  database?: string
  timeoutMs?: number
  stopTimeoutMs?: number
}): Promise<OdooTestProcess>
