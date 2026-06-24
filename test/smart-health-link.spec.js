describe('SMART Health Link sharing utility', () => {
  afterEach(() => {
    jest.resetModules()
    jest.clearAllMocks()
    delete global.fetch
  })

  test('creates a KTC-backed viewer-prefixed SHLink by default', async () => {
    const createSmartHealthLink = loadModuleWithCrypto({
      jwe: 'protected..iv.ciphertext.tag',
      key: 'abcdefghijklmnopqrstuvwxyzABCDEFGHijklmno',
      auth: 'authbcdefghijklmnopqrstuvwxyzABCDEFGHijklmno',
    })
    const now = new Date('2026-06-23T00:00:00.000Z')
    const exp = Math.floor(now.getTime() / 1000) + 3600

    global.fetch = jest.fn().mockImplementation((url, options) => {
      if (url === 'https://ktc.joshuamandel.com/api/links') {
        expect(options).toMatchObject({
          method: 'POST',
          headers: {
            authorization: 'Bearer authbcdefghijklmnopqrstuvwxyzABCDEFGHijklmno',
            'content-type': 'application/json',
          },
        })
        expect(JSON.parse(options.body)).toEqual({
          flag: 'U',
          exp,
          maxUses: 25,
        })

        return Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              url: 'https://ktc.joshuamandel.com/shl/demo',
            }),
        })
      }

      expect(url).toBe('https://ktc.joshuamandel.com/api/manage/files')
      expect(options).toMatchObject({
        method: 'POST',
        headers: {
          authorization: 'Bearer authbcdefghijklmnopqrstuvwxyzABCDEFGHijklmno',
          'content-type': 'application/fhir+json',
        },
        body: 'protected..iv.ciphertext.tag',
      })

      return Promise.resolve({ ok: true })
    })

    const result = await createSmartHealthLink(
      { resourceType: 'Bundle' },
      { now: () => now, lifetimeSeconds: 3600 }
    )
    const payload = decodeShlink(result.shlink)

    expect(result.viewerUrl).toBe(`https://periodicity.fhir.me/#${result.shlink}`)
    expect(result.dataUrl).toBe('https://ktc.joshuamandel.com/shl/demo')
    expect(result.expiresAt).toBe(exp)
    expect(result.maxUses).toBe(25)
    expect(payload).toEqual({
      url: 'https://ktc.joshuamandel.com/shl/demo',
      key: 'abcdefghijklmnopqrstuvwxyzABCDEFGHijklmno',
      flag: 'U',
      label: 'drip period-tracking FHIR export',
      exp,
      v: 1,
    })
    expect(global.fetch).toHaveBeenCalledTimes(2)
  })

  test('can use the local SHLink dev server when hosts are supplied', async () => {
    const createSmartHealthLink = loadModuleWithCrypto({
      jwe: 'protected..iv.ciphertext.tag',
      key: 'abcdefghijklmnopqrstuvwxyzABCDEFGHijklmno',
      auth: 'authbcdefghijklmnopqrstuvwxyzABCDEFGHijklmno',
    })

    global.fetch = jest.fn().mockImplementation((url, options) => {
      if (url === 'http://127.0.0.1:8787/shl') {
        return Promise.reject(new Error('adb reverse unavailable'))
      }

      expect(url).toBe('http://10.0.2.2:8787/shl')
      expect(JSON.parse(options.body)).toEqual({
        jwe: 'protected..iv.ciphertext.tag',
      })

      return Promise.resolve({
        ok: true,
        json: () =>
          Promise.resolve({
            url: 'http://10.0.2.2:8787/shl/demo',
            viewer: 'http://10.0.2.2:8787/viewer/',
          }),
      })
    })

    const result = await createSmartHealthLink(
      { resourceType: 'Bundle' },
      { hosts: ['http://127.0.0.1:8787', 'http://10.0.2.2:8787'] }
    )
    const payload = decodeShlink(result.shlink)

    expect(result.viewerUrl).toBe(`http://10.0.2.2:8787/viewer/#${result.shlink}`)
    expect(result.dataUrl).toBe('http://10.0.2.2:8787/shl/demo')
    expect(payload).toMatchObject({
      url: 'http://10.0.2.2:8787/shl/demo',
      key: 'abcdefghijklmnopqrstuvwxyzABCDEFGHijklmno',
      flag: 'U',
      label: 'drip period-tracking FHIR export',
      v: 1,
    })
    expect(global.fetch).toHaveBeenCalledTimes(2)
  })

  test('does not upload to local fallback hosts after the first host succeeds', async () => {
    const createSmartHealthLink = loadModuleWithCrypto({
      jwe: 'protected..iv.ciphertext.tag',
      key: 'abcdefghijklmnopqrstuvwxyzABCDEFGHijklmno',
      auth: 'authbcdefghijklmnopqrstuvwxyzABCDEFGHijklmno',
    })

    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve({
          url: 'http://127.0.0.1:8787/shl/demo',
          viewer: 'http://127.0.0.1:8787/viewer/',
        }),
    })

    const result = await createSmartHealthLink(
      { resourceType: 'Bundle' },
      { hosts: ['http://127.0.0.1:8787', 'http://10.0.2.2:8787'] }
    )

    expect(result.dataUrl).toBe('http://127.0.0.1:8787/shl/demo')
    expect(global.fetch).toHaveBeenCalledTimes(1)
    expect(global.fetch).toHaveBeenCalledWith(
      'http://127.0.0.1:8787/shl',
      expect.any(Object)
    )
  })

  test('reports every failed local upload host', async () => {
    const createSmartHealthLink = loadModuleWithCrypto({
      jwe: 'protected..iv.ciphertext.tag',
      key: 'abcdefghijklmnopqrstuvwxyzABCDEFGHijklmno',
      auth: 'authbcdefghijklmnopqrstuvwxyzABCDEFGHijklmno',
    })

    global.fetch = jest.fn().mockRejectedValue(new Error('offline'))

    await expect(
      createSmartHealthLink(
        { resourceType: 'Bundle' },
        { hosts: ['http://127.0.0.1:8787', 'http://10.0.2.2:8787'] }
      )
    ).rejects.toThrow(
      'Could not upload encrypted SHLink payload. Tried http://127.0.0.1:8787: offline; http://10.0.2.2:8787: offline'
    )
  })
})

function loadModuleWithCrypto(result) {
  jest.doMock('react-native', () => ({
    NativeModules: {
      ShlinkCrypto: {
        createManagedCompactJwe: jest.fn().mockResolvedValue(result),
        createCompactJwe: jest.fn().mockResolvedValue(result),
      },
    },
  }))

  return require('../lib/fhir-sharing/smart-health-link').createSmartHealthLink
}

function decodeShlink(shlink) {
  const payload = shlink.slice('shlink:/'.length)
  const base64 = payload.replace(/-/g, '+').replace(/_/g, '/')
  const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=')

  return JSON.parse(Buffer.from(padded, 'base64').toString('utf8'))
}
