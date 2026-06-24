import { NativeModules } from 'react-native'

const { ShlinkCrypto } = NativeModules

const DEFAULT_KTC_SERVER = 'https://ktc.joshuamandel.com'
const DEFAULT_VIEWER = 'https://periodicity.fhir.me/'
const DEFAULT_LOCAL_HOSTS = ['http://127.0.0.1:8787', 'http://10.0.2.2:8787']
const DEFAULT_LIFETIME_SECONDS = 24 * 60 * 60
const DEFAULT_MAX_USES = 25
const DEFAULT_REQUEST_TIMEOUT_MS = 15000
const BUNDLE_CONTENT_TYPE = 'application/fhir+json'
const LABEL = 'drip period-tracking FHIR export'

export async function createSmartHealthLink(bundle, options = {}) {
  if (options.hosts || options.mode === 'local') {
    return createLocalSmartHealthLink(bundle, options)
  }

  if (!ShlinkCrypto || !ShlinkCrypto.createManagedCompactJwe) {
    throw new Error('SMART Health Link crypto is unavailable on this platform')
  }

  const plaintext = JSON.stringify(bundle)
  const { jwe, key, auth } = await ShlinkCrypto.createManagedCompactJwe(plaintext)
  const exp = resolveExpiration(options)
  const maxUses = options.maxUses === undefined ? DEFAULT_MAX_USES : options.maxUses
  const dataUrl = await createKtcLink({ auth, exp, maxUses }, options)
  await uploadKtcJwe(jwe, auth, options)

  const shlink = buildShlink({
    url: dataUrl,
    key,
    flag: 'U',
    label: LABEL,
    exp,
    v: 1,
  })

  return {
    shlink,
    viewerUrl: `${viewerBaseWithoutFragment(options.viewerBase)}#${shlink}`,
    dataUrl,
    expiresAt: exp,
    maxUses,
  }
}

async function createLocalSmartHealthLink(bundle, options = {}) {
  if (!ShlinkCrypto || !ShlinkCrypto.createCompactJwe) {
    throw new Error('SMART Health Link crypto is unavailable on this platform')
  }

  const { jwe, key } = await ShlinkCrypto.createCompactJwe(JSON.stringify(bundle))
  const upload = await uploadJweToLocalHost(jwe, options.hosts || DEFAULT_LOCAL_HOSTS)
  const shlink = buildShlink({
    url: upload.url,
    key,
    flag: 'U',
    label: LABEL,
    v: 1,
  })

  return {
    shlink,
    viewerUrl: `${upload.viewer}#${shlink}`,
    dataUrl: upload.url,
  }
}

function buildShlink(payload) {
  return `shlink:/${base64UrlEncode(JSON.stringify(payload))}`
}

async function createKtcLink({ auth, exp, maxUses }, options) {
  const response = await fetchWithTimeout(`${serverBase(options.serverBase)}/api/links`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${auth}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      flag: 'U',
      exp,
      maxUses,
    }),
  })

  await ensureOk(response, 'Could not create KTC SHLink')
  const body = await response.json()

  if (!body.url) {
    throw new Error('KTC SHLink server did not return a data URL')
  }

  return body.url
}

async function uploadKtcJwe(jwe, auth, options) {
  const response = await fetchWithTimeout(
    `${serverBase(options.serverBase)}/api/manage/files`,
    {
      method: 'POST',
      headers: {
        authorization: `Bearer ${auth}`,
        'content-type': BUNDLE_CONTENT_TYPE,
      },
      body: jwe,
    }
  )

  await ensureOk(response, 'Could not upload encrypted SHLink payload')
}

async function uploadJweToLocalHost(jwe, hosts) {
  if (!hosts.length) {
    throw new Error('No SHLink upload hosts were configured')
  }

  const errors = []

  for (const host of hosts) {
    try {
      return await uploadJweToHost(jwe, host)
    } catch (err) {
      errors.push(`${host}: ${err.message}`)
    }
  }

  throw new Error(
    `Could not upload encrypted SHLink payload. Tried ${errors.join('; ')}`
  )
}

async function uploadJweToHost(jwe, host) {
  const response = await fetchWithTimeout(`${host}/shl`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
    },
    body: JSON.stringify({ jwe }),
  })

  if (!response.ok) {
    throw new Error(`${response.status} ${response.statusText}`)
  }

  return response.json()
}

async function ensureOk(response, message) {
  if (response.ok) {
    return
  }

  let detail = ''
  try {
    detail = await response.text()
  } catch (err) {
    detail = ''
  }

  throw new Error(
    `${message}: ${response.status} ${response.statusText}${detail ? `: ${detail}` : ''}`
  )
}

function resolveExpiration(options) {
  if (options.exp) {
    return options.exp
  }

  const now = options.now ? options.now() : Date.now()
  const nowMs = now instanceof Date ? now.getTime() : now
  const lifetimeSeconds = options.lifetimeSeconds || DEFAULT_LIFETIME_SECONDS

  return Math.floor(nowMs / 1000) + lifetimeSeconds
}

function serverBase(value) {
  return (value || DEFAULT_KTC_SERVER).replace(/\/+$/, '')
}

function viewerBaseWithoutFragment(value) {
  return (value || DEFAULT_VIEWER).split('#')[0]
}

function fetchWithTimeout(url, options, timeout = DEFAULT_REQUEST_TIMEOUT_MS) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('request timed out')), timeout)

    fetch(url, options)
      .then((response) => {
        clearTimeout(timer)
        resolve(response)
      })
      .catch((err) => {
        clearTimeout(timer)
        reject(err)
      })
  })
}

function base64UrlEncode(value) {
  const bytes = utf8Bytes(value)
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
  let output = ''
  let i = 0

  while (i < bytes.length) {
    const a = bytes[i++]
    const b = i < bytes.length ? bytes[i++] : NaN
    const c = i < bytes.length ? bytes[i++] : NaN
    const triplet = (a << 16) | ((b || 0) << 8) | (c || 0)

    output += chars[(triplet >> 18) & 63]
    output += chars[(triplet >> 12) & 63]
    output += Number.isNaN(b) ? '=' : chars[(triplet >> 6) & 63]
    output += Number.isNaN(c) ? '=' : chars[triplet & 63]
  }

  return output.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function utf8Bytes(value) {
  const encoded = unescape(encodeURIComponent(value))
  const bytes = []

  for (let i = 0; i < encoded.length; i++) {
    bytes.push(encoded.charCodeAt(i))
  }

  return bytes
}
