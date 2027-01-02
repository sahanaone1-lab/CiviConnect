// Run after npm run build. Exercise the built SPA against an isolated Render-style API.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { readFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { preview } from 'vite'

const config = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'))
assert.deepEqual(config.rewrites, [
  { source: '/api/:path*', destination: 'https://civiconnect-xzhh.onrender.com/api/:path*' },
  { source: '/(.*)', destination: '/index.html' },
])

const api = spawn(process.env.PYTHON || './.venv/bin/python', [
  '-m', 'uvicorn', 'app.main:app', '--host', '0.0.0.0', '--port', '0',
], {
  cwd: '../backend',
  env: {
    PATH: process.env.PATH,
    RENDER: 'true',
    CORS_ORIGINS: 'https://site.example.test',
    IDENTITY_HASH_SECRET: 'test-only-identity-secret-for-offline-checks',
    SUPABASE_URL: 'https://supabase.invalid',
    SUPABASE_ANON_KEY: 'anon',
    SUPABASE_SERVICE_ROLE_KEY: 'private',
    AWS_REGION: 'ap-south-1',
    AWS_ACCESS_KEY_ID: 'test',
    AWS_SECRET_ACCESS_KEY: 'test',
    AWS_S3_BUCKET_NAME: 'test-bucket',
    AWS_CLOUDFRONT_DOMAIN: 'test.cloudfront.net',
  },
})
let server, browser
try {
  const target = await new Promise((resolve, reject) => {
    api.on('error', reject)
    api.on('exit', () => reject(Error('API failed to start')))
    api.stderr.on('data', (data) => {
      const match = String(data).match(/0\.0\.0\.0:(\d+)/)
      if (match) resolve('http://127.0.0.1:' + match[1])
      else process.stderr.write(data)
    })
  })
  assert.equal((await (await fetch(target + '/health')).json()).status, 'ok')
  // Simulate the two Vercel rewrites locally. No development proxy config is loaded.
  server = await preview({
    configFile: false,
    preview: { host: '127.0.0.1', port: 0, proxy: { '/api': target } },
  })
  const base = server.resolvedUrls.local[0]
  const missing = await fetch(base + 'api/nonexistent-route')
  assert.equal(missing.status, 404)
  assert.match(missing.headers.get('content-type'), /application\/json/)
  browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome' })
  const page = await browser.newPage()
  await page.route('**/*', route =>
    route.request().url().startsWith(base) ? route.continue() : route.abort(),
  )
  const state = page.waitForResponse(base + 'api/state*')
  assert.equal((await page.goto(base + 'municipal/dashboard')).status(), 200)
  assert.equal(await (await state).json(), null)
  await page.waitForURL(base + 'login')
  await page.reload()
  await page.locator('input[name=username]').waitFor()
  const blocked = await page.evaluate(async () =>
    (await fetch('/api/logout', { method: 'POST', headers: { 'X-Civic': '1' }, body: '{}' })).status,
  )
  assert.equal(blocked, 403) // Test preview origin isn't in the production allowlist.
  console.log('Built SPA refresh, anonymous authority redirect, health, API rewrite and CSRF passed.')
} finally {
  await browser?.close()
  await server?.close()
  if (api.exitCode === null && api.kill()) await once(api, 'exit')
}
