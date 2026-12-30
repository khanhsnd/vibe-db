import {
  emptyProfileInput,
  engineInfo,
  withEngine,
  type Engine,
  type ProfileInput,
  type TLSMode,
} from '@/bridge/connections'

/** The schemes each engine's own tools and libraries write, and whether one asks for encryption. */
const SCHEMES: Record<string, { engine: Engine; tls?: TLSMode }> = {
  postgres: { engine: 'postgres' },
  postgresql: { engine: 'postgres' },
  mysql: { engine: 'mysql' },
  sqlite: { engine: 'sqlite' },
  sqlserver: { engine: 'sqlserver' },
  mssql: { engine: 'sqlserver' },
  oracle: { engine: 'oracle' },
  mongodb: { engine: 'mongo' },
  redis: { engine: 'redis' },
  rediss: { engine: 'redis', tls: 'required' },
}

/** `sslmode` as libpq spells it. `allow` is left out: this app has no mode meaning the same. */
const SSL_MODES: Record<string, TLSMode> = {
  disable: 'disabled',
  prefer: 'preferred',
  require: 'required',
  'verify-ca': 'verify-ca',
  'verify-full': 'verify-full',
}

export type ParsedConnection =
  | { ok: true; form: ProfileInput; /** Options in the text that the form has no box for. */ ignored: string[] }
  | { ok: false; reason: string }

/**
 * Reads a pasted connection string into the connection form. It only fills the form in: what is
 * valid stays the Go side's answer when the profile is tested or saved.
 */
export function parseConnectionString(text: string): ParsedConnection {
  const found = /^([a-z0-9+]+):(?:\/\/)?(.*)$/is.exec(text.trim())
  const scheme = found?.[1]?.toLowerCase() ?? ''
  const rest = found?.[2] ?? ''

  if (scheme === 'mongodb+srv') {
    return { ok: false, reason: 'mongodb+srv:// is not supported. Use mongodb:// with a host and port.' }
  }

  const known = Object.hasOwn(SCHEMES, scheme) ? SCHEMES[scheme] : undefined
  if (known === undefined) {
    return {
      ok: false,
      reason: 'Start with postgres://, mysql://, sqlite://, sqlserver://, oracle://, mongodb:// or redis://.',
    }
  }

  const blank = withEngine(emptyProfileInput(), known.engine)
  if (engineInfo(known.engine).isFile) {
    if (rest === '') return { ok: false, reason: 'Add the path of the database file.' }
    return { ok: true, form: { ...blank, name: fileName(rest), database: rest }, ignored: [] }
  }

  try {
    // `http` because a browser only splits the host out of a scheme it knows.
    const url = new URL(`http://${rest}`)
    if (rest.split(/[/?]/)[0]?.split('@').pop()?.includes(',')) {
      return { ok: false, reason: 'This names several hosts. Use one of them.' }
    }

    const database =
      decodeURIComponent(url.pathname.slice(1)) || (url.searchParams.get('database') ?? '')
    const sslmode = url.searchParams.get('sslmode') ?? ''
    const tls = Object.hasOwn(SSL_MODES, sslmode) ? SSL_MODES[sslmode] : known.tls
    const read = new Set(['database', ...(Object.hasOwn(SSL_MODES, sslmode) ? ['sslmode'] : [])])
    const host = url.hostname.replace(/^\[|\]$/g, '')

    return {
      ok: true,
      form: {
        ...blank,
        name: database === '' ? host : `${database} @ ${host}`,
        host,
        // `URL` drops a port of 80 as the default of the scheme it was lent.
        port: Number(url.port) || (/:80(?=[/?]|$)/.test(rest) ? 80 : blank.port),
        user: url.username === '' ? '' : decodeURIComponent(url.username),
        password: decodeURIComponent(url.password),
        database,
        tls: tls === undefined ? blank.tls : { ...blank.tls, mode: tls },
      },
      ignored: [...new Set(url.searchParams.keys())].filter((key) => !read.has(key)),
    }
  } catch {
    return { ok: false, reason: 'This cannot be read. It needs a host after ://, and a symbol such as @ or % in a password written as %40 or %25.' }
  }
}

const fileName = (path: string) => path.split(/[\\/]/).pop() || path
