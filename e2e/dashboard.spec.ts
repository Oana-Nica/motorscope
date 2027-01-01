import { test, expect, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'

async function enter(page: Page, role = 'engineer') {
  await page.goto('/')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await page.getByText('Demo ' + role, { exact: false }).first().click()
  await expect(page.getByRole('table', { name: 'Motor readings' })).toBeVisible()
  await expect(page.locator('.live-status')).toHaveText('Live')
}

test('compare two motors and change the common measurement', async ({ page }) => {
  await enter(page)
  await page.getByLabel('Color theme').selectOption('dark')
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  const boxes = page.getByRole('checkbox', { name: /^Compare / })
  await boxes.first().check()
  await page.getByRole('button', { name: 'Next', exact: true }).click()
  await expect(page.getByText('Page 2 of 24')).toBeVisible()
  await expect(page.locator('.table-scroll')).toHaveAttribute('aria-busy', 'false')
  await boxes.first().check()
  const compare = page.getByRole('link', { name: 'Compare motors' })
  await expect(compare).toBeVisible()
  await compare.click()
  await expect(page.locator('.comparison .reading')).toHaveCount(2)
  await page.getByLabel('Measurement', { exact: true }).selectOption('power')
  await expect(page.locator('figcaption')).toContainText('Active power')
  await expect(page.locator('.recharts-line-curve')).toHaveCount(2)
  await page.getByRole('button', { name: 'Fullscreen', exact: true }).click()
  await expect(page.getByText('Exit fullscreen')).toBeVisible()
  await page.getByText('Exit fullscreen').click()
})

test('CSV exports all matching motors and respects operator access', async ({ page }) => {
  await enter(page, 'operator')
  await page.getByRole('searchbox').fill('WW-')
  await expect(page).toHaveURL(/q=WW-/)
  const pending = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export CSV' }).click()
  const download = await pending
  const rows = (await readFile(await download.path(), 'utf8')).trim().split(/\r?\n/).slice(1)
  expect(rows).toHaveLength(100)
  expect(rows.every(row => row.startsWith('"WW-') && row.includes('Eastfield wastewater works'))).toBe(true)
  await page.goto('/compare/2/1')
  await expect(page.getByText('You do not have access')).toBeVisible()
  await page.goto('/maintenance')
  await expect(page.getByText('You do not have access')).toBeVisible()
})

test('mobile layout and optional columns', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await enter(page)
  await page.getByText('Columns', { exact: true }).click()
  await page.getByLabel('Vibration', { exact: true }).uncheck()
  await expect(page.getByRole('columnheader', { name: /Vibration/ })).toHaveCount(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0)
})

test('measure built dashboard rendering on this machine', async ({ page }) => {
  await enter(page)
  await page.reload()
  await expect(page.locator('.motor-list tbody tr')).toHaveCount(25)
  const fleetMs = await page.evaluate(() => Math.round(performance.now()))
  await page.goto('/equipment/1?metrics=temperature&range=15m')
  await expect(page.locator('.recharts-line-curve')).toHaveCount(1)
  const start = await page.evaluate(() => performance.now())
  await page.getByRole('button', { name: '100,000 samples' }).click()
  await expect(page.getByText(/100,000 samples per metric, drawn as 800/)).toBeVisible()
  const chartMs = Math.round(await page.evaluate(() => new Promise<number>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve(performance.now()))))) - start)
  console.log({ fleetMs, chartMs })
})

test('after an outage, REST failures prevent premature Live', async ({ page, browser }) => {
  const observer = await browser.newPage({ baseURL: 'http://127.0.0.1:4193' })
  await enter(observer, 'operator')
  await enter(page)
  await page.goto('/equipment/1')
  await expect(page.locator('.live-status')).toHaveText('Live')
  await expect(page.locator('.sensor').first()).toBeVisible()
  const url = '**/api/equipment/1'
  await page.route(url, route => route.fulfill({ status: 503, json: { error: 'Unavailable' } }))
  await page.locator('.demo-menu summary').click()
  await page.getByText('Drop connection for 8 s').click()
  await expect(page.locator('.live-status')).toHaveText('Reconnecting')
  await expect(page.locator('.connection-banner')).toContainText('last readings')
  await expect(page.locator('.drive .spin')).toHaveCSS('animation-name', 'none')
  await expect(page.locator('.live-status')).toHaveText('Degraded', { timeout: 35_000 })
  await expect(page.locator('.connection-banner')).toContainText('Retrying automatically')
  await expect(observer.locator('.live-status')).toHaveText('Live')
  await observer.locator('.demo-menu summary').click()
  await expect(observer.locator('.diagnostics dt:text-is("Connection losses") + dd')).toHaveText('0')
  await observer.close()
  await page.unroute(url)
  await expect(page.locator('.live-status')).toHaveText('Live', { timeout: 15_000 })
  await expect(page.locator('.connection-banner')).toHaveCount(0)
})

test('sorting and filter changes do not expose the previous page for selection', async ({ page }) => {
  await enter(page)
  await page.route('**/api/equipment?*', async route => {
    await new Promise(resolve => setTimeout(resolve, 350))
    await route.continue()
  })
  await page.getByRole('button', { name: /Winding/ }).click()
  await expect(page.locator('.table-scroll')).toHaveAttribute('inert', '')
  await expect(page.locator('.table-scroll')).toHaveAttribute('aria-busy', 'false')
  await expect(page.getByRole('columnheader', { name: /Winding/ })).toHaveAttribute('aria-sort', 'descending')
})

test('an engineer can export a filtered subset across pages', async ({ page }) => {
  await enter(page)
  await page.getByRole('combobox', { name: 'Site', exact: true }).selectOption('Harbour refinery')
  await expect(page.locator('.result-count')).toHaveText('100')
  const pending = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export CSV' }).click()
  const file = await pending
  const rows = (await readFile(await file.path(), 'utf8')).trim().split(/\r?\n/).slice(1)
  expect(rows).toHaveLength(100)
  expect(rows.every(row => row.includes('Harbour refinery'))).toBe(true)
})

test('motor motion follows telemetry and the viewer can pause it across reloads', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await enter(page)
  await page.getByRole('button', { name: /Running/i }).click()
  const shaft = page.locator('.motor-art .spin').first()
  await expect(shaft).toHaveCSS('animation-name', 'rotate-part')
  await page.getByRole('button', { name: 'Pause animations' }).click()
  await expect(shaft).toHaveCSS('animation-name', 'none')
  await page.reload()
  await expect(shaft).toHaveCSS('animation-name', 'none')
  await page.getByRole('button', { name: 'Resume animations' }).click()
  await expect(shaft).toHaveCSS('animation-name', 'rotate-part')
  await page.getByRole('button', { name: /Stopped/i }).click()
  await expect(page.locator('.preview .status-chip')).toContainText('Stopped')
  await expect(shaft).toHaveCSS('animation-name', 'none')
  await page.goto('/equipment/1')
  await expect(page.locator('.drive .spin')).toHaveCSS('animation-name', 'rotate-part')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(page.locator('.drive .spin')).toHaveCSS('animation-name', 'none')
  await expect(page.locator('.motion-toggle')).toBeHidden()
})

test('new live readings leave the plotted history visible', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await enter(page)
  await page.goto('/equipment/1')
  const curve = page.locator('.chart-space .recharts-line-curve').first()
  await expect(curve).toBeVisible()
  await expect(curve).toHaveCSS('clip-path', 'inset(0%)')
  const initial = await curve.getAttribute('d')
  await expect.poll(() => curve.getAttribute('d')).not.toBe(initial)
  await expect(curve).toHaveCSS('animation-name', 'none')
  await expect(curve).toHaveCSS('clip-path', 'inset(0%)')
})

test('the whole drive train fits a phone and supports keyboard selection', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await enter(page)
  await page.goto('/equipment/1')
  const diagram = page.getByRole('group', { name: 'Drive train' })
  await expect(diagram.getByRole('button')).toHaveCount(4)
  expect(await diagram.evaluate(el => el.scrollWidth <= el.clientWidth && el.getBoundingClientRect().right <= innerWidth)).toBe(true)
  const stator = diagram.getByRole('button', { name: /Stator/ })
  await stator.focus()
  await stator.press('Enter')
  await expect(stator).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('checkbox', { name: 'Current unbalance' })).toBeChecked()
  await expect(page.getByRole('checkbox', { name: 'Winding temperature' })).toBeChecked()
})

test('energy markers follow the selected period and can be switched off independently', async ({ page }) => {
  await enter(page)
  await page.getByRole('link', { name: 'Energy' }).click()
  const peak = page.getByRole('button', { name: /^Peak .*kW/ })
  const mean = page.getByRole('button', { name: /^Average .*kW/ })
  await expect(peak).toBeVisible()
  await expect(page.locator('.peak-dot').first()).toBeVisible()
  await mean.click()
  await expect(page.locator('.mean-line')).toHaveCount(0)
  await page.getByRole('button', { name: 'Last 7 days' }).click()
  await expect(page).toHaveURL(/hours=168/)
  await expect(mean).toHaveAttribute('aria-pressed', 'false')
  await mean.click()
  await expect(page.locator('.mean-line').first()).toBeAttached()
  await peak.click()
  await expect(page.locator('.peak-dot')).toHaveCount(0)
})

test('narrow tables have accessible scroll controls and keep motor names visible', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 740 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await enter(page)
  const box = page.locator('.table-scroll')
  const motor = page.locator('.motor-list tbody td').first()
  const left = page.getByRole('button', { name: 'Scroll columns left' })
  const right = page.getByRole('button', { name: 'Scroll columns right' })
  await expect(left).toBeDisabled()
  const x = await motor.evaluate(el => el.getBoundingClientRect().x)
  await right.click()
  await expect.poll(() => box.evaluate(el => el.scrollLeft)).toBeGreaterThan(50)
  await expect(left).toBeEnabled()
  expect(await motor.evaluate(el => el.getBoundingClientRect().x)).toBeCloseTo(x)
  await left.click()
  await expect(left).toBeDisabled()
  await page.setViewportSize({ width: 1440, height: 900 })
  await expect(right).toBeHidden()
})

test('switching themes respects the motion preference without losing filters', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'no-preference' })
  await enter(page)
  await page.getByRole('button', { name: /Running/i }).click()
  await expect(page.locator('.preview .status-chip')).toContainText('Running')
  const url = page.url()
  const theme = page.getByLabel('Color theme')
  await theme.selectOption('dark')
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'dark')
  await page.getByRole('button', { name: 'Pause animations' }).click()
  await page.evaluate(() => document.documentElement.style.removeProperty('--theme-origin'))
  await theme.selectOption('light')
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'light')
  expect(await page.evaluate(() => document.documentElement.style.getPropertyValue('--theme-origin'))).toBe('')
  await expect(page).toHaveURL(url)
})

test('a failed acknowledgement keeps the other pending alert intact', async ({ page }) => {
  let refresh!: () => void
  await page.routeWebSocket('**/ws', socket => {
    socket.connectToServer()
    refresh = () => socket.send(JSON.stringify({ type: 'alerts-changed' }))
  })
  const alerts = [1, 2].map(id => ({
    id, equipmentId: id, equipmentName: 'Test-' + id, site: 'Harbour refinery',
    metric: 'temperature', severity: 'warning', value: 115, occurredAt: Date.now(), status: 'active',
  }))
  let release!: () => void
  const saving = new Promise<void>(resolve => { release = resolve })
  await page.route('**/api/alerts', route => route.fulfill({ json: alerts }))
  await page.route('**/api/alerts/1/acknowledge', async route => {
    await saving
    alerts[0]!.status = 'acknowledged'
    await route.fulfill({ json: alerts[0] })
  })
  await page.route('**/api/alerts/2/acknowledge', route =>
    route.fulfill({ status: 503, json: { error: 'Try again' } }))
  await enter(page)
  await page.getByRole('link', { name: 'Alerts' }).click()
  const first = page.getByRole('row').filter({ hasText: 'Test-1' })
  const second = page.getByRole('row').filter({ hasText: 'Test-2' })
  await first.getByRole('button').click()
  try {
    await expect(first).toContainText('Saving')
    // Refresh the list while the first mutation is in flight.
    alerts[1]!.value = 116
    refresh()
    await expect(second).toContainText('116 °C')
    await expect(first.locator('.alert-state')).toHaveAttribute('data-progress', 'acknowledged')
    await second.getByRole('button').click()
    await expect(page.getByRole('alert')).toContainText('Try again')
    await expect(first.locator('.alert-state')).toHaveAttribute('data-progress', 'acknowledged')
    await expect(second.locator('.alert-state')).toHaveAttribute('data-progress', 'active')
  } finally {
    release()
  }
  await expect(first).not.toContainText('Saving')
  await expect(first.locator('.alert-state')).toHaveAttribute('data-progress', 'acknowledged')
  await expect(second.getByRole('button')).toBeEnabled()
})

test('drag zoom previews a duration, cancels with Escape and works backwards', async ({ page }) => {
  await enter(page)
  await page.goto('/equipment/1?metrics=temperature&range=15m')
  const chart = page.locator('.chart-space').first()
  await expect(page.locator('.recharts-line-curve').first()).toBeVisible()
  await chart.scrollIntoViewIfNeeded()
  const rect = (await chart.boundingBox())!
  const moveTo = (fraction: number) => page.mouse.move(rect.x + rect.width * fraction, rect.y + rect.height * .5, { steps: 6 })
  await moveTo(.2)
  await page.mouse.down()
  await expect(page.locator('.zoom-hint')).toContainText('at least 10 s')
  await moveTo(.75)
  await expect(page.locator('.zoom-hint')).toContainText('Release to zoom')
  await page.keyboard.press('Escape')
  await page.mouse.up()
  await expect(page.locator('.zoom-hint')).toHaveCount(0)
  await expect(page).toHaveURL(/range=15m/)
  await moveTo(.75)
  await page.mouse.down()
  await moveTo(.2)
  await page.mouse.up()
  await expect(page.getByRole('button', { name: 'Return to last 15 min' })).toBeVisible()
  const query = new URL(page.url()).searchParams
  expect(Number(query.get('to')) - Number(query.get('from'))).toBeGreaterThan(10_000)
})

test('comparison can emphasise either motor without removing the other curve', async ({ page }) => {
  await enter(page)
  await page.goto('/compare/1/2?metric=speed')
  await expect(page.locator('.reading-gap strong')).toContainText('RPM')
  const keys = page.getByRole('button', { name: /^Highlight / })
  await keys.first().click()
  await expect(page.locator('.recharts-line.series-1')).toHaveCSS('opacity', '0.22')
  await keys.last().click()
  await expect(page.locator('.recharts-line.series-0')).toHaveCSS('opacity', '0.22')
  await keys.last().click()
  await expect(page.locator('.recharts-line.series-0')).toHaveCSS('opacity', '1')
})

test('the demo menu shows measured batch delays and returns focus on Escape', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 })
  await enter(page)
  const trigger = page.locator('.demo-menu summary')
  await trigger.click()
  const delays = page.locator('.latency-bars')
  await expect(delays).toBeVisible()
  await expect(page.locator('.diagnostics dd').first()).toHaveText(/\d+ ms/)
  const panel = (await page.locator('.demo-menu .panel').boundingBox())!
  expect(panel.x).toBeGreaterThanOrEqual(0)
  expect(panel.x + panel.width).toBeLessThanOrEqual(320)
  await page.keyboard.press('Escape')
  await expect(delays).toBeHidden()
  await expect(trigger).toBeFocused()
})

test('keyboard preview follows table order and Escape returns to the current row', async ({ page }) => {
  await enter(page)
  const previews = page.locator('.preview-button')
  await previews.first().click()
  await page.keyboard.press('ArrowRight')
  await expect(previews.nth(1)).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Previous motor' }).click()
  await page.keyboard.press('ArrowLeft')
  await expect(previews.last()).toHaveAttribute('aria-pressed', 'true')
  await page.keyboard.press('Escape')
  await expect(page.locator('.preview')).toHaveCount(0)
  await expect(previews.last()).toBeFocused()
})

test('a maintenance forecast opens in place and Escape restores the table focus', async ({ page }) => {
  await enter(page)
  await page.getByRole('link', { name: 'Maintenance' }).click()
  const trigger = page.locator('.forecast-trigger').first()
  await trigger.click()
  const dialog = page.getByRole('dialog', { name: 'Maintenance forecast' })
  await expect(dialog).toBeVisible()
  await expect(dialog.locator('.risk-meter')).toContainText('%')
  await expect(dialog.getByRole('heading', { name: 'Recommended actions' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(trigger).toBeFocused()
  await trigger.click()
  await dialog.getByRole('link', { name: 'Inspect motor trends' }).click()
  await expect(page).toHaveURL(/equipment\/\d+\?range=24h&metrics=/)
})

test('a slow role callback has visible progress and preserves the destination', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  let release!: () => void
  const waiting = new Promise<void>(resolve => { release = resolve })
  await page.route('**/oidc/token', async route => {
    await waiting
    await route.continue()
  })
  await page.goto('/energy')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await page.getByText('Demo engineer').first().click()
  try {
    await expect(page.getByRole('status')).toContainText('Completing sign-in')
    expect(await page.evaluate(() => document.getAnimations().length)).toBe(0)
  } finally {
    release()
  }
  await expect(page.getByRole('heading', { name: 'Energy', exact: true })).toBeVisible()
})

test('signed-out visits skip dashboard data and switching roles clears previous results', async ({ page }) => {
  const requests: string[] = []
  page.on('request', request => requests.push(new URL(request.url()).pathname))
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible()
  expect(requests.filter(path => path.includes('/Dashboard-') || path.includes('/ExpandChart-') || path.startsWith('/api/'))).toEqual([])
  await enter(page)
  await expect(page.locator('.result-count')).toHaveText('600')
  await page.getByRole('button', { name: /Sign out/ }).click()
  await expect(page.locator('.motor-list')).toHaveCount(0)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await page.getByText('Demo operator').first().click()
  await expect(page.locator('.result-count')).toHaveText('100')
  await expect(page.getByRole('link', { name: 'Maintenance' })).toHaveCount(0)
})

test('a delayed page change shows progress and transfers focus only after navigation', async ({ page }) => {
  await enter(page)
  await page.keyboard.press('Tab')
  const skip = page.getByRole('link', { name: 'Skip to dashboard' })
  await expect(skip).toBeFocused()
  await skip.press('Enter')
  await expect(page.getByRole('main')).toBeFocused()
  let release!: () => void
  const waiting = new Promise<void>(resolve => { release = resolve })
  await page.route('**/assets/EnergyPage-*.js', async route => {
    await waiting
    await route.continue()
  })
  await page.getByRole('link', { name: 'Energy' }).click()
  try {
    await expect(page.getByRole('progressbar', { name: 'Loading page' })).toBeVisible()
    await expect(page.getByRole('main')).toHaveAttribute('aria-busy', 'true')
  } finally {
    release()
  }
  await expect(page.getByRole('heading', { name: 'Energy', exact: true })).toBeVisible()
  await expect(page.getByRole('progressbar')).toHaveCount(0)
  await expect(page.getByRole('main')).toBeFocused()
  const range = page.getByRole('button', { name: 'Last 7 days' })
  await range.click()
  await expect(range).toBeFocused()
})

test('all nine sensor columns support saved layouts and server sorting', async ({ page }) => {
  await enter(page)
  const menu = page.locator('.column-menu summary')
  await menu.click()
  await page.getByRole('button', { name: 'Show all' }).click()
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Compact' }).click()
  await page.reload()
  await expect(page.getByRole('button', { name: 'Compact' })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.motor-list th')).toHaveCount(13)
  const speed = page.getByRole('columnheader', { name: /Speed/ })
  await speed.getByRole('button').click()
  await expect(speed).toHaveAttribute('aria-sort', 'descending')
  await expect(page.locator('.table-scroll')).toHaveAttribute('aria-busy', 'false')
  await menu.click()
  await page.getByRole('button', { name: 'Reset columns' }).click()
  await expect(speed).toHaveCount(0)
  await expect(page.locator('.motor-list th')).toHaveCount(9)
  await expect(page.getByRole('columnheader', { name: /Status/ })).toHaveAttribute('aria-sort', 'ascending')
})

test('dual axes keep units and line selection when the chart narrows', async ({ page }) => {
  await enter(page)
  await page.goto('/equipment/1?metrics=voltage,temperature')
  const chart = page.locator('figure').first()
  await expect(chart.locator('.recharts-label')).toHaveText(['Voltage (V)', 'Winding temperature (°C)'])
  const voltage = chart.getByRole('button', { name: /^Highlight Voltage/ })
  await voltage.press('Space')
  await expect(chart.locator('.series-1')).toHaveCSS('opacity', '0.22')
  await page.setViewportSize({ width: 320, height: 740 })
  await expect(voltage).toHaveAccessibleName('Highlight Voltage (V), Left axis')
  await expect(voltage).toHaveAttribute('aria-pressed', 'true')
  const temperature = chart.getByRole('button', { name: 'Highlight Winding temperature (°C), Right axis' })
  await temperature.click()
  await expect(chart.locator('.series-0')).toHaveCSS('opacity', '0.22')
  await temperature.click()
  await expect(chart.locator('.series-0')).toHaveCSS('opacity', '1')
  await page.getByText('Separate voltage and temperature').click()
  await expect(page.locator('figure')).toHaveCount(2)
  await page.getByText('Combine voltage and temperature').click()
  await expect(chart.locator('.recharts-line-curve')).toHaveCount(2)
  await page.getByText('Summary table for this range').click()
  const summary = page.getByRole('table', { name: 'Trend summary' })
  await expect(summary.getByRole('row')).toHaveCount(3)
  await page.getByRole('button', { name: 'Scroll columns right' }).click()
  await expect.poll(() => summary.evaluate(table => table.parentElement!.scrollLeft)).toBeGreaterThan(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0)
})

test('an alert opens its timestamp on the correct chart and clears on return to live data', async ({ page }) => {
  const occurredAt = Math.floor(Date.now() / 1000) * 1000 - 420_000
  const alert = {
    id: 5, equipmentId: 1, equipmentName: 'Test-1', site: 'Harbour refinery',
    metric: 'temperature', severity: 'warning', value: 115, occurredAt, status: 'resolved',
  }
  await page.route('**/api/alerts', route => route.fulfill({ json: [alert] }))
  await page.setViewportSize({ width: 360, height: 800 })
  await enter(page)
  await page.getByRole('link', { name: 'Alerts' }).click()
  await page.getByRole('link', { name: /115 °C/ }).click()
  const chart = page.locator('figure[data-alert="5"]')
  await expect(chart).toBeFocused()
  await expect(chart).toBeInViewport({ ratio: .9 })
  await expect(chart).toContainText('Winding temperature 115.0 °C')
  await expect(chart).toContainText('Warning ≥ 110 °C')
  await expect(chart.locator('.alert-marker line')).toHaveAttribute('x', String(occurredAt))
  const url = new URL(page.url())
  await page.getByText('Return to last 15 min').click()
  await expect(page.locator('.marked-alert')).toHaveCount(0)
  await expect(page).not.toHaveURL(/alert=/)
  // A simulator restart can reuse the same ID for a different alert.
  url.searchParams.set('alert', '5-' + (occurredAt - 1_000))
  await page.goto(url.href)
  await expect(page.locator('.recharts-line-curve')).toHaveCount(1)
  await expect(page.locator('.alert-marker')).toHaveCount(0)
})

test('paged tables expose older alerts and keep the page in the URL', async ({ page }) => {
  const alerts = Array.from({ length: 107 }, (_, index) => ({
    id: index + 1, equipmentId: 1, equipmentName: 'Pump-' + index, site: 'Harbour refinery',
    metric: 'temperature', severity: 'warning', value: 115, occurredAt: Date.now() - index * 1_000, status: 'resolved',
  }))
  await page.route('**/api/alerts', route => route.fulfill({ json: alerts }))
  await page.setViewportSize({ width: 320, height: 740 })
  await enter(page)
  const picker = page.getByRole('combobox', { name: 'Go to page' })
  await picker.selectOption('24')
  await expect(page.getByText('576–600 of 600')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Next', exact: true })).toBeDisabled()
  await page.getByRole('link', { name: 'Alerts' }).click()
  await expect(page.locator('.alert-log')).toBeVisible() // the fleet has the same picker until the route changes
  await picker.selectOption('5')
  await expect(page).toHaveURL(/page=5/)
  await page.reload()
  await expect(page.locator('.alert-log tbody tr')).toHaveCount(7)
  await expect(page.getByRole('link', { name: 'Pump-106' })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0)
  await page.getByRole('searchbox').fill('Pump-106')
  await expect(page).not.toHaveURL(/page=/)
  await expect(page.locator('.alert-log tbody tr')).toHaveCount(1)
  await page.getByRole('searchbox').fill('zzz')
  await page.getByText('Clear filters').click()
  await expect(picker).toHaveValue('1')
})

test('a critical arrival is announced once and opens the motor', async ({ page }) => {
  const alert = (id: number, equipmentId: number) => ({
    id, equipmentId, equipmentName: 'Pump-' + id, site: 'Harbour refinery', metric: 'temperature',
    severity: 'critical', value: 141.6, occurredAt: 1_800_000_000_000 + id, status: 'active',
  })
  const alerts = [alert(1, 2)]
  await page.route('**/api/alerts', route => route.fulfill({ json: alerts }))
  await page.routeWebSocket('**/ws', socket => {
    const server = socket.connectToServer()
    server.onMessage(message => socket.send(message))
    setTimeout(() => {
      alerts.unshift(alert(3, 4), alert(2, 4))
      socket.send(JSON.stringify({ type: 'alerts-changed' }))
    }, 2500)
  })
  await enter(page)
  await expect(page.locator('.alert-badge')).toHaveText('1 active')
  await expect(page.locator('.arrival')).toBeHidden() // alerts that were already open stay quiet
  const arrival = page.locator('.arrival')
  await expect(arrival).toContainText('Pump-3')
  await expect(arrival).toContainText('1 more critical')
  await expect(page.locator('.alert-badge')).toHaveText('3 active')
  await arrival.getByRole('link', { name: 'Inspect' }).click()
  await expect(page).toHaveURL(/equipment\/4\?metrics=temperature/)
  await expect(arrival).toBeHidden()
})

test('pausing stops every animation on every page', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await enter(page)
  const running = () => page.evaluate(() => document.getAnimations().filter(a => a.playState === 'running').length)
  await expect.poll(running).toBeGreaterThan(0)
  await page.getByRole('button', { name: 'Pause animations' }).click()
  for (const path of ['/', '/equipment/1', '/energy', '/alerts', '/maintenance']) {
    await page.goto(path)
    await expect(page.locator('.live-status')).toHaveText('Live')
    await expect(page.locator('main h1')).toBeVisible()
    await expect.poll(running).toBe(0)
  }
})
