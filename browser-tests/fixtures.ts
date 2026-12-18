/* oxlint-disable react-hooks/rules-of-hooks, eslint(no-empty-pattern) */
import { test as base, expect, type BrowserContext, type Page } from 'playwright/test'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

export const test = base.extend<{ context: BrowserContext; page: Page; extensionId: string }>({
  context: async ({ browserName }, use) => {
    void browserName
    const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'soc-investigator-playwright-'))
    const extensionPath = path.resolve('dist-dev')
    let context: BrowserContext | undefined
    try {
      context = await playwrightContext(profile, extensionPath)
      await use(context)
    } finally {
      await context?.close()
      fs.rmSync(profile, { recursive: true, force: true })
    }
  },
  extensionId: async ({ context }, use) => {
    let worker = context.serviceWorkers()[0]
    if (!worker) worker = await context.waitForEvent('serviceworker', { timeout: 15_000 })
    const url = new URL(worker.url())
    if (url.protocol !== 'chrome-extension:' || !url.hostname || url.pathname !== '/background.js') {
      throw new Error(`Unexpected extension service worker URL: ${worker.url()}`)
    }
    await use(url.hostname)
  },
  page: async ({ context, extensionId }, use) => {
    const page = await context.newPage()
    void extensionId
    await use(page)
  },
})

async function playwrightContext(profile: string, extensionPath: string) {
  const { chromium } = await import('playwright')
  return chromium.launchPersistentContext(profile, {
    executablePath: process.env.BROWSER_EXECUTABLE_PATH || '/usr/bin/chromium',
    headless: true,
    chromiumSandbox: true,
    viewport: { width: 1440, height: 900 },
    args: [`--disable-extensions-except=${extensionPath}`, `--load-extension=${extensionPath}`],
  })
}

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
