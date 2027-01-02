// Run from frontend with node tests/feed.mjs. No live account or writes required.
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { readFileSync } from 'node:fs'

const server = await createServer({ server: { host: '127.0.0.1', port: 0 } })
let browser
try {
  await server.listen()
  const base = server.resolvedUrls.local[0]
  browser = await chromium.launch({
    channel: process.env.CHROME_CHANNEL || 'chrome',
  })
  const photo = readFileSync('src/assets/pothole-mg-road.jpg')
  for (const width of [390, 1360]) {
    const mobile = width < 600
    const page = await browser.newPage({
      viewport: { width, height: 860 },
      hasTouch: mobile,
    })
    page.setDefaultTimeout(6000)
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('dialog', (d) => {
      errors.push(d.message())
      void d.dismiss()
    })
    const me = {
      id: '1',
      handle: 'resident',
      name: 'Resident',
      avatar: 'https://cf.test/thumbnails/profiles/1/avatar.webp?v=a',
      locality: 'Park Lane',
    }
    const issue = {
      id: 'case',
      ticketCode: 'CC-00001',
      title: 'Road repair',
      description: 'Surface cracking near the junction. '.repeat(15),
      category: 'Roads & Potholes',
      priority: 'high',
      status: 'verified',
      department: 'Roads',
      ward: '1',
      authorHandle: me.handle,
      authorName: me.name,
      avatar: me.avatar,
      createdAtMs: Date.now(),
      timeAgo: 'Just now',
      locality: me.locality,
      isMine: true,
      imageUrl: 'https://cf.test/complaints/case/photo1.jpg?v=1',
      thumbnailUrl: 'https://cf.test/thumbnails/complaints/case/photo1.webp?v=1',
      images: [
        {
          url: 'https://cf.test/complaints/case/photo1.jpg?v=1',
          thumbnailUrl: 'https://cf.test/thumbnails/complaints/case/photo1.webp?v=1',
          alt: 'Road repair',
        },
        // Duplicate canonical URL must be deduplicated in gallery
        {
          url: 'https://cf.test/complaints/case/photo1.jpg?v=2',
          thumbnailUrl: 'https://cf.test/thumbnails/complaints/case/photo1.webp?v=2',
          alt: 'Road repair dup',
        },
      ],
      comments: [],
      updates: [],
      isAffectedByMe: false,
      affectedCount: 0,
      shareCount: 0,
      progressVersion: 'first',
      rank: { score: 100, band: 'high', hours: 1, target: 24 },
    }
    const other = {
      ...issue,
      id: 'other',
      ticketCode: 'CC-00002',
      isMine: false,
      status: 'awaiting',
      imageUrl: 'https://cf.test/complaints/other/photo2.jpg?v=1',
      thumbnailUrl: 'https://cf.test/thumbnails/complaints/other/photo2.webp?v=1',
      images: [
        {
          url: 'https://cf.test/complaints/other/photo2.jpg?v=1',
          thumbnailUrl: 'https://cf.test/thumbnails/complaints/other/photo2.webp?v=1',
          alt: 'Other repair',
        },
      ],
    }
    const events = ['reported', 'forwarded', 'verified'].map((status, n) => ({
      id: String(n),
      status,
      label: status,
      detail: 'Checked ' + n,
      actor: 'Team',
      timestamp: '11:00 IST',
    }))
    const proof = {
      id: 'proof',
      status: 'completed',
      label: 'Completed',
      completion: 'https://cf.test/resolutions/case/after1.jpg?v=1',
      detail: 'New surface laid',
    }
    const review = {
      id: 'review',
      status: 'awaiting',
      label: 'Awaiting',
      detail: '',
    }
    const state = {
      me,
      staff: false,
      accounts: [me],
      issues: [issue, other],
      followingHandles: [],
      notifications: [],
      affectedByUsers: [],
      hasMore: false,
    }
    let reads = 0
    const uploads = []
    let submittedKeys
    let removed = false
    await page.route('https://s3.test/**', (route) => {
      uploads.push(route.request().url())
      return route.fulfill({ status: 200, headers: { 'Access-Control-Allow-Origin': '*' } })
    })
    let signedIn = false
    let postLoginReads = 0
    const requests = []
    await page.route('https://cf.test/**', async (route) => {
      requests.push(new URL(route.request().url()).pathname)
      return route.fulfill({ body: photo, contentType: 'image/jpeg' })
    })
    await page.route('**/api/**', async (route) => {
      const req = route.request()
      const url = new URL(req.url())
      if (url.pathname === '/api/media/config')
        return route.fulfill({ json: { s3Configured: true, allowedTypes: ['image/jpeg', 'image/webp'] } })
      if (url.pathname === '/api/media/presign') {
        const objectKey = 'complaints/1/' + uploads.length + '.webp'
        return route.fulfill({ json: { objectKey, url: 'https://s3.test/' + objectKey, headers: {}, method: 'PUT' } })
      }
      if (url.pathname === '/api/media/complete')
        return route.fulfill({ json: { objectKey: req.postDataJSON().objectKey } })
      if (url.pathname === '/api/reports') {
        submittedKeys = req.postDataJSON().imageKeys
        return route.fulfill({ json: { ticketCode: 'CC-TEST' } })
      }
      if (url.pathname === '/api/login') {
        assert.equal(req.postDataJSON().includeState, true)
        signedIn = true
        // Exercise both the combined response and compatibility with older servers.
        return route.fulfill({ json: { ok: true, authority: false, state: mobile ? state : undefined } })
      }
      if (url.pathname === '/api/state') {
        if (signedIn) postLoginReads++
        return route.fulfill({ body: JSON.stringify(signedIn ? state : null), contentType: 'application/json' })
      }
      if (url.pathname.endsWith('/progress')) {
        reads++
        const own = url.pathname.includes('/case/')
        return route.fulfill({
          json: {
            department: 'Roads',
            status: own ? issue.status : other.status,
            updates: own ? events : [proof, review],
          },
        })
      }
      if (url.pathname.startsWith('/api/image/')) {
        requests.push(url.pathname + url.search)
        if (
          (url.pathname.endsWith('/photo/1') ||
            url.pathname.includes('avatar')) &&
          Number(url.searchParams.get('width'))
        )
          return route.fulfill({ status: 503 })
        return route.fulfill({ body: photo, contentType: 'image/jpeg' })
      }
      if (req.method() === 'POST') {
        const { kind, text } = req.postDataJSON()
        if (kind === 'affected') {
          issue.isAffectedByMe = req.postDataJSON().affected
          issue.affectedCount = Number(issue.isAffectedByMe)
        }
        if (kind === 'delete') {
          assert.equal(req.postDataJSON().confirmed, true)
          removed = true
          state.issues = [other]
        }
        if (url.pathname.endsWith('/comments')) {
          await new Promise(resolve=>setTimeout(resolve,800))
          issue.comments.push({
            id: 'msg',
            authorName: me.name,
            authorHandle: me.handle,
            text,
          })
        return route.fulfill({json:{id:'msg',timeAgo:'Just now'}})
        }
        if (kind === 'confirm') {
          issue.status = 'resolved'
          events.push({
            id: 'confirmed',
            status: 'resolved',
            detail: 'Confirmed',
          })
        }
        if (kind === 'reopen') {
          issue.status = 'reopened'
          events.push({ id: 'again', status: 'reopened', detail: text })
        }
        return route.fulfill({ json: { ok: true } })
      }
      return route.abort()
    })
    const card = page.locator('#post-case')
    const button = (name, container = card) =>
      container.getByRole('button', { name, exact: true })
    const press = (loc) => (mobile ? loc.tap() : loc.click())
    const loaded = async (loc) => {
      await loc.scrollIntoViewIfNeeded()
      await loc.evaluate((img) => img.decode())
      assert.ok(await loc.evaluate((img) => img.naturalWidth > 0))
    }
    const image = card.locator('img[src*="complaints/case/photo1"]')
    await page.goto(base + 'login')
    await page.locator('input[name=username]').fill(me.handle)
    await page.locator('input[name=password]').fill('test-only')
    await press(page.locator('form button.pill'))
    await page.waitForURL('**/dashboard')
    await loaded(card.locator('img[src*="profiles/1/avatar.webp"]'))
    assert.equal(postLoginReads, mobile ? 0 : 1)
    await loaded(image)
    assert.equal(await card.locator('img[src*="complaints/case/photo1"]').count(), 1)
    await press(card.locator('h3'))
    await press(image)
    await press(card.locator('time'))
    await press(card.locator('p').last())
    assert.equal(
      requests.filter((path) => path === '/thumbnails/complaints/case/photo1.webp').length,
      1,
    )
    assert.equal(page.url(), base + 'dashboard')
    assert.equal(page.context().pages().length, 1)
    assert.equal(await page.getByRole('dialog').count(), 0)
    assert.equal(reads, 0)
    await press(button('Filters',page))
    await page.getByPlaceholder('Location or locality').fill('absent')
    await press(button('Apply Filters',page))
    await page.getByText(/No matching reports/).waitFor()
    await press(button('Filters · Active',page))
    await press(button('Clear Filters',page))
    await press(button('Read More'))
    await press(button('Read Less'))
    await press(button('View Progress'))
    await card
      .locator('[aria-current=step]')
      .getByText('Viewed by Authority')
      .waitFor()
    await card.getByText('Work In Progress · Pending').waitFor()
    await press(button('Hide Progress'))
    await card.locator('ol').waitFor({ state: 'hidden' })
    await press(button('View Progress'))
    await card.getByRole('list').waitFor()
    assert.equal(reads, 1)
    await press(button('View Complaint Details'))
    await card.getByText(/Complaint ID/).waitFor()
    assert.equal(await page.locator('#post-other').getByText('View Complaint Details').count(),0)
    await press(button('Hide Complaint Details'))
    await press(button('View Progress'))
    await press(button('Affected by this issue (0)'))
    await button('Affected by this issue (1)').waitFor()
    await press(button('Affected by this issue (1)'))
    await button('Affected by this issue (0)').waitFor()
    assert.equal(await button('Delete complaint', page.locator('#post-other')).count(), 0)
    await press(button('Comments (0)'))
    await card.getByRole('textbox').fill('Please check the crossing')
    await press(button('Post comment'))
    await card.getByText('Please check the crossing').waitFor({timeout:500})
    await card.getByText(/Sending…/).waitFor()
    await card.getByText(/Sending…/).waitFor({state:'hidden'})
    assert.equal(reads, 1)
    issue.progressVersion = 'remark'
    events.push({
      id: 'remark',
      status: 'remark',
      label: 'Authority remark',
      detail: 'Site visit scheduled',
    })
    await page.evaluate(() =>
      new BroadcastChannel('civic-feed').postMessage('refresh'),
    )
    await card.getByText('Site visit scheduled').waitFor()
    assert.equal(reads, 2)
    issue.status = 'awaiting'
    events.push(
      { id: 'work', status: 'in_progress', detail: 'Repair started' },
      proof,
      review,
    )
    await page.evaluate(() =>
      new BroadcastChannel('civic-feed').postMessage('refresh'),
    )
    await card.getByText('New surface laid').waitFor()
    await loaded(card.locator('img[alt="Resolution photograph"]'))
    assert.equal(reads, 3)
    await press(button('Confirm resolved'))
    await card
      .locator('[aria-current=step]')
      .getByText('Confirmed Resolved')
      .waitFor()
    await card.getByLabel('Citizen feedback').fill('Still unsafe')
    await press(button('Reopen complaint'))
    await card.locator('[aria-current=step]').getByText('Reopened').waitFor()
    const second = page.locator('#post-other')
    await press(button('View Progress', second))
    await second.getByText('New surface laid').waitFor()
    assert.equal(await button('Confirm resolved', second).count(), 0)
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      true,
    )
    await press(card.getByRole('link', { name: me.name }).last())
    await page.waitForURL('**/users/resident')
    await page.getByRole('navigation', { name: 'Profile sections' }).waitFor()
    await loaded(card.locator('img[src*="complaints/case/photo1"]'))
    for (const path of [
      'my-complaints',
      'profile',
      'explore?issue=CC-00001',
      'dashboard',
    ]) {
      await page.goto(base + path)
      await loaded(page.locator('main img[src*="complaints/case/photo1"]').first())
    }
    await page.reload()
    await loaded(card.locator('img[src*="complaints/case/photo1"]'))
    await press(button('Delete complaint'))
    await press(button('Cancel'))
    assert.equal(removed, false)
    await press(button('Delete complaint'))
    await press(button('Confirm delete'))
    await card.waitFor({ state: 'detached' })
    assert.equal(removed, true)
    state.issues = [issue, other]
    await page.goto(base + 'report')
    await page.locator('#report-title').fill('Broken crossing')
    await page.locator('#report-location').fill('Park Lane')
    await page.locator('#report-description').fill('The crossing needs repairs.')
    const files = [1, 2, 3, 4, 5].map(n => ({ name: n + '.jpg', mimeType: 'image/jpeg', buffer: photo }))
    const input = page.locator('#report-photos')
    await input.setInputFiles(files)
    await page.getByText(/Only four photos/).waitFor()
    assert.equal(await input.isDisabled(), true)
    await press(page.getByRole('button', { name: 'Remove 2.jpg' }))
    await input.setInputFiles(files[4])
    await press(page.getByRole('button', { name: 'Submit Report' }))
    await page.getByText('Report submitted successfully').waitFor({ timeout: 15000 })
    assert.equal(uploads.length, 4)
    assert.deepEqual(submittedKeys.map(k => k.alt), ['1.jpg', '3.jpg', '4.jpg', '5.jpg'])
    const previousImages = issue.images
    issue.images = submittedKeys.map(({ objectKey, alt }) => ({
      url: 'https://cf.test/' + objectKey,
      thumbnailUrl: 'https://cf.test/thumbnails/' + objectKey,
      alt,
    }))
    await page.goto(base + 'my-complaints')
    const gallery = card.locator('img[src*="thumbnails/complaints/1/"]')
    await loaded(gallery.last())
    assert.equal(await gallery.count(), 4)
    issue.images = previousImages
    state.staff = true
    state.authority = {
      departments: ['Roads'],
      directory: [],
      department: 'Roads',
      jurisdiction: 'Chennai',
    }
    issue.updates = [...events]
    other.updates = [proof, review]
    for (const path of [
      'municipal/dashboard',
      'municipal/complaints',
      'municipal/explore',
      'municipal/completed',
    ]) {
      await page.goto(base + path)
      assert.equal(await page.getByRole('button', {name: 'Delete complaint'}).count(), 0)
      await loaded(
        page
          .locator(
            path.endsWith('completed')
              ? 'main img[src*="complaints/other/photo2"]'
              : 'main img[src*="complaints/case/photo1"]',
          )
          .first(),
      )
      if (path.endsWith('completed'))
        await loaded(page.locator('img[alt="After repair"]'))
    }
    assert.deepEqual(errors, [])
    console.log(width, 'px passed', reads, 'progress reads')
    await page.close()
  }
} finally {
  await browser?.close()
  await server.close()
}
