/**
 * Validation helpers for Ghost Pager 8282.
 * Re-exports validation functions from shared/codec.
 */

export { validateMessage, normalizeMessage } from '../codec/message.js'
export { parsePagerNumber, formatPagerNumber, isReserved } from '../codec/pager-number.js'
