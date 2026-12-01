/** Test helpers: an in-memory app with fast, controllable timers. Not part of the build. */
import { buildApp, type Built } from './app.js'
import { readConfig, type Config } from './config.js'
import { openDb, PagerStore } from './db.js'

export interface TestApp extends Built {
  store: PagerStore
  config: Config
  clock: { now: number }
  close(): Promise<void>
}

export async function makeTestApp(env: Record<string, string> = {}, overrides: { setTimer?: (fn: () => void, ms: number) => unknown } = {}): Promise<TestApp> {
  const config = readConfig({
    DB_PATH: ':memory:',
    STATIC_DIR: '',
    GHOST_WELCOME_DELAY_MS: '0',
    GHOST_REPLY_DELAY_MS: '0',
    WS_HELLO_TIMEOUT_MS: '300',
    WS_PING_MS: '1000',
    ...env,
  } as NodeJS.ProcessEnv)
  const store = new PagerStore(openDb(':memory:'))
  const clock = { now: 1_800_000_000_000 }
  const built = await buildApp({
    config,
    store,
    now: () => clock.now,
    random: () => 0.5,
    setTimer: overrides.setTimer ?? ((fn, ms) => setTimeout(fn, ms)),
  })
  return {
    ...built,
    store,
    config,
    clock,
    close: async () => {
      await built.app.close()
      store.db.close()
    },
  }
}

export async function register(t: TestApp, body: Record<string, unknown> = {}, ip = '203.0.113.7') {
  const res = await t.app.inject({ method: 'POST', url: '/api/pagers', payload: body, headers: { 'cf-connecting-ip': ip } })
  return { res, json: res.json() as { pagerNumber: string; token: string; error?: string } }
}

export const bearer = (token: string) => ({ authorization: `Bearer ${token}` })
