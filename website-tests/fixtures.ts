import { test as base, expect, type Page } from 'playwright/test'
import fs from 'node:fs'
import path from 'node:path'
export const test = base.extend<{ browserEvidence: void }>({
  browserEvidence: [async ({ page }, use, testInfo) => {
    const errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    page.on('console', message => {
      if (message.type() === 'error') errors.push(message.text())
    })
    await use()
    await testInfo.attach('browser-errors', { body: JSON.stringify(errors), contentType: 'application/json' })
    if (!page.isClosed()) {
      await testInfo.attach('rendered-page', { body: await page.screenshot({ fullPage: true }), contentType: 'image/png' })
    }
    expect(errors).toEqual([])
  }, { auto: true }],
})
export async function waitForApplication(page: Page) {
  await expect(page.getByRole('button', { name: 'New case', exact: true })).toBeVisible()
  await waitForWorkspaceReady(page)
}

export async function waitForWorkspaceReady(page: Page) {
  await expect(page.locator('header.topbar').getByRole('status')).toHaveText(/Local storage|Saved locally/)
}

export async function saveScreenshot(page: Page, name: string) {
  const file = path.resolve('test-results/screenshots', `${name}.png`)
  fs.mkdirSync(path.dirname(file), { recursive: true })
  await page.screenshot({ path: file, fullPage: true })
  return file
}
