/**
 * "Open a second pager" (design: app/second-pager.ts; requirements 6.1–6.4).
 * One judge can send and receive alone: a new window gets its own slot, token and number,
 * and its address book already holds this pager's number.
 */
import { keyFor, nextFreeSlot } from './slot-store.js'

export function openSecondPager(currentNumber: string | null, storage: Storage = localStorage): number {
  const slot = nextFreeSlot(storage)
  if (currentNumber) {
    storage.setItem(keyFor(slot, 'addressBook'), JSON.stringify([currentNumber]))
  }
  window.open(`/?slot=${slot}`, '_blank')
  return slot
}
