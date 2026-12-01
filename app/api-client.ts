/**
 * Thin fetch wrapper for the REST API (design: REST API; requirements 1.11, 2.10).
 * The token travels only in the Authorization header, never in a URL.
 */
import type { SlotStore } from './slot-store.js'

export interface Page {
  id: number
  payload: string
  callbackNumber: string | null
  sentAt: number
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly retryAfterMs: number | null = null,
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

export interface Api {
  register(vanity?: string): Promise<{ pagerNumber: string; token: string }>
  destroy(): Promise<void>
  sendPage(to: string, payload: string, attachCallback: boolean): Promise<{ id?: number; ghost: boolean }>
  getInbox(): Promise<{ pages: Page[] }>
}

export function createApi(store: SlotStore, fetchFn: typeof fetch = fetch.bind(globalThis)): Api {
  async function call<T>(method: string, path: string, body?: unknown, auth = true): Promise<{ status: number; data: T }> {
    const headers: Record<string, string> = { Accept: 'application/json' }
    if (body !== undefined) headers['Content-Type'] = 'application/json'
    if (auth) {
      const token = store.getToken()
      if (!token) throw new ApiError(401, 'no token')
      headers.Authorization = `Bearer ${token}`
    }
    let res: Response
    try {
      res = await fetchFn(path, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        cache: 'no-store',
        credentials: 'omit',
      })
    } catch {
      throw new ApiError(0, 'network')
    }
    let data: unknown = null
    const text = await res.text()
    if (text) {
      try {
        data = JSON.parse(text)
      } catch {
        data = null
      }
    }
    if (!res.ok) {
      const d = (data ?? {}) as { error?: unknown; retryAfterMs?: unknown }
      let retryAfterMs: number | null = typeof d.retryAfterMs === 'number' ? d.retryAfterMs : null
      const header = res.headers.get('Retry-After')
      if (retryAfterMs === null && header && /^\d+$/.test(header)) retryAfterMs = Number(header) * 1000
      throw new ApiError(res.status, typeof d.error === 'string' ? d.error : `HTTP ${res.status}`, retryAfterMs)
    }
    return { status: res.status, data: data as T }
  }

  return {
    async register(vanity) {
      const { data } = await call<{ pagerNumber: string; token: string }>('POST', '/api/pagers', vanity ? { vanity } : {}, false)
      return data
    },
    async destroy() {
      await call('DELETE', '/api/pagers/me')
    },
    async sendPage(to, payload, attachCallback) {
      const { status, data } = await call<{ id?: number } | null>('POST', '/api/pages', { to, payload, attachCallback })
      return { id: data?.id, ghost: status === 202 }
    },
    async getInbox() {
      const { data } = await call<{ pages: Page[] }>('GET', '/api/inbox')
      return data
    },
  }
}
