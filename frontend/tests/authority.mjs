import { chromium } from 'playwright-core'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { spawn, execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { once } from 'node:events'

const dir = fs.mkdtempSync(join(tmpdir(), 'cc-authority-'))
const python = process.env.PYTHON || './.venv/bin/python'
const options = { cwd: '../backend', env: { ...process.env, CIVIC_DATA: dir } }
let api, server, browser
try {
  execFileSync(python, ['-m', 'app.seed_authority'], options)
  api = spawn(
    python,
    ['-m', 'uvicorn', 'app.main:app', '--port', '0', '--no-access-log'],
    options,
  )
  const target = await new Promise((resolve, reject) => {
    api.on('exit', () => reject(Error('Test API failed to start')))
    api.stderr.on('data', (chunk) => {
      const match = String(chunk).match(/http:\/\/127\.0\.0\.1:\d+/)
      if (match) resolve(match[0])
    })
  })
  server = await createServer({
    server: { host: '127.0.0.1', port: 5152, proxy: { '/api': target } },
  })
  await server.listen()
  const base = server.resolvedUrls.local[0].replace(/\/$/, '')
  const passwords = Object.fromEntries(
    ['demo', 'authority'].flatMap((k) =>
      fs
        .readFileSync(dir + '/' + k + '-credentials.txt', 'utf8')
        .split('\n')
        .map((l) => l.split(' | ')),
    ),
  )
  const btn = (p, name) => p.getByRole('button', { name, exact: true })
  const nav = (p, name) =>
    p.locator('aside').getByRole('link', { name, exact: true })
  const visible = (p, t) =>
    p.getByText(t, { exact: true }).filter({ visible: true }).first().waitFor()
  async function open(p, link) {
    const [next] = await Promise.all([
      p.context().waitForEvent('page'),
      link.click(),
    ])
    await next.waitForLoadState()
    return next
  }

  browser = await chromium.launch({ channel: 'chrome' })
  async function login(username) {
    const c = await browser.newContext({
      viewport: { width: 1360, height: 900 },
    })
    c.setDefaultTimeout(5000)
    c.on('page', (p) => p.on('pageerror', (e) => console.log(e.message)))
    const p = await c.newPage()
    await p.goto(base + '/login')
    await p.locator('[name=username]').fill(username)
    await p.locator('[name=password]').fill(passwords[username])
    await btn(p, 'Login').click()
    await p.waitForURL('**/dashboard')
    return p
  }
  const citizen = await login('priya_sharma')
  const submitted = await citizen.request.post(base + '/api/reports', {
    headers: { 'X-Civic': '1' },
    data: {
      title: 'Deep pothole near school lane',
      description: 'An exposed deep pothole is blocking the school entrance.',
      category: 'Roads & Potholes',
      locality: 'Velachery, Chennai',
      images: [
        'data:image/jpeg;base64,' +
          fs.readFileSync('../backend/demo_media/q0.jpg').toString('base64'),
      ],
    },
  })
  assert(submitted.ok())
  const code = (await submitted.json()).ticketCode
  const h = await login('demo_authority')
  await h.getByLabel('Filter complaints').waitFor()
  const m = await open(h, nav(h, 'Complaint Management'))
  await m.reload()
  await visible(m, 'Complaint Management')
  await m.getByLabel('Sort complaints').waitFor()
  const state = async (p) => (await p.request.get(base + '/api/state')).json()
  const data = await state(h)
  const i = data.issues.find((i) => i.ticketCode === code)
  const status = async () =>
    (await state(h)).issues.find((j) => j.id === i.id).status
  const posts = h.locator('main article')
  const post = posts.filter({ hasText: code })
  const filter = h.getByLabel('Filter complaints')
  assert.equal(await filter.inputValue(), 'All Complaints')
  assert.equal(await posts.count(), data.issues.length)
  assert.equal(
    await h
      .getByText(
        /Welcome back, Authority|Total complaints received|Urgent Attention Required/i,
      )
      .count(),
    0,
  )
  assert.equal(
    await posts.getByRole('button', { name: /like|affected/i }).count(),
    0,
  )
  const bands = ['critical', 'high', 'low']
  const ordered = data.issues
    .slice()
    .sort((a, b) => bands.indexOf(a.rank.band) - bands.indexOf(b.rank.band))
  const tickets = await posts.evaluateAll((nodes) =>
    nodes.map((n) => n.innerText.match(/CC-\d+/)[0]),
  )
  assert.deepEqual(
    tickets.map(
      (code) => data.issues.find((i) => i.ticketCode === code).rank.band,
    ),
    ordered.map((i) => i.rank.band),
  )
  for (const [label, test] of [
    ['Critical Issues', (j) => j.rank.band === 'critical'],
    ['High Priority Issues', (j) => j.rank.band === 'high'],
    ['Low Priority Issues', (j) => j.rank.band === 'low'],
    ['In Progress', (j) => j.status === 'in_progress'],
    ['Awaiting Confirmation', (j) => j.status === 'awaiting'],
    ['Resolved Issues', (j) => j.status === 'resolved'],
  ]) {
    await filter.selectOption(label)
    assert.equal(await posts.count(), data.issues.filter(test).length)
  }
  await filter.selectOption('Recently Submitted')
  assert((await posts.first().innerText()).includes(code))
  await filter.selectOption('All Complaints')
  const verifyGrid = async (expected = 3) => {
    const cards = m.locator('main a')
    await cards.first().waitFor()
    const [firstRow, overflow] = await cards.evaluateAll((els) => [
      els.filter((el) => el.offsetTop === els[0].offsetTop).length,
      getComputedStyle(els[0].parentElement).overflowY,
    ])
    assert.equal(firstRow, Math.min(await cards.count(), expected))
    assert.equal(overflow, 'visible')
  }
  await verifyGrid()
  for (const priority of [...bands, '']) {
    await m.getByLabel('Priority', { exact: true }).selectOption(priority)
    assert.equal(
      await m.locator('main a').count(),
      data.issues.filter(
        (j) =>
          !['awaiting', 'resolved'].includes(j.status) &&
          (!priority || j.rank.band === priority),
      ).length,
    )
  }
  const filtered = m.getByRole('searchbox')
  await filtered.fill(i.ticketCode)
  assert.equal(await m.locator('main a').count(), 1)
  await m.getByLabel('Priority', { exact: true }).selectOption('low')
  assert.equal(await m.locator('main a').count(), 0)
  await btn(m, 'Clear').click()
  const links = m.locator('main a').filter({ hasText: 'Critical' })
  const critical = data.issues
    .filter(
      (j) =>
        j.rank.band === 'critical' &&
        !['awaiting', 'resolved'].includes(j.status),
    )
    .sort(
      (a, b) => b.rank.score - a.rank.score || a.createdAtMs - b.createdAtMs,
    )
  assert.deepEqual(
    await links.evaluateAll((els) =>
      els.map((el) => el.pathname.split('/').pop()),
    ),
    critical.map((j) => j.id),
  )
  const d = await open(m, m.locator('main a').filter({ hasText: i.ticketCode }))
  await d.reload()
  await visible(d, i.description)
  await visible(d, 'Priority explanation')
  assert.equal(h.context().pages().length, 3)
  for (const item of data.issues)
    for (const url of [
      ...item.images.map((im) => im.url),
      ...item.updates.map((u) => u.completion).filter(Boolean),
    ])
      assert((await h.request.get(base + url)).ok())
  console.log(
    'tabs, search, filters, order, original and completion photos OK',
    i.ticketCode,
    i.status,
  )

  await citizen.goto(d.url())
  await citizen.waitForURL(base + '/dashboard')
  const water = await login('demo_water')
  assert(!(await state(water)).issues.some((j) => j.id === i.id))
  for (const p of [water, citizen])
    assert.equal(
      (
        await p.request.post(base + '/api/reports/' + i.id, {
          headers: { 'X-Civic': '1' },
          data: { kind: 'status', status: 'verified' },
        })
      ).status(),
      403,
    )
  assert.equal((await water.request.get(base + i.imageUrl)).status(), 404)
  const roads = await login('demo_roads')
  assert.equal(
    (
      await roads.request.post(base + '/api/reports/' + i.id, {
        headers: { 'X-Civic': '1' },
        data: { kind: 'priority', priority: 'low', text: 'Override' },
      })
    ).status(),
    403,
  )
  assert.equal(
    (
      await h.request.post(base + '/api/reports/' + i.id, {
        headers: { 'X-Civic': '1' },
        data: { kind: 'priority', priority: 'low' },
      })
    ).status(),
    400,
  )
  assert.equal(
    (await state(roads)).notifications.filter(
      (n) => n.issueId === i.id && n.description.includes('Critical'),
    ).length,
    1,
  )
  await citizen.request.post(base + '/api/reports/' + i.id, {
    headers: { 'X-Civic': '1' },
    data: { kind: 'comment', text: 'The entrance is blocked.' },
  })
  assert.equal(
    (await state(roads)).notifications.filter(
      (n) => n.issueId === i.id && n.type === 'comment',
    ).length,
    1,
  )
  console.log('access checks OK')
  assert.equal(await status(), 'reported')
  assert.equal(
    (
      await h.request.post(base + '/api/reports/' + i.id, {
        headers: { 'X-Civic': '1' },
        data: { kind: 'affected' },
      })
    ).status(),
    403,
  )
  assert.equal(
    (await state(citizen)).issues.find((j) => j.id === i.id).affectedCount,
    i.affectedCount,
  )
  await h.reload()
  await post.getByRole('button', { name: /Comments/ }).click()
  await post.getByText('The entrance is blocked.').waitFor()
  await post.getByRole('textbox').fill('Our team will review the entrance.')
  await btn(post, 'Post comment').click()
  await post.getByText('Our team will review the entrance.').waitFor()
  assert(
    (await state(citizen)).issues.find((j) => j.id === i.id).comments.at(-1)
      .isAuthority,
  )
  const feedDetail = await open(
    h,
    post.getByRole('link', { name: 'View Details' }),
  )
  await visible(feedDetail, 'Complaint timeline')
  assert.equal(feedDetail.url(), d.url())
  await feedDetail.close()
  await btn(post, 'Mark as Viewed').click()

  await btn(d, 'Start Work').waitFor()
  await btn(post, 'Start Work').click()
  await post.getByText('In Progress', { exact: true }).waitFor()
  assert.equal(
    (await state(citizen)).issues.find((j) => j.id === i.id).status,
    'in_progress',
  )

  const shared = base + '/explore?issue=' + code
  await citizen.goto(shared)
  await citizen
    .getByRole('dialog')
    .getByText('In Progress', { exact: true })
    .waitFor()
  await roads.goto(shared)
  await roads.waitForURL(d.url())
  await btn(d, 'Mark as Resolved').waitFor()
  await d
    .locator('textarea')
    .first()
    .fill('Inspected road.\nRepairs scheduled.')
  await btn(d, 'Add remark').click()
  await visible(d, 'Inspected road. Repairs scheduled.')
  await d
    .locator('[type=file]')
    .setInputFiles([
      '../backend/demo_media/e2.jpg',
      '../backend/demo_media/e3.jpg',
    ])
  await d.locator('img[alt="Resolution preview"]').first().waitFor()
  await d.locator('textarea').first().fill('Filled and levelled the road.')
  d.once('dialog', (dialog) => dialog.accept())
  await btn(d, 'Mark as Resolved').click()
  await visible(d, 'Awaiting Citizen Confirmation')
  const completed = await open(h, nav(h, 'Completed Issues'))
  await completed.reload()
  await completed.getByRole('searchbox').fill(i.ticketCode)
  await m.reload()
  await visible(m, 'Complaint Management')
  assert.equal(
    await m.locator('main a').filter({ hasText: i.ticketCode }).count(),
    0,
  )
  assert.equal(await status(), 'awaiting')
  await visible(completed, 'Awaiting Citizen Confirmation')
  await citizen.goto(base + '/notifications')
  await citizen
    .getByRole('button')
    .filter({ hasText: i.ticketCode })
    .filter({ hasText: 'Awaiting Citizen Confirmation' })
    .first()
    .click()
  await btn(citizen, 'Confirm resolved').click()
  await visible(citizen, 'Confirmed resolved')
  await completed.reload()
  await completed.getByRole('searchbox').fill(i.ticketCode)
  await visible(completed, 'Confirmed Resolved')
  assert.equal(await status(), 'resolved')
  console.log('citizen confirmation OK')

  await completed
    .getByLabel('Status', { exact: true })
    .selectOption('Confirmed Resolved')
  await completed
    .getByLabel('Original priority', { exact: true })
    .selectOption('critical')
  await completed
    .getByLabel('Category', { exact: true })
    .selectOption('Roads & Potholes')
  await completed
    .getByLabel('Department', { exact: true })
    .selectOption(i.department)
  await completed
    .getByLabel('Completion date')
    .fill(new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Kolkata' }))
  assert.equal(await completed.locator('main a').count(), 1)
  const [download] = await Promise.all([
    completed.waitForEvent('download'),
    btn(completed, 'Export CSV').click(),
  ])
  const csv = fs.readFileSync(await download.path(), 'utf8')
  assert(
    csv.includes(code) &&
      !csv.includes(i.authorName) &&
      !csv.includes(i.locality),
  )
  await citizen
    .getByPlaceholder('Describe the issue to reopen, or leave feedback')
    .fill('Still uneven after repair')
  await btn(citizen, 'Reopen complaint').click()
  await visible(citizen, 'Still uneven after repair')
  await d.reload()
  await btn(d, 'Mark as Viewed').waitFor()
  assert.equal(await d.locator('img[alt="Resolution photograph"]').count(), 2)
  await d.getByText('Supervisor controls').click()
  await d
    .getByLabel('Reason for change')
    .fill('Inspection identified minor damage only')
  await d.getByLabel('Override priority').selectOption('low')
  await btn(d, 'Change priority').click()
  await visible(d, 'Low')
  await m
    .locator('main a')
    .filter({ hasText: 'Low' })
    .filter({ hasText: code })
    .waitFor()
  await verifyGrid()
  assert.equal(await links.filter({ hasText: code }).count(), 0)
  await d.getByText('Supervisor controls').click()
  await d.getByLabel('Reason for change').fill('Pipe inspection needed')
  await d
    .getByLabel('Assigned department')
    .selectOption('Water Supply Department')
  await d.getByLabel('Assigned officer').selectOption({ label: 'Hari Anand' })
  await btn(d, 'Reassign complaint').click()
  await visible(d, 'Assigned to Water Supply Department · Hari Anand')
  await nav(water, 'Notifications').click()
  await water
    .getByRole('button')
    .filter({ hasText: code })
    .filter({ hasText: 'Pipe inspection needed' })
    .click()
  await btn(water, 'Mark as Viewed').waitFor()
  assert.equal(
    (await state(water)).notifications.filter(
      (n) =>
        n.issueId === i.id && n.description.includes('Pipe inspection needed'),
    ).length,
    1,
  )
  assert(!(await state(roads)).issues.some((j) => j.id === i.id))
  await h.locator('aside a[href*="area="]').first().click()
  await h.getByText(/Active in/).waitFor()
  await btn(h, 'Clear').click()
  await nav(h, 'Home').click()
  await nav(h, 'Explore Issues').click()
  await h.getByRole('searchbox').fill(i.authorName)
  await visible(h, i.title)
  await nav(h, 'Profile').click()
  await visible(h, 'Total complaints handled')
  await nav(h, 'Settings').click()
  await btn(h, 'Save changes').click()
  await visible(h, 'Profile saved.')
  await nav(h, 'Home').click()
  await h.getByLabel('Filter complaints').waitFor()
  console.log(
    'archive filters, CSV, reopening, reassignment, notifications and settings OK',
  )
  for (const p of [h, m, d, completed]) {
    await p.setViewportSize({ width: 820, height: 1024 })
    if (p === m) await verifyGrid(2)
    assert(
      await p.evaluate(
        () =>
          document.querySelector('main').scrollWidth <=
          document.querySelector('main').clientWidth,
      ),
    )
    await p.setViewportSize({ width: 360, height: 800 })
    await p.reload()
    await p.locator('main h1').waitFor()
    if (p === m) await verifyGrid(1)
    assert(
      await p.evaluate(
        () =>
          document.documentElement.scrollWidth === innerWidth &&
          document.querySelector('main').scrollWidth <= innerWidth,
      ),
    )
    if (p === h) {
      const long = posts.filter({ has: btn(h, 'Read More') }).first()
      await posts
        .locator('.full-photo img')
        .first()
        .evaluate((el) => el.decode())
      await btn(long, 'Read More').click()
      await btn(h, 'Read Less').first().click()

      assert(
        await posts
          .locator('.full-photo img')
          .first()
          .evaluate(
            (el) =>
              el.naturalWidth > 0 &&
              getComputedStyle(el).objectFit === 'contain',
          ),
      )
    }
    await btn(p, 'Open menu').click()
    await p
      .getByRole('dialog')
      .getByText('Complaint Management', { exact: true })
      .waitFor()
    await p.keyboard.press('Escape')
  }
  console.log('mobile OK')
  await btn(water, 'Log out').click()
  await water.waitForURL(base + '/')
} finally {
  await browser?.close()
  await server?.close()
  if (api && api.exitCode === null) {
    const stopped = once(api, 'exit')
    api.kill()
    await stopped
  }
  fs.rmSync(dir, { recursive: true, force: true })
}
