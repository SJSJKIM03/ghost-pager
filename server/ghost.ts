/**
 * The ghost line 012-1997-1031 (design: Ghost Scheduler; requirements 5.6–5.8).
 * - welcome: once per pager, 2–3 s after its first connection, page "8282*1004".
 * - reply: when someone pages the ghost line, answer after 3–6 s with a random sourced code,
 *   never the same as the previous reply to that pager; rate-limited per pager (token bucket).
 * Ghost pages are ordinary stored pages whose callback is the ghost line, so users can page back.
 */
import { randomInt } from 'node:crypto'
import type { CodebookEntry } from '../shared/codebook/types.js'
import type { Range } from './config.js'
import type { PagerStore } from './db.js'
import type { Hub } from './hub.js'
import type { Limiter } from './rate-limits.js'

export const GHOST_LINE = '01219971031'
/** "8282 1004" — hurry, angel. */
export const WELCOME_PAYLOAD = '8282*1004'

export type Random = () => number

/** randomInt's range (max - min) must stay below 2^48. */
const RANDOM_RANGE = 2 ** 48 - 1

/** Uniform float in [0, 1) from the OS CSPRNG. */
export const cryptoRandom: Random = () => randomInt(RANDOM_RANGE) / RANDOM_RANGE

export function delayIn(range: Range, random: Random): number {
  return range.min + Math.floor(random() * (range.max - range.min + 1))
}

/** Pure: a uniformly chosen sourced code, not equal to `previous` when there is a choice. */
export function pickGhostReply(entries: readonly CodebookEntry[], previous: string | undefined, random: Random): string {
  const sourced = entries.filter((e) => e.status === 'sourced' && /^[0-9*#]{1,20}$/.test(e.code))
  if (sourced.length === 0) return WELCOME_PAYLOAD
  const pool = sourced.length > 1 && previous !== undefined ? sourced.filter((e) => e.code !== previous) : sourced
  const index = Math.min(pool.length - 1, Math.floor(random() * pool.length))
  return pool[index]!.code
}

export interface GhostDeps {
  store: PagerStore
  hub: Hub
  limiter: Limiter
  entries: readonly CodebookEntry[]
  now: () => number
  setTimer: (fn: () => void, ms: number) => unknown
  random: Random
  welcomeDelay: Range
  replyDelay: Range
}

export class Ghost {
  private readonly lastReply = new Map<number, string>()
  private stopped = false

  constructor(private readonly d: GhostDeps) {}

  /** After shutdown, pending timers must not touch the (closed) database. */
  stop(): void {
    this.stopped = true
  }

  /** Schedules the welcome page if this pager never had one. Returns true when scheduled. */
  welcome(pagerId: number): boolean {
    if (!this.d.store.claimWelcome(pagerId)) return false
    this.d.setTimer(() => this.deliver(pagerId, WELCOME_PAYLOAD), delayIn(this.d.welcomeDelay, this.d.random))
    return true
  }

  /** Called when `senderPagerId` pages the ghost line. Returns the scheduled reply or null. */
  handleGhostPage(senderPagerId: number): string | null {
    const gate = this.d.limiter.take(String(senderPagerId), this.d.now())
    if (!gate.allowed) return null // the ghost stays silent (requirement 5.7)
    const code = pickGhostReply(this.d.entries, this.lastReply.get(senderPagerId), this.d.random)
    this.lastReply.set(senderPagerId, code)
    if (this.lastReply.size > 50_000) this.lastReply.delete(this.lastReply.keys().next().value!)
    this.d.setTimer(() => this.deliver(senderPagerId, code), delayIn(this.d.replyDelay, this.d.random))
    return code
  }

  forget(pagerId: number): void {
    this.lastReply.delete(pagerId)
    this.d.limiter.forget(String(pagerId))
  }

  private deliver(pagerId: number, payload: string): void {
    if (this.stopped) return
    try {
      if (!this.d.store.findById(pagerId)) return // destroyed or expired meanwhile
      const page = this.d.store.addPage(pagerId, payload, GHOST_LINE, this.d.now())
      this.d.hub.push(pagerId, { type: 'page', ...page })
    } catch {
      // A timer firing during shutdown must never crash the process.
    }
  }
}
