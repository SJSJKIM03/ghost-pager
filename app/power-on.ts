/**
 * Power-on ritual and session lifecycle (design: app/power-on.ts; requirements 5.4, 5.5, 5.12).
 * POWER unlocks audio (a user gesture is required), reuses the slot's token or registers a new
 * pager, then opens the WebSocket. A rejected token (4001) clears the slot and registers anew.
 */
import { ApiError, type Api } from './api-client.js'
import { unlockAudio } from './audio.js'
import type { SlotStore } from './slot-store.js'
import { PagerSocket } from './socket.js'

export interface SessionEvents {
  onConnecting(): void
  onRegistered(pagerNumber: string): void
  onError(message: string): void
}

export class PagerSession {
  readonly socket: PagerSocket
  private reRegistered = false

  constructor(
    private readonly store: SlotStore,
    private readonly api: Api,
    private readonly events: SessionEvents,
    /** Optional vanity digits typed before POWER (requirements 1.5–1.7). */
    private readonly getVanity: () => string = () => '',
  ) {
    this.socket = new PagerSocket(() => this.store.getToken())
    this.socket.addEventListener('slot-expired', () => void this.recoverExpired())
  }

  /** Must be called from the POWER click handler (user gesture). */
  async powerOn(): Promise<void> {
    unlockAudio()
    this.events.onConnecting()
    try {
      if (!this.store.getToken()) await this.register()
      this.socket.connect()
    } catch (err) {
      this.events.onError(describe(err))
    }
  }

  powerOff(): void {
    this.socket.close()
  }

  private async register(): Promise<void> {
    // A re-registration after expiry (4001) always takes a random number.
    const vanity = this.reRegistered ? '' : this.getVanity().replace(/\D/g, '')
    const { pagerNumber, token } = await this.api.register(vanity || undefined)
    this.store.setToken(token)
    this.store.setPagerNumber(pagerNumber)
    this.events.onRegistered(pagerNumber)
  }

  /** 4001: the server no longer knows this token (pager expired or destroyed elsewhere). */
  private async recoverExpired(): Promise<void> {
    if (this.reRegistered) {
      this.events.onError('This pager could not reconnect. Reload to try again.')
      return
    }
    this.reRegistered = true
    const keepBook = this.store.getAddressBook()
    const muted = this.store.getMuted()
    this.store.clearSlot()
    this.store.setAddressBook(keepBook)
    this.store.setMuted(muted)
    try {
      await this.register()
      this.socket.connect()
    } catch (err) {
      this.events.onError(describe(err))
    }
  }
}

export function describe(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.status === 0) return 'No network. Check your connection.'
    if (err.status === 409) return 'That number is taken. Try another one, or leave it empty for a random number.'
    if (err.status === 400) return 'A pager number has 8 digits after 012.'
    if (err.status === 429) {
      const s = err.retryAfterMs ? Math.ceil(err.retryAfterMs / 1000) : null
      return s ? `Too many new pagers from this network. Try again in ${s}s.` : 'Too many requests. Try again soon.'
    }
    if (err.status >= 500) return 'Something went wrong on the server.'
    return err.message
  }
  return 'Something went wrong.'
}
