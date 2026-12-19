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

test('presentation window fits a narrow canvas without horizontal overflow', async ({ page, extensionId }) => {
  await page.goto(`chrome-extension://${extensionId}/index.html`)
  await waitForApplication(page)
  await page.getByRole('button', { name: 'Developer Tools', exact: true }).click()
  const scenario = page.getByRole('article').filter({ hasText: 'Presentation window investigation' })
  await scenario.getByRole('button', { name: 'Generate scenario', exact: true }).click()
  await expect(page.locator('.react-flow__node')).toHaveCount(6)
  await waitForWorkspaceReady(page)

  await page.setViewportSize({ width: 430, height: 760 })
  const panel = page.locator('.presentation-window').first()
  await expect(panel).toBeVisible()
  await panel.locator('.presentation-collapse').first().click()
  const metrics = await panel.evaluate(element => {
    const scroller = element.querySelector('.presentation-scroll')!
    const panelBox = element.getBoundingClientRect()
    const headerButton = element.querySelector('.presentation-icon')!.getBoundingClientRect()
    const rows = [...element.querySelectorAll<HTMLElement>('.presentation-event-row')].map(row => {
      const rowBox = row.getBoundingClientRect()
      const name = row.querySelector<HTMLElement>('.presentation-event-name')!
      const nameBox = name.getBoundingClientRect()
      const controls = [...row.querySelectorAll<HTMLElement>('.presentation-expand, .presentation-check')].map(control => control.getBoundingClientRect())
      const overlaps = controls.some((left, index) => controls.slice(index + 1).some(right => left.left < right.right && right.left < left.right && left.top < right.bottom && right.top < left.bottom))
      return { rowBox, nameBox, controls, overlaps, whiteSpace: getComputedStyle(name).whiteSpace, overflowWrap: getComputedStyle(name.querySelector('strong')!).overflowWrap }
    })
    return { panelBox, headerButton, scrollerWidth: scroller.clientWidth, scrollerScrollWidth: scroller.scrollWidth, rows }
  })
  expect(metrics.headerButton.right).toBeLessThanOrEqual(metrics.panelBox.right + 1)
  expect(metrics.scrollerScrollWidth).toBeLessThanOrEqual(metrics.scrollerWidth + 1)
  expect(metrics.rows.every(row => row.nameBox.right <= row.rowBox.right + 1 && !row.overlaps && row.whiteSpace === 'normal' && row.overflowWrap === 'anywhere')).toBe(true)
  expect(metrics.rows.every(row => row.controls.every(control => control.right <= row.rowBox.right + 1))).toBe(true)
})

test('checklist panel keeps controls contained and creates a task', async ({ page, extensionId }) => {
  await page.goto(`chrome-extension://${extensionId}/index.html`)
  await waitForApplication(page)
  await page.getByRole('button', { name: 'Developer Tools', exact: true }).click()
  const scenario = page.getByRole('article').filter({ hasText: 'SSH brute-force investigation' })
  await scenario.getByRole('button', { name: 'Generate scenario', exact: true }).click()
  await expect(page.locator('.react-flow__node')).toHaveCount(6)
  await waitForWorkspaceReady(page)

  await page.setViewportSize({ width: 430, height: 760 })
  await page.getByRole('button', { name: /^Checklist 0\/0$/ }).click()
  const panel = page.locator('.checklist-panel')
  await expect(panel).toBeVisible()
  const metrics = await panel.evaluate(element => {
    const panelBox = element.getBoundingClientRect()
    const addRow = element.querySelector<HTMLElement>('.checklist-add')!
    const input = addRow.querySelector('input')!.getBoundingClientRect()
    const button = addRow.querySelector('button')!.getBoundingClientRect()
    return {
      panelBox,
      addRow: addRow.getBoundingClientRect(),
      input,
      button,
      scrollWidth: element.scrollWidth,
      clientWidth: element.clientWidth,
    }
  })
  expect(metrics.input.width).toBeGreaterThan(40)
  expect(metrics.button.width).toBeLessThan(metrics.addRow.width)
  expect(metrics.button.right).toBeLessThanOrEqual(metrics.addRow.right + 1)
  expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth + 1)
  expect(metrics.button.right).toBeLessThanOrEqual(metrics.panelBox.right + 1)

  await panel.getByRole('textbox', { name: 'New checklist task' }).fill('Review authentication events')
  await panel.getByRole('button', { name: 'Add task', exact: true }).click()
  await expect(panel.getByRole('textbox', { name: 'Task title' })).toHaveValue('Review authentication events')
})

test('checklist and event editor share floating window lifecycle and task reordering', async ({ page, extensionId }) => {
  await page.goto(`chrome-extension://${extensionId}/index.html`)
  await waitForApplication(page)
  await page.getByRole('button', { name: 'Developer Tools', exact: true }).click()
  const scenario = page.getByRole('article').filter({ hasText: 'SSH brute-force investigation' })
  await scenario.getByRole('button', { name: 'Generate scenario', exact: true }).click()
  await expect(page.locator('.react-flow__node')).toHaveCount(6)
  await waitForWorkspaceReady(page)

  await page.locator('.react-flow__node').filter({ hasText: 'SSH failures' }).click()
  const editor = page.getByRole('dialog', { name: 'SSH failures' })
  await expect(editor).toBeVisible()
  await page.getByRole('button', { name: /^Checklist 0\/0$/ }).click()
  const checklist = page.getByRole('dialog', { name: 'Checklist' })
  await expect(checklist).toBeVisible()
  await expect(editor).toBeVisible()

  const add = checklist.getByRole('textbox', { name: 'New checklist task' })
  await add.fill('Inspect successful login')
  await checklist.getByRole('button', { name: 'Add task', exact: true }).click()
  await add.fill('Review shell activity')
  await checklist.getByRole('button', { name: 'Add task', exact: true }).click()
  await expect(checklist.locator('.checklist-title')).toHaveCount(2)
  await checklist.locator('.checklist-drag-handle').nth(1).dragTo(checklist.locator('.checklist-drag-handle').nth(0))
  await expect(checklist.locator('.checklist-title').nth(0)).toHaveValue('Review shell activity')

  const before = await checklist.boundingBox()
  expect(before?.width).toBeGreaterThan(0)
  await checklist.locator('.resize-corner').hover()
  await page.mouse.down()
  await page.mouse.move((before?.x ?? 0) + (before?.width ?? 0) + 35, (before?.y ?? 0) + (before?.height ?? 0) + 25)
  await page.mouse.up()
  const after = await checklist.boundingBox()
  expect(after?.width).toBeGreaterThan(before?.width ?? 0)

  await checklist.getByRole('button', { name: 'Minimize' }).click()
  await expect(checklist).toBeHidden()
  const dock = page.locator('.dock')
  await expect(dock).toBeVisible()
  await dock.getByRole('button', { name: 'Checklist' }).click()
  await expect(checklist).toBeVisible()
  await expect(checklist.locator('.checklist-title').nth(0)).toHaveValue('Review shell activity')
  await checklist.getByRole('button', { name: 'Close checklist' }).click()
  await expect(checklist).toBeHidden()
})

test('investigation analysis keeps independent documents across tabs and reopen', async ({ page, extensionId }) => {
  const pageErrors: string[] = []
  const consoleErrors: string[] = []
  page.on('pageerror', error => pageErrors.push(error.message))
  page.on('console', message => { if (message.type() === 'error') consoleErrors.push(message.text()) })
  await page.goto(`chrome-extension://${extensionId}/index.html`)
  await waitForApplication(page)
  await page.getByRole('button', { name: 'Developer Tools', exact: true }).click()
  const scenario = page.getByRole('article').filter({ hasText: 'SSH brute-force investigation' })
  await scenario.getByRole('button', { name: 'Generate scenario', exact: true }).click()
  await expect(page.locator('.react-flow__node')).toHaveCount(6)
  await waitForWorkspaceReady(page)

  await page.getByRole('button', { name: 'Investigation Analysis', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Investigation Analysis' })).toBeVisible()
  const editor = page.locator('.bn-editor:visible').first()
  await expect(editor).toBeVisible()
  await editor.pressSequentially('Documented synthetic analysis')
  await expect(editor).toContainText('Documented synthetic analysis')
  await page.getByRole('button', { name: /^Rough Work/ }).click()
  await expect(page.getByRole('heading', { name: 'Rough Work' })).toBeVisible()
  const roughEditor = page.locator('.bn-editor:visible').first()
  await roughEditor.pressSequentially('Separate scratch notes')
  await expect(roughEditor).toContainText('Separate scratch notes')
  await page.getByRole('button', { name: /^Analysis/ }).click()
  await expect(page.locator('.bn-editor:visible').first()).toContainText('Documented synthetic analysis')
  await expect(page.locator('header.topbar').getByRole('status')).toHaveText('Saved locally')

  await page.reload()
  await waitForApplication(page)
  await page.getByRole('button', { name: /^Open \[Synthetic\] SSH brute-force investigation/ }).click()
  await waitForWorkspaceReady(page)
  await page.getByRole('button', { name: 'Investigation Analysis', exact: true }).click()
  await expect(page.locator('.bn-editor:visible').first()).toContainText('Documented synthetic analysis')
  expect(pageErrors).toEqual([])
  expect(consoleErrors).toEqual([])
})

test('investigation analysis inserts current-case property values and searchable event snapshots', async ({ page, extensionId }) => {
  const pageErrors: string[] = []
  const consoleErrors: string[] = []
  page.on('pageerror', error => pageErrors.push(error.message))
  page.on('console', message => { if (message.type() === 'error') consoleErrors.push(message.text()) })

  await page.goto(`chrome-extension://${extensionId}/index.html`)
  await waitForApplication(page)
  await page.getByRole('button', { name: 'Developer Tools', exact: true }).click()
  await page.getByRole('article').filter({ hasText: 'SSH brute-force investigation' }).getByRole('button', { name: 'Generate scenario', exact: true }).click()
  await waitForWorkspaceReady(page)
  await page.getByRole('button', { name: 'Investigation Analysis', exact: true }).click()
  const editor = page.locator('.bn-editor:visible').first()
  await editor.pressSequentially('Observed @192')
  const inline = page.locator('.analysis-inline-menu')
  await expect(inline).toBeVisible()
  await expect(inline.locator('.analysis-value-result').first()).toContainText('192.0.2.15')
  await expect(inline.locator('.analysis-value-result').first()).toContainText('associated event')
  await saveScreenshot(page, 'analysis-inline-production')
  await editor.press('Escape')
  await expect(inline).toBeHidden()
  await editor.pressSequentially(' @192')
  await editor.press('Tab')
  await expect(editor).toContainText('192.0.2.15')

  await editor.pressSequentially(' /event')
  const eventMenu = page.locator('.analysis-event-menu')
  await expect(eventMenu).toBeVisible()
  await saveScreenshot(page, 'analysis-event-search-production')
  const eventSearch = eventMenu.getByPlaceholder('Search events, properties or values')
  await eventSearch.fill('192.0.2.150')
  await expect(eventMenu.locator('.analysis-insertion-event-result')).toHaveCount(1)
  await eventMenu.locator('.analysis-insertion-event-result').click()
  const propertySearch = eventMenu.getByPlaceholder("Search this event's properties")
  await propertySearch.fill('ip')
  await expect(eventMenu.locator('.analysis-insertion-selection-actions span')).toHaveText('2 of 2 selected')
  await eventMenu.getByRole('button', { name: 'Key-value' }).click()
  await expect(eventMenu.locator('.analysis-insertion-preview')).toContainText('Source IP')
  await eventMenu.getByRole('button', { name: 'Insert editable snapshot' }).click()
  await expect(editor).toContainText('Source IP')
  expect(pageErrors).toEqual([])
  expect(consoleErrors).toEqual([])
})
