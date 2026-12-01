/**
 * In-memory registry of open WebSocket connections per pager (design: Hub; requirement 3.3).
 * A pager may be open in several tabs; every open connection receives each page.
 */

export interface Peer {
  send(data: string): void
  close(code?: number, reason?: string): void
  readonly readyState: number
}

const OPEN = 1

export interface PageMessage {
  type: 'page'
  id: number
  payload: string
  callbackNumber: string | null
  sentAt: number
}

export class Hub {
  private readonly peers = new Map<number, Set<Peer>>()

  register(pagerId: number, peer: Peer): void {
    let set = this.peers.get(pagerId)
    if (!set) this.peers.set(pagerId, (set = new Set()))
    set.add(peer)
  }

  unregister(pagerId: number, peer: Peer): void {
    const set = this.peers.get(pagerId)
    if (!set) return
    set.delete(peer)
    if (set.size === 0) this.peers.delete(pagerId)
  }

  /** Sends to every open connection of the pager; returns how many received it. */
  push(pagerId: number, msg: PageMessage): number {
    const set = this.peers.get(pagerId)
    if (!set) return 0
    const data = JSON.stringify(msg)
    let n = 0
    for (const peer of set) {
      if (peer.readyState !== OPEN) continue
      try {
        peer.send(data)
        n++
      } catch {
        /* the close handler unregisters it */
      }
    }
    return n
  }

  /** Closes every connection of the pager with an error frame first (used for 4004). */
  closePager(pagerId: number, code: number, message: string): void {
    const set = this.peers.get(pagerId)
    if (!set) return
    for (const peer of [...set]) {
      try {
        if (peer.readyState === OPEN) peer.send(JSON.stringify({ type: 'error', code, message }))
        peer.close(code, message)
      } catch {
        /* ignore */
      }
    }
    this.peers.delete(pagerId)
  }

  connections(pagerId: number): number {
    return this.peers.get(pagerId)?.size ?? 0
  }
}
