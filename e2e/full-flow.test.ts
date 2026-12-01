/**
 * Task 17.2 — the judge flow end to end, against the production build (see playwright.config.ts).
 * Requirements: 1.1, 2.7, 4.3, 5.4, 5.6, 6.1, 6.4, 6.5, 7.5, 8.12, 9.1, 9.2.
 */
import { expect, test, type Page } from '@playwright/test'

const NUMBER = /^012-\d{4}-\d{4}$/
const GHOST = '012-1997-1031'

async function powerOn(page: Page): Promise<string> {
  await page.locator('#power').click()
  await expect(page.locator('#live-panel')).toBeVisible()
  await expect(page.locator('#my-number')).toHaveText(NUMBER)
  return (await page.locator('#my-number').textContent())!.trim()
}

async function typeOnKeypad(page: Page, digits: string): Promise<void> {
  for (const d of digits) await page.locator(`#keypad [data-key="${d}"]`).click()
  await expect(page.locator('#message')).toHaveText(digits)
}

test('judge flow: number, ghost page, second pager, 8282, decode', async ({ page, context }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))

  await page.goto('/')
  await expect(page.locator('#lcd-sub')).toHaveText('POWER OFF')

  // (1) a number on the first visit, no signup (1.1)
  const first = await powerOn(page)

  // (2) the ghost from 1997 pages within 5 s (5.6)
  const ghostPage = page.locator('#inbox li.page.from-ghost')
  await expect(ghostPage).toHaveCount(1, { timeout: 5_000 })
  await expect(ghostPage.locator('.page-payload')).toHaveText('8282*1004')
  await expect(ghostPage).toContainText(GHOST)

  // (3) "Open a second pager" opens ?slot=2 with the first number in its address book (6.1)
  const [second] = await Promise.all([context.waitForEvent('page'), page.locator('#second-pager').click()])
  await second.waitForLoadState()
  expect(new URL(second.url()).searchParams.get('slot')).toBe('2')
  const secondNumber = await powerOn(second)
  expect(secondNumber).not.toBe(first)
  await expect(second.locator('#to')).toHaveValue(first)

  // (4) slot 2 pages 8282; slot 1 receives it live with the backlight on (2.x, 3.3, 6.4)
  await typeOnKeypad(second, '8282')
  await second.locator('#send').click()
  await expect(second.locator('#form-status')).toContainText(`Paged ${first}`)

  const received = page.locator('#inbox li.page').first()
  await expect(received.locator('.page-payload')).toHaveText('8282') // exactly the digits sent
  await expect(received).toContainText(secondNumber)
  await expect(page.locator('#lcd')).toHaveClass(/backlight/)

  // (8) screen readers hear the new page (6.5)
  await expect(page.locator('#announcer')).toContainText(`New page from ${secondNumber}`)

  // (5) tapping the 8282 chip opens the sourced codebook entry (4.3)
  await received.locator('.chip').first().click()
  const sheet = page.locator('#entry-sheet')
  await expect(sheet).toHaveJSProperty('open', true)
  await expect(sheet).toContainText('빨리빨리')
  await expect(sheet).toContainText('Hurry')
  expect(await sheet.locator('a[href^="http"]').count()).toBeGreaterThan(0)
  await page.keyboard.press('Escape')
  await expect(sheet).toHaveJSProperty('open', false)

  expect(errors).toEqual([])
})

test('vanity number: free → yours, taken → clear error (1.5–1.7)', async ({ page, browser }, testInfo) => {
  // Each project (desktop/mobile) shares one server, so use a different number per project.
  const digits = testInfo.project.name === 'mobile' ? '50508283' : '50508282'
  const pretty = `012-${digits.slice(0, 4)}-${digits.slice(4)}`
  await page.goto('/')
  await page.locator('.vanity summary').click()
  await page.locator('#vanity').fill(`${digits.slice(0, 4)}-${digits.slice(4)}`)
  expect(await powerOn(page)).toBe(pretty)

  const other = await browser.newPage()
  await other.goto(page.url())
  await other.locator('.vanity summary').click()
  await other.locator('#vanity').fill(digits)
  await other.locator('#power').click()
  await expect(other.locator('.power-hint')).toContainText('That number is taken')
  await expect(other.locator('#live-panel')).toBeHidden()
  await other.close()
})

test('reload: the pager stays yours, POWER reconnects to the same number (5.4, 5.6, 5.12)', async ({ page }) => {
  await page.goto('/')
  const number = await powerOn(page)
  await page.reload()
  // Off again after a reload (no socket or audio before POWER), but it says which pager comes back.
  await expect(page.locator('#power-panel')).toBeVisible()
  await expect(page.locator('#live-panel')).toBeHidden()
  await expect(page.locator('.power-hint')).toContainText(number)
  await expect(page.locator('.vanity')).toBeHidden()
  expect(await powerOn(page)).toBe(number)
  // The ghost welcome is delivered exactly once, live or from the inbox.
  await expect(page.locator('#inbox li.page.from-ghost')).toHaveCount(1, { timeout: 5_000 })
})

test('caching: HTML is no-cache + no-transform (no edge script injection), hashed assets immutable', async ({ page, request }) => {
  const html = await request.get('/')
  expect(html.headers()['cache-control']).toBe('no-cache, no-transform')
  const deep = await request.get('/some/deep/link', { headers: { accept: 'text/html' } })
  expect(deep.status()).toBe(200)
  expect(deep.headers()['cache-control']).toBe('no-cache, no-transform')
  await page.goto('/')
  const src = await page.locator('script[type="module"]').getAttribute('src')
  const js = await request.get(src!)
  expect(js.headers()['cache-control']).toContain('immutable')
})

test('paging an unknown number shows an error (2.7)', async ({ page }) => {
  await page.goto('/')
  await powerOn(page)
  await page.locator('#to').fill('012-0000-0001')
  await typeOnKeypad(page, '1004')
  await page.locator('#send').click()
  await expect(page.locator('#form-status')).toContainText('No pager answers at 012-0000-0001')
})

test('keypad works from the keyboard (9.1, 9.2)', async ({ page }) => {
  await page.goto('/')
  await powerOn(page)
  // Physical keys
  await page.locator('#to').fill(GHOST)
  await page.locator('#keypad [data-key="1"]').focus()
  await page.keyboard.press('Enter') // activates the focused "1" key
  await page.keyboard.press('Tab') // "2"
  await page.keyboard.press('Space')
  await expect(page.locator('#message')).toHaveText('12')
  await page.locator('body').click({ position: { x: 2, y: 2 } })
  await page.keyboard.type('04')
  await expect(page.locator('#message')).toHaveText('1204')
})

test('destroying the pager returns to the power-off state (8.12)', async ({ page }) => {
  await page.goto('/')
  await powerOn(page)
  page.once('dialog', (d) => void d.accept())
  await page.locator('#destroy').click()
  await expect(page.locator('#power-panel')).toBeVisible()
  await expect(page.locator('#live-panel')).toBeHidden()
  await expect(page.locator('#lcd-sub')).toHaveText('PAGER DESTROYED')
  // A fresh POWER issues a new number.
  await powerOn(page)
})

test('PWA: manifest, service worker, offline app shell (7.x, 7.5)', async ({ page, context }) => {
  await page.goto('/')
  const manifest = await page.evaluate(async () => {
    const href = document.querySelector('link[rel="manifest"]')!.getAttribute('href')!
    return (await fetch(href)).json()
  })
  expect(manifest.display).toBe('standalone')
  expect(manifest.icons.some((i: { sizes: string }) => i.sizes === '512x512')).toBe(true)

  const scope = await page.evaluate(async () => (await navigator.serviceWorker.ready).scope)
  expect(new URL(scope).pathname).toBe('/')
  // Let the worker finish precaching, then reload without a network.
  await page.reload()
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)
  await context.setOffline(true)
  await page.reload()
  await expect(page.locator('#power')).toBeVisible()
  await expect(page.locator('h1')).toContainText('Ghost')
  await context.setOffline(false)
})
