// Fast-check configuration for Vitest
import * as fc from 'fast-check'

// Set up fast-check to log the seed for reproducibility
fc.configureGlobal({
  verbose: true,
  numRuns: 200
})

// Export a helper to run a property test
export function property<T>(name: string, arb: fc.Arbitrary<T>, prop: (value: T) => boolean) {
  it(name, () => {
    fc.assert(fc.property(arb, prop), { numRuns: 200 })
  })
}
