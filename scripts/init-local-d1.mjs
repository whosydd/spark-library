import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import process from 'node:process'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { LOCAL_DATABASE_ID } from './local-d1.mjs'

export { LOCAL_DATABASE_ID }

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const migrationsDirectory = join(projectRoot, 'migrations')
const defaultInputPath = join(projectRoot, 'src', 'data', 'sites.json')
export const CF_BIN = join(projectRoot, 'node_modules', '.bin', process.platform === 'win32' ? 'cf.cmd' : 'cf')

export const EXPECTED_SITE_COUNT = 295

const siteFields = [
  { key: 'id', column: 'id', kind: 'text' },
  { key: 'name', column: 'name', kind: 'text' },
  { key: 'url', column: 'url', kind: 'text' },
  { key: 'domain', column: 'domain', kind: 'text' },
  { key: 'category', column: 'category', kind: 'text' },
  { key: 'description', column: 'description', kind: 'text' },
  { key: 'useCase', column: 'use_case', kind: 'text' },
  { key: 'tags', column: 'tags', kind: 'tags' },
  { key: 'paid', column: 'paid', kind: 'paid' },
]

const requiredTextFields = siteFields.filter((field) => field.kind === 'text')
export const SITE_COLUMNS = siteFields.map((field) => field.column)

const usage = `Usage: node scripts/init-local-d1.mjs [options]

Validate the Catalog data, apply migrations to the local D1 database, and
import every Site. Re-running the command leaves the same Sites with no
duplicate Sites.

Options:
  --input <path>       Catalog JSON file (default: src/data/sites.json)
  --persist-to <dir>   Local D1 state directory (default: .cloudflare/state)
  --help               Show this help
`

function siteLabel(site, index) {
  const id = typeof site?.id === 'string' && site.id.trim() ? `id: ${site.id}` : 'missing id'
  const name = typeof site?.name === 'string' && site.name.trim() ? `"${site.name}"` : 'missing name'
  return `site #${index + 1} ${name} (${id})`
}

export function normalizeUrl(rawUrl) {
  const url = new URL(rawUrl)
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error(`unsupported protocol "${url.protocol}"`)
  }
  const hostname = url.hostname.toLowerCase().replace(/^www\./, '')
  const port = url.port ? `:${url.port}` : ''
  const pathname = url.pathname.replace(/\/+$/, '')
  return `${url.protocol}//${hostname}${port}${pathname}${url.search}`
}

export function validateCatalogSites(catalog) {
  if (!Array.isArray(catalog)) {
    return ['catalog data must be a JSON array of Sites']
  }

  const issues = []
  if (catalog.length !== EXPECTED_SITE_COUNT) {
    issues.push(`catalog has ${catalog.length} Sites; expected ${EXPECTED_SITE_COUNT}`)
  }

  const seenIds = new Map()
  const seenUrls = new Map()

  catalog.forEach((site, index) => {
    const label = siteLabel(site, index)
    if (site === null || typeof site !== 'object' || Array.isArray(site)) {
      issues.push(`${label}: Site must be an object`)
      return
    }

    for (const field of requiredTextFields) {
      const value = site[field.key]
      if (typeof value !== 'string' || value.trim().length === 0) {
        issues.push(`${label}: missing required field "${field.key}"`)
      }
    }

    if (
      !Array.isArray(site.tags) ||
      site.tags.length === 0 ||
      site.tags.some((tag) => typeof tag !== 'string' || tag.trim().length === 0)
    ) {
      issues.push(`${label}: field "tags" must be a non-empty array of non-empty strings`)
    }

    if (typeof site.paid !== 'boolean') {
      issues.push(`${label}: field "paid" must be a boolean`)
    }

    if (typeof site.id === 'string' && site.id.trim()) {
      const existing = seenIds.get(site.id)
      if (existing !== undefined) {
        issues.push(`${label}: duplicate id "${site.id}" also used by ${existing.label}`)
      } else {
        seenIds.set(site.id, { label })
      }
    }

    if (typeof site.url === 'string' && site.url.trim()) {
      let normalizedUrl
      try {
        normalizedUrl = normalizeUrl(site.url)
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error)
        issues.push(`${label}: field "url" is not a valid http(s) URL (${reason})`)
      }

      if (normalizedUrl !== undefined) {
        const existing = seenUrls.get(normalizedUrl)
        if (existing !== undefined) {
          issues.push(
            `${label}: normalized URL "${normalizedUrl}" conflicts with ${existing.label} (url: ${JSON.stringify(existing.url)} vs ${JSON.stringify(site.url)})`,
          )
        } else {
          seenUrls.set(normalizedUrl, { label, url: site.url })
        }
      }
    }
  })

  return issues
}

export function sqlLiteral(value) {
  if (typeof value === 'number') return String(value)
  return `'${String(value).replace(/'/g, "''")}'`
}

function siteValue(site, field) {
  if (field.kind === 'tags') return JSON.stringify(site.tags)
  if (field.kind === 'paid') return site.paid ? 1 : 0
  return site[field.key]
}

export function buildImportSql(sites) {
  const maxStatementBytes = 40_000
  const statements = ['DELETE FROM sites']
  let rows = []
  let statementBytes = 0

  const flushRows = () => {
    if (rows.length === 0) return
    statements.push(
      `INSERT INTO sites (${SITE_COLUMNS.join(', ')}) VALUES ${rows.join(', ')}`,
    )
    rows = []
    statementBytes = 0
  }

  for (const site of sites) {
    const values = siteFields.map((field) => siteValue(site, field))
    const row = `(${values.map(sqlLiteral).join(', ')})`
    const rowBytes = Buffer.byteLength(row)
    if (rows.length > 0 && statementBytes + rowBytes > maxStatementBytes) {
      flushRows()
    }
    rows.push(row)
    statementBytes += rowBytes
  }
  flushRows()

  return `${statements.join(';\n')};`
}

function formatPath(path) {
  const relativePath = relative(projectRoot, path)
  return relativePath && !relativePath.startsWith('..') ? relativePath : path
}

function parseArgs(argv) {
  const options = { inputPath: defaultInputPath, persistTo: undefined, help: false }

  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index]
    if (argument === '--help' || argument === '-h') {
      options.help = true
      continue
    }
    if (argument === '--input' || argument === '--persist-to') {
      const value = argv[index + 1]
      if (!value) throw new Error(`${argument} requires a value`)
      index += 1
      if (argument === '--input') options.inputPath = resolve(process.cwd(), value)
      else options.persistTo = resolve(process.cwd(), value)
      continue
    }
    if (argument.startsWith('--input=')) {
      const value = argument.slice('--input='.length)
      if (!value) throw new Error('--input requires a value')
      options.inputPath = resolve(process.cwd(), value)
      continue
    }
    if (argument.startsWith('--persist-to=')) {
      const value = argument.slice('--persist-to='.length)
      if (!value) throw new Error('--persist-to requires a value')
      options.persistTo = resolve(process.cwd(), value)
      continue
    }
    throw new Error(`Unknown argument: ${argument}`)
  }

  return options
}

function persistArgs(persistTo) {
  return persistTo === undefined ? [] : ['--persist-to', persistTo]
}

export function runCf(args) {
  if (!existsSync(CF_BIN)) {
    throw new Error(`Cloudflare CLI not found at ${CF_BIN}. Run npm install first.`)
  }
  const result = spawnSync(CF_BIN, args, {
    cwd: projectRoot,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  if (result.error) throw new Error(`Failed to run cf: ${result.error.message}`)
  if (result.status !== 0) {
    const details = [result.stderr, result.stdout].filter(Boolean).join('\n').trim()
    throw new Error(
      `cf ${args.slice(0, 3).join(' ')} failed${result.status === null ? '' : ` with exit code ${result.status}`}${details ? `:\n${details}` : ''}`,
    )
  }
  return result.stdout
}

export function parseCfJsonResults(stdout) {
  const parsed = JSON.parse(stdout)
  const results = Array.isArray(parsed) ? parsed : [parsed]
  for (const result of results) {
    if (result && result.success === false) {
      throw new Error(`D1 statement failed: ${JSON.stringify(result.errors ?? result)}`)
    }
  }
  return results
}

export function executeSql(sql, persistTo) {
  const stdout = runCf([
    'd1',
    'raw',
    LOCAL_DATABASE_ID,
    '--local',
    '--mode',
    'development',
    ...persistArgs(persistTo),
    '--sql',
    sql,
  ])
  return parseCfJsonResults(stdout)
}

export function rowsToObjects(result) {
  const columns = result?.results?.columns ?? []
  const rows = result?.results?.rows ?? []
  return rows.map((row) =>
    Object.fromEntries(columns.map((column, index) => [column, row[index]])),
  )
}

function queryRows(sql, persistTo) {
  const [result] = executeSql(sql, persistTo)
  return rowsToObjects(result)
}

function applyMigrations(persistTo) {
  runCf([
    'd1',
    'migrations',
    'apply',
    LOCAL_DATABASE_ID,
    '--local',
    '--mode',
    'development',
    '--dir',
    migrationsDirectory,
    ...persistArgs(persistTo),
  ])
}

function main() {
  let options
  try {
    options = parseArgs(process.argv.slice(2))
  } catch (error) {
    console.error(`D1 catalog import aborted: ${error instanceof Error ? error.message : String(error)}`)
    process.exitCode = 2
    return
  }

  if (options.help) {
    console.log(usage)
    return
  }

  let catalog
  try {
    catalog = JSON.parse(readFileSync(options.inputPath, 'utf8'))
  } catch (error) {
    console.error(
      `D1 catalog import aborted: could not read ${formatPath(options.inputPath)}: ${error instanceof Error ? error.message : String(error)}`,
    )
    process.exitCode = 1
    return
  }

  const issues = validateCatalogSites(catalog)
  if (issues.length > 0) {
    console.error(
      `D1 catalog import aborted: ${issues.length} validation issue(s) in ${formatPath(options.inputPath)}:`,
    )
    for (const issue of issues) console.error(`- ${issue}`)
    process.exitCode = 1
    return
  }

  try {
    console.log(`Validated ${catalog.length} Sites from ${formatPath(options.inputPath)}.`)
    applyMigrations(options.persistTo)
    console.log(`Applied D1 migrations to local database ${LOCAL_DATABASE_ID}.`)
    executeSql(buildImportSql(catalog), options.persistTo)

    const storedRows = queryRows('SELECT id FROM sites ORDER BY id', options.persistTo)
    if (storedRows.length !== catalog.length) {
      throw new Error(`Expected ${catalog.length} Sites in local D1, found ${storedRows.length}`)
    }
    const storedIds = new Set(storedRows.map((row) => String(row.id)))
    const missingSites = catalog.filter((site) => !storedIds.has(site.id))
    if (missingSites.length > 0) {
      throw new Error(
        `Local D1 is missing Site IDs: ${missingSites.map((site) => site.id).join(', ')}`,
      )
    }
    console.log(`Imported ${catalog.length} Sites into local D1 and verified ${storedRows.length} rows.`)
  } catch (error) {
    console.error(`D1 catalog import failed: ${error instanceof Error ? error.message : String(error)}`)
    process.exitCode = 1
  }
}

const isEntrypoint =
  process.argv[1] !== undefined &&
  pathToFileURL(resolve(process.argv[1])).href === import.meta.url

if (isEntrypoint) main()
