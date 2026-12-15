import { readFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import process from 'node:process'
import { fileURLToPath, pathToFileURL } from 'node:url'
import {
  buildImportSql,
  parseCfJsonResults,
  rowsToObjects,
  runCf,
  validateCatalogSites,
} from './init-local-d1.mjs'

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const migrationsDirectory = join(projectRoot, 'migrations')
const defaultInputPath = join(projectRoot, 'src', 'data', 'sites.json')

const usage = `Usage: node scripts/import-remote-d1.mjs [options]

Validate the Catalog data, apply migrations to a remote D1 database, and
import every Site. Re-running the command leaves the same Sites with no
duplicate Sites.

Options:
  --database-id <id>  Remote D1 database ID (default: SPARKDOT_D1_DATABASE_ID)
  --input <path>      Catalog JSON file (default: src/data/sites.json)
  --help              Show this help
`

function formatPath(path) {
  const relativePath = relative(projectRoot, path)
  return relativePath && !relativePath.startsWith('..') ? relativePath : path
}

function parseArgs(argv) {
  const options = {
    databaseId: process.env.SPARKDOT_D1_DATABASE_ID,
    inputPath: defaultInputPath,
    help: false,
  }

  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index]
    if (argument === '--help' || argument === '-h') {
      options.help = true
      continue
    }
    if (argument === '--database-id' || argument === '--input') {
      const value = argv[index + 1]
      if (!value) throw new Error(`${argument} requires a value`)
      index += 1
      if (argument === '--database-id') options.databaseId = value
      else options.inputPath = resolve(process.cwd(), value)
      continue
    }
    if (argument.startsWith('--database-id=')) {
      const value = argument.slice('--database-id='.length)
      if (!value) throw new Error('--database-id requires a value')
      options.databaseId = value
      continue
    }
    if (argument.startsWith('--input=')) {
      const value = argument.slice('--input='.length)
      if (!value) throw new Error('--input requires a value')
      options.inputPath = resolve(process.cwd(), value)
      continue
    }
    throw new Error(`Unknown argument: ${argument}`)
  }

  if (!options.help && (!options.databaseId || !options.databaseId.trim())) {
    throw new Error(
      'missing remote D1 database ID: pass --database-id or set SPARKDOT_D1_DATABASE_ID',
    )
  }

  options.databaseId = options.databaseId?.trim()
  return options
}

function executeRemoteSql(databaseId, sql) {
  const stdout = runCf(['d1', 'raw', databaseId, '--sql', sql])
  return parseCfJsonResults(stdout)
}

function queryRemoteRows(databaseId, sql) {
  const [result] = executeRemoteSql(databaseId, sql)
  return rowsToObjects(result)
}

function applyRemoteMigrations(databaseId) {
  runCf(['d1', 'migrations', 'apply', databaseId, '--dir', migrationsDirectory])
}

function main() {
  let options
  try {
    options = parseArgs(process.argv.slice(2))
  } catch (error) {
    console.error(
      `Remote D1 import aborted: ${error instanceof Error ? error.message : String(error)}`,
    )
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
      `Remote D1 import aborted: could not read ${formatPath(options.inputPath)}: ${error instanceof Error ? error.message : String(error)}`,
    )
    process.exitCode = 1
    return
  }

  const issues = validateCatalogSites(catalog)
  if (issues.length > 0) {
    console.error(
      `Remote D1 import aborted: ${issues.length} validation issue(s) in ${formatPath(options.inputPath)}:`,
    )
    for (const issue of issues) console.error(`- ${issue}`)
    process.exitCode = 1
    return
  }

  const databaseId = options.databaseId
  try {
    console.log(`Validated ${catalog.length} Sites from ${formatPath(options.inputPath)}.`)
    applyRemoteMigrations(databaseId)
    console.log(`Applied D1 migrations to remote database ${databaseId}.`)
    executeRemoteSql(databaseId, buildImportSql(catalog))

    const storedRows = queryRemoteRows(
      databaseId,
      'SELECT id, url FROM sites ORDER BY id',
    )
    if (storedRows.length !== catalog.length) {
      throw new Error(
        `Expected ${catalog.length} Sites in remote D1, found ${storedRows.length}`,
      )
    }
    const storedIds = new Set(storedRows.map((row) => String(row.id)))
    const missingSites = catalog.filter((site) => !storedIds.has(site.id))
    if (missingSites.length > 0) {
      throw new Error(
        `Remote D1 is missing Site IDs: ${missingSites.map((site) => site.id).join(', ')}`,
      )
    }
    const storedUrls = new Set(storedRows.map((row) => String(row.url)))
    if (storedUrls.size !== storedRows.length) {
      throw new Error(
        `Remote D1 contains duplicate Site URLs: ${storedRows.length} Sites, ${storedUrls.size} unique URLs`,
      )
    }
    console.log(
      `Imported ${catalog.length} Sites into remote D1 and verified ${storedRows.length} rows with unique URLs.`,
    )
  } catch (error) {
    console.error(
      `Remote D1 import failed: ${error instanceof Error ? error.message : String(error)}`,
    )
    process.exitCode = 1
  }
}

const isEntrypoint =
  process.argv[1] !== undefined &&
  pathToFileURL(resolve(process.argv[1])).href === import.meta.url

if (isEntrypoint) main()
