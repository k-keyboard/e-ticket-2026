import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp, mkdir, writeFile, symlink, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { test } from 'node:test'

test('production routes use runtime storage, reject unsafe uploads, and survive restart', async () => {
  const temp = await mkdtemp(path.join(tmpdir(), 'e-ticket-uploads-'))
  const root = path.join(temp, 'uploads_data')
  const app = path.join(temp, 'public_html')
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=', 'base64')
  let server
  let logs = ''
  let base
  const stop = async () => {
    if (server && server.exitCode === null) {
      const exited = once(server, 'exit')
      server.kill('SIGTERM')
      await exited
    }
  }
  const start = async () => {
    logs = ''
    server = spawn(process.execPath, [path.resolve(import.meta.dirname, '../.output/server/index.mjs')], {
      cwd: app,
      env: { ...process.env, JWT_SECRET: 'upload-smoke-test-only', NUXT_UPLOAD_DIR: '../uploads_data', PORT: '43189', NITRO_PORT: '43189', NITRO_HOST: '127.0.0.1', NODE_ENV: 'production' },
      stdio: ['ignore', 'pipe', 'pipe']
    })
    server.stdout.on('data', chunk => { logs += chunk })
    server.stderr.on('data', chunk => { logs += chunk })
    for (let attempt = 0; attempt < 100; attempt++) {
      const match = logs.match(/http:\/\/127\.0\.0\.1:(\d+)/)
      if (match) { base = match[0]; return }
      if (server.exitCode !== null) throw new Error(logs)
      await new Promise(resolve => setTimeout(resolve, 100))
    }
    throw new Error(`Server startup timed out: ${logs}`)
  }
  try {
    await mkdir(app, { recursive: true })
    await mkdir(path.join(root, 'articles'), { recursive: true })
    await mkdir(path.join(root, 'gallery'), { recursive: true })
    await writeFile(path.join(root, 'articles', 'test.png'), png)
    await writeFile(path.join(root, 'gallery', 'test.png'), png)
    await writeFile(path.join(temp, 'outside.png'), png)
    await symlink(path.join(temp, 'outside.png'), path.join(root, 'articles', 'escape.png'))
    await start()
    for (const url of ['/uploads/articles/test.png', '/uploads/gallery/test.png', '/api/gallery/view/test.png']) {
      const response = await fetch(base + url)
      assert.equal(response.status, 200, url)
      assert.equal(response.headers.get('content-type'), 'image/png')
      assert.equal(response.headers.get('x-content-type-options'), 'nosniff')
      assert.deepEqual(Buffer.from(await response.arrayBuffer()), png)
    }
    for (const [url, status] of [
      ['/uploads/articles/missing.png', 404],
      ['/api/gallery/view/missing.png', 404],
      ['/uploads/articles/escape.png', 404],
      ['/uploads/unknown/test.png', 400],
      ['/uploads/articles/nested/test.png', 400],
      // Nitro may reject encoded separators before invoking the route.
      ['/api/gallery/view/..%5Coutside.png', 404]
    ]) assert.equal((await fetch(base + url)).status, status, url)

    // Gallery mutations and management reads require authentication before DB access.
    for (const [url, method] of [['/api/gallery/upload', 'POST'], ['/api/gallery/1', 'PUT'], ['/api/gallery/1', 'DELETE'], ['/api/admin/gallery/year', 'PUT'], ['/api/admin/gallery', 'GET'], ['/api/admin/gallery/years', 'GET'], ['/api/admin/gallery/years', 'POST'], ['/api/admin/gallery/years/2026', 'DELETE'], ['/api/admin/gallery/bulk-delete', 'POST']]) {
      assert.equal((await fetch(base + url, { method })).status, 401, `${method} ${url}`)
      assert.equal((await fetch(base + url, { method, headers: { Authorization: 'Bearer invalid' } })).status, 401, `${method} ${url}: invalid token`)
    }
    // Article uploads require a session before multipart processing.
    for (const [url, method] of [['/api/articles', 'POST'], ['/api/articles/1', 'PUT'], ['/api/articles/1', 'DELETE'], ['/api/auth/logout', 'POST']]) {
      const form = new FormData()
      form.append('images', new Blob(['not an image']), 'bad.png')
      assert.equal((await fetch(base + url, { method, body: form })).status, 401, `${method} ${url}`)
      assert.equal((await fetch(base + url, { method, headers: { Authorization: 'Bearer invalid' }, body: form })).status, 401, `${method} ${url}: invalid token`)
    }
    await stop()
    await start()
    assert.equal((await fetch(base + '/uploads/articles/test.png')).status, 200)
    assert.equal((await fetch(base + '/api/gallery/view/test.png')).status, 200)
  } finally {
    await stop()
    await rm(temp, { recursive: true, force: true })
  }
})