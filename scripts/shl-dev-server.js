#!/usr/bin/env node
/* eslint-disable no-console */

const crypto = require('crypto')
const fs = require('fs')
const http = require('http')
const path = require('path')

const port = Number(process.env.PORT || 8787)
const defaultStore = new Map()
const defaultViewerDir = resolveViewerDir()

function createServer({
  logger = console,
  store = defaultStore,
  viewerDir = defaultViewerDir,
} = {}) {
  return http.createServer(async (req, res) => {
    setCors(res)

    if (req.method === 'OPTIONS') {
      res.writeHead(204)
      res.end()
      return
    }

    const url = new URL(req.url, `http://${req.headers.host}`)

    if (req.method === 'GET' && url.pathname === '/healthz') {
      sendJson(res, { ok: true, viewerDir, shares: store.size })
      return
    }

    if (req.method === 'POST' && url.pathname === '/shl') {
      try {
        const body = JSON.parse(await readBody(req))
        if (!body.jwe || typeof body.jwe !== 'string') {
          throw new Error('POST /shl requires a compact JWE string')
        }

        const id = crypto.randomBytes(12).toString('base64url')
        store.set(id, body.jwe.trim())

        const base = `http://${req.headers.host}`
        logger.log(
          `stored encrypted SHLink payload ${id} (${body.jwe.length} chars)`
        )
        sendJson(res, {
          id,
          url: `${base}/shl/${id}`,
          viewer: `${base}/viewer/`,
        })
      } catch (err) {
        sendJson(res, { error: err.message }, 400)
      }
      return
    }

    if (req.method === 'GET' && url.pathname.startsWith('/shl/')) {
      const id = url.pathname.split('/').pop()
      const jwe = store.get(id)

      if (!jwe) {
        sendText(res, 'Not found', 404, 'text/plain')
        return
      }

      logger.log(
        `served encrypted SHLink payload ${id} to recipient=${
          url.searchParams.get('recipient') || ''
        }`
      )
      sendText(res, jwe, 200, 'application/jose')
      return
    }

    if (req.method === 'GET' && url.pathname.startsWith('/viewer')) {
      serveViewer(url.pathname, res, viewerDir)
      return
    }

    sendText(res, 'Not found', 404, 'text/plain')
  })
}

if (require.main === module) {
  const server = createServer()

  server.listen(port, '0.0.0.0', () => {
    console.log(`SHLink dev server listening on http://127.0.0.1:${port}`)
    console.log(`Viewer assets: ${defaultViewerDir}`)
    console.log('Emulator app target: http://10.0.2.2:8787')
    console.log(
      'Phone app target after adb reverse tcp:8787 tcp:8787: http://127.0.0.1:8787'
    )
  })
}

function serveViewer(requestPath, res, viewerDir) {
  let relative = requestPath.replace(/^\/viewer\/?/, '')
  if (!relative) relative = 'index.html'
  const filePath = path.resolve(viewerDir, relative)

  if (!filePath.startsWith(viewerDir)) {
    sendText(res, 'Forbidden', 403, 'text/plain')
    return
  }

  fs.readFile(filePath, (err, data) => {
    if (err) {
      sendText(res, 'Not found', 404, 'text/plain')
      return
    }

    sendBuffer(res, data, contentType(filePath))
  })
}

function resolveViewerDir() {
  const candidates = [
    process.env.PERIODICITY_VIEWER_DIR,
    path.resolve(__dirname, '../../periodicity/input/images/viewer'),
    path.resolve(__dirname, '../fhir-viewer'),
  ].filter(Boolean)

  const found = candidates.find((candidate) =>
    fs.existsSync(path.join(candidate, 'index.html'))
  )

  if (!found) {
    throw new Error(
      `Could not find IG viewer assets. Tried: ${candidates.join(', ')}`
    )
  }

  return found
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = ''
    req.on('data', (chunk) => {
      body += chunk
      if (body.length > 5 * 1024 * 1024) {
        req.destroy()
        reject(new Error('Request body too large'))
      }
    })
    req.on('end', () => resolve(body))
    req.on('error', reject)
  })
}

function setCors(res) {
  res.setHeader('access-control-allow-origin', '*')
  res.setHeader('access-control-allow-methods', 'GET,POST,OPTIONS')
  res.setHeader('access-control-allow-headers', 'content-type')
}

function sendJson(res, body, status = 200) {
  sendText(res, JSON.stringify(body), status, 'application/json')
}

function sendText(res, body, status = 200, type = 'text/plain') {
  const headers = { 'content-type': type }
  if (type === 'application/jose') {
    headers['cache-control'] = 'no-store'
  }

  res.writeHead(status, headers)
  res.end(body)
}

function sendBuffer(res, body, type) {
  res.writeHead(200, { 'content-type': type })
  res.end(body)
}

function contentType(filePath) {
  const ext = path.extname(filePath)
  if (ext === '.html') return 'text/html; charset=utf-8'
  if (ext === '.js') return 'application/javascript; charset=utf-8'
  if (ext === '.jwe') return 'application/jose'
  if (ext === '.txt') return 'text/plain; charset=utf-8'
  return 'application/octet-stream'
}

module.exports = { createServer }
