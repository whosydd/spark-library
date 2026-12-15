import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import process from 'node:process'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { expect, test } from '@playwright/test'
import { resetIsolatedLocalD1, runLocalD1Sql } from './helpers/local-d1'

type ExpectedSite = {
  id: string
  name: string
  url: string
  domain: string
  category: string
  description: string
  useCase: string
  tags: string[]
  paid: boolean
}

const projectRoot = fileURLToPath(new URL('..', import.meta.url))
const sites = JSON.parse(
  readFileSync(join(projectRoot, 'src', 'data', 'sites.json'), 'utf8'),
) as ExpectedSite[]
const initScript = join(projectRoot, 'scripts', 'init-local-d1.mjs')
const remoteImportScript = join(projectRoot, 'scripts', 'import-remote-d1.mjs')
const {
  EXPECTED_SITE_COUNT: expectedSiteCount,
  SITE_COLUMNS: siteColumns,
  executeSql,
  normalizeUrl,
  rowsToObjects,
  sqlLiteral,
} = (await import(pathToFileURL(initScript).href)) as {
  EXPECTED_SITE_COUNT: number
  SITE_COLUMNS: string[]
  executeSql: (sql: string, persistTo?: string) => Array<{
    success: boolean
    results: { columns: string[]; rows: unknown[][] }
  }>
  normalizeUrl: (rawUrl: string) => string
  rowsToObjects: (result: unknown) => Record<string, unknown>[]
  sqlLiteral: (value: unknown) => string
}

type MutableSite = Record<string, unknown>

const tempDirectories: string[] = []

test.afterEach(() => {
  for (const directory of tempDirectories.splice(0)) {
    rmSync(directory, { recursive: true, force: true })
  }
})

function createTempDirectory(): string {
  const directory = mkdtempSync(join(tmpdir(), 'sparkdot-d1-'))
  tempDirectories.push(directory)
  return directory
}

function cloneSites(): MutableSite[] {
  return (sites as MutableSite[]).map((site) => ({
    ...site,
    tags: [...(site.tags as string[])],
  }))
}

function writeFixture(catalog: MutableSite[]): string {
  const inputPath = join(createTempDirectory(), 'sites.json')
  writeFileSync(inputPath, JSON.stringify(catalog))
  return inputPath
}

function runInit(args: string[]) {
  return spawnSync(process.execPath, [initScript, ...args], {
    cwd: projectRoot,
    encoding: 'utf8',
  })
}

function runRemoteImport(args: string[], env: NodeJS.ProcessEnv = process.env) {
  return spawnSync(process.execPath, [remoteImportScript, ...args], {
    cwd: projectRoot,
    encoding: 'utf8',
    env,
  })
}

test('remote import aborts before touching D1 when no database ID is configured', () => {
  const env = { ...process.env }
  delete env.SPARKDOT_D1_DATABASE_ID

  const result = runRemoteImport([], env)

  expect(result.status).not.toBe(0)
  expect(result.stderr).toContain('SPARKDOT_D1_DATABASE_ID')
})

test('remote import validates the Catalog before applying migrations or writing Sites', () => {
  const broken = cloneSites()
  broken[0].description = ''
  const inputPath = writeFixture(broken)

  const result = runRemoteImport([
    '--database-id',
    '00000000-0000-0000-0000-000000000000',
    '--input',
    inputPath,
  ])

  expect(result.status).not.toBe(0)
  expect(result.stderr).toContain(String(broken[0].id))
  expect(result.stderr).toContain('description')
})

test('rejects a catalog whose Site count is not 295 before touching local D1', () => {
  expect(sites.length).toBe(expectedSiteCount)
  const persistTo = join(createTempDirectory(), 'state')
  const inputPath = writeFixture(cloneSites().slice(0, expectedSiteCount - 1))

  const result = runInit(['--input', inputPath, '--persist-to', persistTo])

  expect(result.status).not.toBe(0)
  expect(result.stderr).toContain(String(expectedSiteCount - 1))
  expect(result.stderr).toContain(String(expectedSiteCount))
  expect(existsSync(persistTo)).toBe(false)
})

test('names Sites with missing required fields and aborts the import', () => {
  const persistTo = join(createTempDirectory(), 'state')
  const broken = cloneSites()
  broken[0].description = '   '
  broken[1].useCase = ''
  broken[2].tags = []
  delete broken[3].paid
  const inputPath = writeFixture(broken)

  const result = runInit(['--input', inputPath, '--persist-to', persistTo])

  expect(result.status).not.toBe(0)
  expect(result.stderr).toContain(String(broken[0].id))
  expect(result.stderr).toContain('description')
  expect(result.stderr).toContain(String(broken[1].id))
  expect(result.stderr).toContain('useCase')
  expect(result.stderr).toContain(String(broken[2].id))
  expect(result.stderr).toContain('tags')
  expect(result.stderr).toContain(String(broken[3].id))
  expect(result.stderr).toContain('paid')
  expect(existsSync(persistTo)).toBe(false)
})

test('lists both Sites when normalized URLs conflict', () => {
  const persistTo = join(createTempDirectory(), 'state')
  const catalog = cloneSites()
  const first = catalog[0]
  const second = catalog[1]
  const firstUrl = new URL(String(first.url))
  const normalizedFirstUrl = normalizeUrl(String(first.url))
  const conflictHost = `www.${firstUrl.hostname.replace(/^www\./i, '')}`.toUpperCase()
  const conflictPath = `${firstUrl.pathname.replace(/\/+$/, '')}/`
  second.url = `${firstUrl.protocol.toUpperCase()}//${conflictHost}${firstUrl.port ? `:${firstUrl.port}` : ''}${conflictPath}${firstUrl.search}`
  const inputPath = writeFixture(catalog)

  const result = runInit(['--input', inputPath, '--persist-to', persistTo])

  expect(result.status).not.toBe(0)
  expect(result.stderr).toContain(normalizedFirstUrl)
  expect(result.stderr).toContain(String(first.id))
  expect(result.stderr).toContain(String(second.id))
  expect(existsSync(persistTo)).toBe(false)
})

test('serves the Catalog and search results from the isolated local D1', async ({ page }) => {
  await page.route('https://image.thum.io/**', (route) => route.abort())
  const targetIndex = sites.findIndex((site) => site.name === 'RealFaviconGenerator')
  const target = sites[targetIndex]
  if (!target) throw new Error('RealFaviconGenerator is missing from the catalog fixture')
  const categoryCount = new Set(sites.map((site) => site.category)).size
  const targetCategoryCount = sites.filter((site) => site.category === target.category).length
  const targetTagCounts = target.tags.map((tag) => [
    tag,
    sites.filter((site) => site.tags.includes(tag)).length,
  ] as const)

  await page.goto('/', { waitUntil: 'networkidle' })
  await expect(page.getByRole('article')).toHaveCount(expectedSiteCount)

  try {
    await runLocalD1Sql(`DELETE FROM sites WHERE id = ${sqlLiteral(target.id)}`)

    await page.reload({ waitUntil: 'networkidle' })
    await expect(page.getByRole('article')).toHaveCount(expectedSiteCount - 1)
    await expect(page.getByText(`${expectedSiteCount - 1} 个精选站点`).first()).toBeVisible()
    await expect(page.getByText(`${expectedSiteCount - 1} 个已收录站点`)).toBeVisible()
    await expect(page.getByText(`${expectedSiteCount - 1} SITES · ${categoryCount} CATEGORIES`)).toBeVisible()
    await expect(
      page.getByRole('group', { name: '按用途筛选站点' }).getByRole('button', {
        name: new RegExp(`^${target.category} `),
      }),
    ).toContainText(String(targetCategoryCount - 1))

    await page.getByRole('button', { name: '功能标签' }).click()
    const tagGroup = page.getByRole('group', { name: '按功能标签筛选' })
    for (const [tag, count] of targetTagCounts) {
      const tagButton = tagGroup.getByRole('button', { name: `${tag} ${count - 1}`, exact: true })
      if (count - 1 === 0) await expect(tagButton).toHaveCount(0)
      else await expect(tagButton).toBeVisible()
    }

    await expect(page.getByRole('heading', { name: target.name, exact: true })).toHaveCount(0)
    await page.getByRole('searchbox', { name: '搜索站点' }).fill('realfavicongenerator')
    await expect(page.getByRole('heading', { name: '还没有找到匹配的资源' })).toBeVisible()
  } finally {
    resetIsolatedLocalD1()
  }

  await page.goto('/', { waitUntil: 'networkidle' })
  await expect(page.getByRole('article')).toHaveCount(expectedSiteCount)
  await expect(page.getByText(`${expectedSiteCount} 个已收录站点`)).toBeVisible()
  await expect(
    page.getByRole('article').nth(targetIndex).getByRole('heading', { name: target.name, exact: true }),
  ).toBeVisible()
})

test('initializes local D1 from migrations, re-initializes stale state idempotently, and preserves Site fields', () => {
  const persistTo = join(createTempDirectory(), 'state')
  const previous = cloneSites()
  const previousFirstUrl = previous[0].url
  previous[0].url = previous[1].url
  previous[1].url = previousFirstUrl
  previous[2].id = 'legacy-site-id-for-reinit'
  const previousInputPath = writeFixture(previous)

  const initialRun = runInit(['--input', previousInputPath, '--persist-to', persistTo])
  expect(initialRun.status, initialRun.stderr).toBe(0)

  const firstRun = runInit(['--persist-to', persistTo])
  expect(firstRun.status, firstRun.stderr).toBe(0)

  const secondRun = runInit(['--persist-to', persistTo])
  expect(secondRun.status, secondRun.stderr).toBe(0)

  const queryResults = executeSql(`SELECT ${siteColumns.join(', ')} FROM sites`, persistTo)
  expect(queryResults).toHaveLength(1)
  expect(queryResults[0].success).toBe(true)

  const storedSites = rowsToObjects(queryResults[0])
  expect(storedSites).toHaveLength(expectedSiteCount)
  expect(new Set(storedSites.map((site) => site.id)).size).toBe(expectedSiteCount)
  expect(new Set(storedSites.map((site) => site.url)).size).toBe(expectedSiteCount)

  const storedById = new Map(storedSites.map((site) => [String(site.id), site]))
  for (const expected of sites) {
    const row = storedById.get(expected.id)
    expect(row, `missing Site ${expected.id}`).toBeDefined()
    expect(row!.name).toBe(expected.name)
    expect(row!.url).toBe(expected.url)
    expect(row!.domain).toBe(expected.domain)
    expect(row!.category).toBe(expected.category)
    expect(row!.description).toBe(expected.description)
    expect(row!.use_case).toBe(expected.useCase)
    expect(row!.paid).toBe(expected.paid ? 1 : 0)
    expect(JSON.parse(String(row!.tags))).toEqual(expected.tags)
  }
})
