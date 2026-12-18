import { expect } from 'playwright/test'
import { saveScreenshot, test, waitForApplication, waitForWorkspaceReady } from './fixtures'

test('developer scenario canvas, search, pivot and reload persistence', async ({ page, extensionId }, testInfo) => {
  const pageErrors: string[] = []
  const consoleErrors: string[] = []
  const screenshots: string[] = []
  page.on('pageerror', error => pageErrors.push(error.message))
  page.on('console', message => { if (message.type() === 'error') consoleErrors.push(message.text()) })

  await page.goto(`chrome-extension://${extensionId}/index.html`)
  await waitForApplication(page)
  await page.getByRole('button', { name: 'Developer Tools', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Developer Tools' })).toBeVisible()
  screenshots.push(await saveScreenshot(page, 'initialized-developer-tools'))

  const scenario = page.getByRole('article').filter({ hasText: 'SSH brute-force investigation' })
  await scenario.getByRole('button', { name: 'Generate scenario', exact: true }).click()
  const canvas = page.locator('.react-flow')
  await expect(canvas).toBeVisible()
  await expect(page.locator('.react-flow__node')).toHaveCount(6)
  await expect(page.locator('.crumb')).toContainText('[Synthetic] SSH brute-force investigation')
  await waitForWorkspaceReady(page)
  screenshots.push(await saveScreenshot(page, 'loaded-investigation-canvas'))

  await page.locator('.react-flow__node').filter({ hasText: 'SSH failures' }).click()
  const details = page.getByRole('dialog', { name: 'SSH failures' })
  await expect(details).toBeVisible()
  const dimensions = await details.boundingBox()
  expect(dimensions?.width).toBeGreaterThan(0)
  expect(dimensions?.height).toBeGreaterThan(0)
  screenshots.push(await saveScreenshot(page, 'floating-event-details'))
  await details.getByRole('button', { name: 'Close editor' }).click()
  await expect(details).toBeHidden()

  await page.getByRole('button', { name: 'Search', exact: true }).click()
  const searchPanel = page.locator('.canvas-search')
  await expect(searchPanel).toBeVisible()
  await searchPanel.getByRole('textbox', { name: 'Search canvas' }).fill('SSH')
  await expect(searchPanel.getByRole('status')).toHaveText('6 matching events')
  await expect(searchPanel.locator('.search-result')).toHaveCount(6)
  screenshots.push(await saveScreenshot(page, 'canvas-search-broad-results'))

  await searchPanel.getByRole('textbox', { name: 'Search canvas' }).fill('SSH failures')
  await expect(searchPanel.getByRole('status')).toHaveText('1 matching events')
  await expect(searchPanel.locator('.search-result')).toHaveCount(1)
  screenshots.push(await saveScreenshot(page, 'canvas-search-specific-result'))

  await searchPanel.getByRole('textbox', { name: 'Search canvas' }).fill('no-such-synthetic-event')
  await expect(searchPanel.getByRole('status')).toHaveText('0 matching events')
  await expect(searchPanel.locator('.search-result')).toHaveCount(0)

  await searchPanel.getByRole('button', { name: 'Pivot' }).click()
  await searchPanel.getByRole('textbox', { name: 'Pivot value' }).fill('192.0.2.15')
  await expect(searchPanel.getByRole('status')).toHaveText(/matching events/)
  await expect(searchPanel.locator('.search-result')).toHaveCount(4)
  const searchBox = await searchPanel.boundingBox()
  const resultBoxes = await searchPanel.locator('.search-result').evaluateAll(items => items.map(item => item.getBoundingClientRect().toJSON()))
  expect(searchBox?.width).toBeGreaterThan(0)
  expect(resultBoxes.every(box => box.width > 0 && box.height > 0)).toBe(true)
  screenshots.push(await saveScreenshot(page, 'canvas-pivot-results'))

  await searchPanel.getByRole('button', { name: /^SSH failures/ }).click()
  await expect(page.getByRole('dialog', { name: 'SSH failures' })).toBeVisible()
  screenshots.push(await saveScreenshot(page, 'pivot-with-event-details'))
  await searchPanel.getByRole('button', { name: 'Close search' }).click()

  await page.reload()
  await waitForApplication(page)
  const persistedCase = page.getByRole('button', { name: /^Open \[Synthetic\] SSH brute-force investigation/ })
  await expect(persistedCase).toBeVisible()
  await persistedCase.click()
  await waitForWorkspaceReady(page)
  await expect(page.locator('.react-flow__node')).toHaveCount(6)
  await expect(page.locator('.react-flow__node').filter({ hasText: 'SSH failures' })).toBeVisible()

  const report = { pageErrors, consoleErrors, screenshots, dimensions }
  await testInfo.attach('browser-evidence.json', { body: JSON.stringify(report, null, 2), contentType: 'application/json' })
  expect(pageErrors).toEqual([])
  expect(consoleErrors).toEqual([])
})
