/**
 * One WebSocket per slot (design: WebSocket Protocol; requirements 3.1, 3.8, 5.12).
 * Sends `hello` with the token as the first message, dispatches `ready` / `page` events,
 * reconnects with exponential backoff and ±20 % jitter, and stops on 4001 / 4004.
 */
import type { Page } from './api-client.js'

export const BACKOFF_BASE_MS = 1000
export const BACKOFF_CAP_MS = 30000
export const BACKOFF_JITTER = 0.2

/** Delay before reconnect attempt `attempt` (0-based): min(cap, base·2^attempt) ± 20 %. */
export function backoffDelay(attempt: number, random: () => number = Math.random): number {
  const raw = Math.min(BACKOFF_CAP_MS, BACKOFF_BASE_MS * 2 ** Math.max(0, attempt))
  const jitter = (random() * 2 - 1) * BACKOFF_JITTER
  return Math.round(raw * (1 + jitter))
}

export type SocketState = 'connecting' | 'open' | 'closed'

export interface ReadyEvent {
  pagerNumber: string
  pages: Page[]
}

type ServerMessage =
  | { type: 'ready'; pagerNumber: string; pages: Page[] }
  | { type: 'page'; id: number; payload: string; callbackNumber: string | null; sentAt: number }
  | { type: 'error'; code: number; message: string }

function isPage(x: unknown): x is Page {
  if (!x || typeof x !== 'object') return false
  const p = x as Record<string, unknown>
  return (
    typeof p.id === 'number' &&
    typeof p.payload === 'string' &&
    /^[0-9*#]{1,20}$/.test(p.payload) &&
    (p.callbackNumber === null || (typeof p.callbackNumber === 'string' && /^\d{11}$/.test(p.callbackNumber))) &&
    typeof p.sentAt === 'number'
  )
}

export class PagerSocket extends EventTarget {
  private ws: WebSocket | null = null
  private attempt = 0
  private timer: ReturnType<typeof setTimeout> | null = null
  private stopped = false
  state: SocketState = 'closed'

  constructor(
    private readonly getToken: () => string | null,
    private readonly url: string = PagerSocket.defaultUrl(),
  ) {
    super()
  }

  static defaultUrl(): string {
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:'
    return `${proto}//${location.host}/ws`
  }

  connect(): void {
    this.stopped = false
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
    const token = this.getToken()
    if (!token) {
      this.emit('slot-expired')
      return
    }
    this.setState('connecting')
    const ws = new WebSocket(this.url)
    this.ws = ws
    ws.addEventListener('open', () => {
      ws.send(JSON.stringify({ type: 'hello', token }))
    })
    ws.addEventListener('message', (ev) => this.onMessage(ev))
    ws.addEventListener('close', (ev) => this.onClose(ev.code))
    ws.addEventListener('error', () => {
      /* close follows */
    })
  }

  close(): void {
    this.stopped = true
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
    this.ws?.close(1000)
    this.ws = null
    this.setState('closed')
  }

  private onMessage(ev: MessageEvent): void {
    if (typeof ev.data !== 'string' || ev.data.length > 64_000) return
    let msg: ServerMessage
    try {
      msg = JSON.parse(ev.data) as ServerMessage
    } catch {
      return
    }
    if (msg.type === 'ready') {
      this.attempt = 0
      this.setState('open')
      const pages = Array.isArray(msg.pages) ? msg.pages.filter(isPage) : []
      this.emit('ready', { pagerNumber: String(msg.pagerNumber).replace(/\D/g, ''), pages } satisfies ReadyEvent)
    } else if (msg.type === 'page') {
      const page = { id: msg.id, payload: msg.payload, callbackNumber: msg.callbackNumber, sentAt: msg.sentAt }
      if (isPage(page)) this.emit('page', page)
    }
  }

  private onClose(code: number): void {
    this.ws = null
    this.setState('closed')
    if (this.stopped) return
    if (code === 4001) {
      this.emit('slot-expired')
      return
    }
    if (code === 4004) {
      this.emit('pager-destroyed')
      return
    }
    const delay = backoffDelay(this.attempt++)
    this.timer = setTimeout(() => this.connect(), delay)
  }

  private setState(s: SocketState): void {
    this.state = s
    this.emit('state', s)
  }

  private emit(type: string, detail?: unknown): void {
    this.dispatchEvent(new CustomEvent(type, { detail }))
  }
}
