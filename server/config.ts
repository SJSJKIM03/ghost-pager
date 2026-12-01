/**
 * Runtime configuration from environment variables (design: Environment Variables).
 * Every limit is configurable so tests and the demo recording can relax them.
 */

export interface Range {
  min: number
  max: number
}

export interface Config {
  port: number
  host: string
  dbPath: string
  staticDir: string | null
  rate: {
    regIpPerHour: number
    sendTokenPer10m: number
    sendIpPer10m: number
    ghostTokenPerHour: number
  }
  ghostWelcomeDelayMs: Range
  ghostReplyDelayMs: Range
  sweepIntervalMs: number
  pingIntervalMs: number
  helloTimeoutMs: number
}

function int(env: NodeJS.ProcessEnv, name: string, fallback: number, min = 0): number {
  const raw = env[name]
  if (raw === undefined || raw === '') return fallback
  const n = Number(raw)
  if (!Number.isInteger(n) || n < min) throw new Error(`${name} must be an integer >= ${min}`)
  return n
}

function range(env: NodeJS.ProcessEnv, name: string, fallback: Range): Range {
  const raw = env[name]
  if (raw === undefined || raw === '') return fallback
  const m = /^(\d+)(?:-(\d+))?$/.exec(raw.trim())
  if (!m) throw new Error(`${name} must look like "2000-3000"`)
  const min = Number(m[1])
  const max = m[2] === undefined ? min : Number(m[2])
  if (max < min) throw new Error(`${name}: max < min`)
  return { min, max }
}

export function readConfig(env: NodeJS.ProcessEnv = process.env): Config {
  return {
    port: int(env, 'PORT', 8080, 0),
    host: env.HOST || '0.0.0.0',
    dbPath: env.DB_PATH || './data/ghost.db',
    staticDir: env.STATIC_DIR === '' ? null : env.STATIC_DIR || 'dist/app',
    rate: {
      regIpPerHour: int(env, 'RATE_REG_IP_PER_HOUR', 10, 1),
      sendTokenPer10m: int(env, 'RATE_SEND_TOKEN_PER_10M', 20, 1),
      sendIpPer10m: int(env, 'RATE_SEND_IP_PER_10M', 60, 1),
      ghostTokenPerHour: int(env, 'RATE_GHOST_TOKEN_PER_HOUR', 10, 1),
    },
    ghostWelcomeDelayMs: range(env, 'GHOST_WELCOME_DELAY_MS', { min: 2000, max: 3000 }),
    ghostReplyDelayMs: range(env, 'GHOST_REPLY_DELAY_MS', { min: 3000, max: 6000 }),
    sweepIntervalMs: int(env, 'SWEEP_INTERVAL_MS', 60_000, 1000),
    pingIntervalMs: int(env, 'WS_PING_MS', 25_000, 100),
    helloTimeoutMs: int(env, 'WS_HELLO_TIMEOUT_MS', 5_000, 50),
  }
}
