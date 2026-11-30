import { expect, test } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.route('https://image.thum.io/**', (route) => route.abort())
  await page.goto('/', { waitUntil: 'networkidle' })
})

test('renders the full catalog in one main landmark', async ({ page }) => {
  await expect(page.getByRole('main')).toHaveCount(1)
  await expect(page.getByRole('article')).toHaveCount(295)
  const resourceUrls = await page.getByRole('article').getByRole('link').evaluateAll((links) =>
    links.map((link) => (link as HTMLAnchorElement).href),
  )
  expect(new Set(resourceUrls).size).toBe(295)
  await expect(page.getByRole('group', { name: '按用途筛选站点' }).getByRole('button')).toHaveCount(12)
})

test('resource cards explain their use and mark paid features', async ({ page }) => {
  const shadcn = page.getByRole('article').filter({
    has: page.getByRole('heading', { name: 'shadcn/ui', exact: true }),
  })
  const motionInDesign = page.getByRole('article').filter({
    has: page.getByRole('heading', { name: 'Motion In Design', exact: true }),
  })

  await expect(shadcn).toContainText('ui.shadcn.com')
  await expect(shadcn).toContainText('把组件源码复制进你的仓库，不装 npm 依赖')
  await expect(shadcn).toContainText('新项目起手要一套自己能改的基础件')
  await expect(shadcn.getByRole('list', { name: '功能标签' }).getByRole('listitem')).not.toHaveCount(0)
  await expect(motionInDesign.getByText('付费功能')).toBeVisible()
})

test('searches site names without case sensitivity', async ({ page }) => {
  await page.getByRole('searchbox', { name: '搜索站点' }).fill('realfavicongenerator')

  await expect(page).toHaveURL(/q=realfavicongenerator/)
  await expect(page.getByRole('heading', { name: 'RealFaviconGenerator', exact: true })).toBeVisible()
  await expect(page.getByRole('article')).toHaveCount(1)
})

test('combines category, multiple tags, and search across reloads', async ({ page }) => {
  const toolsCategory = page.getByRole('button', { name: /^工具 / })
  await toolsCategory.click()
  await page.getByRole('button', { name: /功能标签/ }).click()
  await page.getByRole('button', { name: /^白板 \d+$/ }).click()
  await page.getByRole('button', { name: /^代码工具 \d+$/ }).click()
  await page.getByRole('searchbox', { name: '搜索站点' }).fill('手绘风白板')

  await expect(toolsCategory).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('article')).toHaveCount(2)
  await expect(page.getByRole('heading', { name: 'Excalidraw', exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'tldraw', exact: true })).toBeVisible()
  const filterUrl = new URL(page.url())
  expect(filterUrl.searchParams.get('q')).toBe('手绘风白板')
  expect(filterUrl.searchParams.get('category')).toBe('工具')
  expect(JSON.parse(filterUrl.searchParams.get('tags') ?? '[]')).toEqual(['白板', '代码工具'])

  await page.reload({ waitUntil: 'networkidle' })

  await expect(toolsCategory).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('button', { name: /^白板 \d+$/ })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('button', { name: /^代码工具 \d+$/ })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('article')).toHaveCount(2)
})

test('clears combined filters from an empty state and restores the catalog', async ({ page }) => {
  await page.getByRole('button', { name: /^工具 / }).click()
  await page.getByRole('button', { name: /功能标签/ }).click()
  await page.getByRole('button', { name: /^白板 \d+$/ }).click()
  await page.getByRole('searchbox', { name: '搜索站点' }).fill('no-such-resource-zzzz')

  await expect(page.getByRole('heading', { name: '还没有找到匹配的资源' })).toBeVisible()
  await expect(page.getByRole('button', { name: '清除筛选' })).toBeVisible()
  await page.getByRole('button', { name: '清除筛选' }).click()

  await expect(page).toHaveURL('http://127.0.0.1:3000/')
  await expect(page.getByRole('searchbox', { name: '搜索站点' })).toHaveValue('')
  await expect(page.getByRole('article')).toHaveCount(295)
})

test('opens resource links safely in a new tab', async ({ page }) => {
  const excalidrawLink = page.getByRole('link', { name: '打开 Excalidraw 网站' })

  await expect(excalidrawLink).toHaveAttribute('href', 'https://excalidraw.com')
  await expect(excalidrawLink).toHaveAttribute('target', '_blank')
  await expect(excalidrawLink).toHaveAttribute('rel', /noreferrer/)
})

test('filters categories from the keyboard with a visible focus state', async ({ page }) => {
  const componentsCategory = page.getByRole('button', { name: /^组件与区块 / })

  await page.keyboard.press('Tab')
  await page.keyboard.press('Tab')
  await page.keyboard.press('Tab')
  await page.keyboard.press('Tab')

  await expect(componentsCategory).toBeFocused()
  expect(await componentsCategory.evaluate((element) => element.matches(':focus-visible'))).toBe(true)
  await page.keyboard.press('Enter')

  await expect(componentsCategory).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('article')).toHaveCount(33)
})

test('uses three, two, and one resource columns without horizontal overflow', async ({ page }) => {
  const firstThreeCards = page.getByRole('article').filter({ has: page.getByRole('heading', { level: 3 }) })

  for (const [width, expectedColumns] of [[1440, 3], [1024, 2], [390, 1], [320, 1]]) {
    await page.setViewportSize({ width, height: 900 })
    const boxes = await Promise.all(
      [0, 1, 2].map((index) => firstThreeCards.nth(index).boundingBox()),
    )

    expect(boxes.every(Boolean)).toBe(true)
    expect(new Set(boxes.map((box) => Math.round(box!.x))).size).toBe(expectedColumns)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
  }
})
