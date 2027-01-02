// Run from frontend. Browser interactions use isolated API and S3 fixtures.
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

const photo = readFileSync('src/assets/pothole-mg-road.jpg')
const server = await createServer({ server: { host: '127.0.0.1', port: 0 } })
let browser
try {
  await server.listen()
  const base = server.resolvedUrls.local[0]
  browser = await chromium.launch({
    channel: process.env.CHROME_CHANNEL || 'chrome',
  })
  for (const width of [1360, 768, 360]) {
    const page = await browser.newPage({
      viewport: { width, height: 950 },
      hasTouch: width < 800,
    })
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.setDefaultTimeout(7000)
    const me = {
      id: 'owner',
      name: 'Ananya Rao',
      handle: 'ananya',
      locality: 'Velachery',
      city: 'Chennai',
      bio: 'Neighbourhood volunteer. I report road safety and drainage issues around Velachery.',
      joinedLabel: 'Joined 2026-04-10',
      following: 2,
      followers: 7,
    }
    const citizens = Array.from({ length: 24 }, (_, i) => ({
      ...me,
      id: 'user' + i,
      name: ['Rohit Das', 'Priya Sharma', 'Manoj Kumar'][i] ?? 'Neighbour ' + i,
      handle: 'neighbour' + i,
      bio: 'Community volunteer in Chennai.',
    }))
    const reactions = citizens.map((c, i) => ({
      user_id: c.id,
      created_at: new Date(Date.UTC(2026, 10, 29 - i)).toISOString(),
    }))
    const all = Array.from({ length: 11 }, (_, i) => ({
      id: 'case' + i,
      ticketCode: 'CC-' + String(12 + i).padStart(5, '0'),
      title:
        [
          'Deep pothole near school crossing',
          'Overflowing drain on Park Road',
          'Streetlight near the station',
        ][i] ?? 'Road damage ' + i,
      description:
        'A pothole has opened up at the school crossing and is difficult to see after rain. '.repeat(
          5,
        ),
      category: 'Roads & Potholes',
      department: 'Roads',
      priority: 'high',
      status: ['verified', 'resolved', 'in_progress'][i] ?? 'reported',
      locality: me.locality,
      authorName: me.name,
      authorHandle: me.handle,
      createdAtMs: Date.UTC(2026, 10, 27 - i),
      timeAgo: '2d ago',
      isMine: true,
      isPublic: true,
      affectedCount: [2, 24][i] ?? 0,
      comments: [],
      updates: [],
      shareCount: 0,
      imageUrl: 'https://cf.test/complaints/' + i + '.jpg',
      thumbnailUrl: 'https://cf.test/thumbnails/' + i + '.webp',
      recent:
        i === 0 ? reactions.slice(0, 2) : i === 1 ? reactions.slice(0, 3) : [],
    }))
    const other = {
      ...all[0],
      id: 'another',
      authorName: citizens[0].name,
      authorHandle: citizens[0].handle,
      isMine: false,
    }
    const state = {
      me,
      accounts: [me, ...citizens],
      followingHandles: citizens.slice(0, 2).map((p) => p.handle),
      issues: [all[0], other],
      staff: false,
      notifications: [],
      hasMore: true,
    }
    const calls = []
    const key = 'profiles/owner/avatar.jpg'
    await page.route('https://cf.test/**', (route) =>
      route.fulfill({ body: photo, contentType: 'image/jpeg' }),
    )
    await page.route('https://s3.test/**', (route) => {
      if (route.request().method() === 'PUT') calls.push('PUT')
      return route.fulfill({
        status: 200,
        headers: {
          'access-control-allow-origin': '*',
          'access-control-allow-methods': 'PUT, OPTIONS',
          'access-control-allow-headers': '*',
        },
      })
    })
    await page.route('**/api/**', (route) => {
      const req = route.request()
      const { pathname, searchParams } = new URL(req.url())
      const path = pathname.slice(5)
      calls.push(path)
      const body = req.postDataJSON()
      const ok = (json) => route.fulfill({ json })
      if (path === 'state') {
        const ids = searchParams.get('report_ids')
        return ok(
          ids
            ? { me, issues: all.filter((i) => ids.split(',').includes(i.id)) }
            : state,
        )
      }
      if (path === 'profiles/owner/reports') return ok(all)
      if (path === 'profiles/user1/reports') return ok([])
      if (path === 'profile/affected/search') return ok(['case1'])
      if (path.startsWith('profile/affected/')) {
        const offset = Number(searchParams.get('offset'))
        const items = path.endsWith('case1') ? reactions : reactions.slice(0, 2)
        return ok({
          items: items.slice(offset, offset + 20),
          hasMore: items.length > offset + 20,
        })
      }
      if (path.endsWith('progress'))
        return ok({
          status: 'verified',
          department: 'Roads',
          updates: [{ id: '1', status: 'reported', detail: 'Received' }],
        })
      if (path.startsWith('follow/')) {
        const h = path.split('/')[1]
        state.followingHandles = state.followingHandles.includes(h)
          ? state.followingHandles.filter((v) => v !== h)
          : [...state.followingHandles, h]
        me.following = state.followingHandles.length
        return ok({ ok: true })
      }
      if (path === 'media/config')
        return ok({ s3Configured: true, allowedTypes: ['image/jpeg'] })
      if (path === 'media/presign' && body.kind === 'profile')
        return ok({
          url: 'https://s3.test/' + key,
          headers: { 'Content-Type': 'image/jpeg' },
          objectKey: key,
          method: 'PUT',
        })
      if (path === 'media/complete' && body.objectKey === key)
        return ok({
          objectKey: key,
          thumbnailKey: 'thumbnails/profiles/owner/avatar.webp',
        })
      if (
        path === 'profile' &&
        body.avatarKey === key &&
        body.avatarThumbnailKey &&
        !body.avatar
      ) {
        Object.assign(me, {
          name: body.name,
          bio: body.bio,
          locality: body.locality,
          avatar: 'https://cf.test/' + body.avatarThumbnailKey,
        })
        return ok({ ok: true })
      }
      errors.push('Unexpected ' + path)
      return route.abort()
    })
    const main = page.locator('main')
    const button = (name) => main.getByRole('button', { name, exact: true })
    const tab = (name) => main.getByRole('link', { name, exact: true }).click()
    async function inspect(tag) {
      await page.evaluate(() => document.fonts.ready)
      await page.waitForTimeout(300)
      assert.ok(
        await main.evaluate((m) => m.scrollWidth <= m.clientWidth + 1),
        'overflow on ' + tag + ' ' + width,
      )
      if (process.env.PROFILE_PREVIEW)
        await page.screenshot({
          path: join(tmpdir(), 'profile-' + tag + width + '.png'),
        })
    }
    await page.goto(base + 'profile')
    await main.locator('article').nth(7).waitFor()
    assert.deepEqual(await main.locator('dd').allTextContents(), [
      '11',
      '10',
      '1',
      '26',
      '2',
    ])
    assert.equal(await main.locator('article').count(), 8)
    await inspect('reports')
    await button('Show more').click()
    await main.locator('#post-case10').waitFor()
    await button('Resolved').click()
    await main.locator('#post-case1').waitFor()
    assert.equal(await main.locator('article').count(), 1)
    await button('In Progress').click()
    await main.locator('#post-case2').waitFor()
    await button('Pending').click()
    await main.getByLabel('Sort complaints').selectOption('Oldest')
    await main.locator('article').first().getByText('Road damage 10').waitFor()
    await button('All').click()
    await main.getByLabel('Sort complaints').selectOption('Most affected')
    await main.locator('article').first().getByText(all[1].title).waitFor()
    const card = main.locator('#post-case0')
    await card.locator('h3').click()
    assert.equal(page.url(), base + 'profile')
    await card.getByText('Read More').click()
    await card.getByText('Read Less').click()
    await card.getByText('View Progress').click()
    await card.getByText('Received').waitFor()
    await card.getByText('Hide Progress').click()
    await card.getByText('View Complaint Details').click()
    await card.getByText('Complaint ID:').waitFor()
    await tab('Affected By')
    const groups = main.locator('article')
    await groups.nth(1).waitFor()
    await groups.first().getByText('24 citizens affected').waitFor()
    assert.equal(await groups.count(), 2)
    assert.equal(
      calls.filter((v) => v.startsWith('profile/affected/')).length,
      0,
    )
    await inspect('affected')
    await button('View Affected Citizens').first().click()
    await groups.first().getByRole('listitem').nth(19).waitFor()
    await button('Show more').click()
    await groups.first().getByRole('listitem').nth(23).waitFor()
    await button('Hide Affected Citizens').click()
    await main.getByRole('searchbox').fill('Neighbour 21')
    await groups.nth(1).waitFor({ state: 'detached' })
    await groups.first().getByText('24 citizens affected').waitFor()
    assert.equal(await groups.count(), 1)
    await main.getByRole('searchbox').fill('CC-00012')
    await groups.first().getByText(all[0].title).waitFor()
    await tab('Following')
    await main.getByRole('searchbox', { name: 'Search people you follow' }).fill('Rohit')
    await inspect('following')
    assert.equal(await main.locator('article').count(), 0)
    await button('Unfollow').click()
    await main.getByText(/Nobody you follow/).waitFor()
    await main.getByRole('searchbox').fill('')
    await main.getByText('View Profile').click()
    await main.getByRole('heading', { name: 'Priya Sharma', exact: true }).waitFor()
    await button('Follow').or(button('Unfollow')).waitFor()
    assert.equal(await button('Edit Profile').count(), 0)
    assert.equal(await button('View Complaint Details').count(), 0)
    await page.goto(base + 'profile')
    await button('Edit Profile').click()
    await main.getByLabel('Full name').fill('Ananya R.')
    await main.getByLabel('Biography').fill('Community advocate')
    await main.getByLabel('Locality', { exact: true }).fill('Park Road')
    await main
      .locator('input[type=file]')
      .setInputFiles('src/assets/pothole-mg-road.jpg')
    await button('Save changes').click()
    await main.getByText('Profile saved.').waitFor()
    assert.equal(calls.filter((c) => c === 'PUT').length, 1)
    await page.reload()
    await main.getByText('Community advocate').waitFor()
    await main
      .locator('img[src^="https://cf.test/thumbnails/profiles/"]')
      .first()
      .waitFor()
    assert.deepEqual(errors, [])
    console.log('Profile checks passed at', width)
    await page.close()
  }
} finally {
  await browser?.close()
  await server.close()
}
