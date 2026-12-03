import { expect, type Page } from '@playwright/test'

export async function expectNoHorizontalOverflow(page: Page, expectedWidth?: number): Promise<void> {
  const { documentWidth, viewportWidth } = await page.evaluate(() => ({
    documentWidth: document.documentElement.scrollWidth,
    viewportWidth: window.innerWidth,
  }))

  expect(documentWidth).toBeLessThanOrEqual(viewportWidth)

  if (expectedWidth !== undefined) {
    expect(viewportWidth).toBe(expectedWidth)
    expect(documentWidth).toBe(expectedWidth)
  }
}
