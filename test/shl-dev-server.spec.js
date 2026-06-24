const path = require('path')

const { createServer } = require('../scripts/shl-dev-server')

describe('local SHLink dev server', () => {
  let server
  let baseUrl

  afterEach((done) => {
    if (!server) {
      done()
      return
    }

    server.close(done)
    server = null
  })

  test('serves viewer assets and ciphertext direct-file SHLinks', async () => {
    const logs = []
    server = createServer({
      logger: { log: (line) => logs.push(line) },
      store: new Map(),
      viewerDir: path.resolve(__dirname, '../../periodicity/input/images/viewer'),
    })
    baseUrl = await listen(server)

    const initialHealth = await jsonFetch(`${baseUrl}/healthz`)
    expect(initialHealth).toMatchObject({ ok: true, shares: 0 })

    const viewer = await fetch(`${baseUrl}/viewer/`)
    expect(viewer.status).toBe(200)
    expect(viewer.headers.get('content-type')).toContain('text/html')

    const created = await jsonFetch(`${baseUrl}/shl`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ jwe: 'protected..iv.ciphertext.tag' }),
    })
    expect(created.url).toContain('/shl/')
    expect(created.viewer).toBe(`${baseUrl}/viewer/`)

    const afterUploadHealth = await jsonFetch(`${baseUrl}/healthz`)
    expect(afterUploadHealth.shares).toBe(1)

    const payload = await fetch(`${created.url}?recipient=Codex`)
    expect(payload.status).toBe(200)
    expect(payload.headers.get('content-type')).toBe('application/jose')
    expect(payload.headers.get('cache-control')).toBe('no-store')
    expect(await payload.text()).toBe('protected..iv.ciphertext.tag')
    expect(logs.join('\n')).toContain('stored encrypted SHLink payload')
    expect(logs.join('\n')).toContain('served encrypted SHLink payload')
  })
})

function listen(server) {
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address()
      resolve(`http://127.0.0.1:${port}`)
    })
  })
}

async function jsonFetch(url, options) {
  return (await fetch(url, options)).json()
}
