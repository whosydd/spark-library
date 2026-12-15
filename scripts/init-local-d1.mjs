import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { LOCAL_DATABASE_ID } from './local-d1.mjs'
import {
  buildImportSql,
  createCfRunner,
  EXPECTED_SITE_COUNT,
  normalizeUrl,
  parseCatalogArgs,
  parseCfJsonResults,
  resolveCfBin,
  rowsToObjects,
  runCatalogImportCli,
  SITE_COLUMNS,
  sqlLiteral,
  validateCatalogSites,
} from './d1-catalog.mjs'

export {
  LOCAL_DATABASE_ID,
  EXPECTED_SITE_COUNT,
  SITE_COLUMNS,
  buildImportSql,
  normalizeUrl,
  parseCfJsonResults,
  rowsToObjects,
  sqlLiteral,
  validateCatalogSites,
}

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const migrationsDirectory = join(projectRoot, 'migrations')
export const CF_BIN = resolveCfBin(projectRoot)

const usage = `Usage: node scripts/init-local-d1.mjs [options]

Validate the Catalog data, apply migrations to the local D1 database, and
import every Site. Re-running the command leaves the same Sites with no
duplicate Sites.

Options:
  --input <path>       Catalog JSON file (default: src/data/sites.json)
  --persist-to <dir>   Local D1 state directory (default: .cloudflare/state)
  --help               Show this help
`

function persistArgs(persistTo) {
  return persistTo === undefined ? [] : ['--persist-to', persistTo]
}

function parseArgs(argv) {
  return parseCatalogArgs(argv, { projectRoot, allowPersistTo: true })
}

function createLocalTarget(persistTo) {
  const runCf = createCfRunner(projectRoot)
  const persist = persistArgs(persistTo)
  return {
    label: `local database ${LOCAL_DATABASE_ID}`,
    applyMigrations() {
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
        ...persist,
      ])
    },
    executeSql(sql) {
      return parseCfJsonResults(
        runCf([
          'd1',
          'raw',
          LOCAL_DATABASE_ID,
          '--local',
          '--mode',
          'development',
          ...persist,
          '--sql',
          sql,
        ]),
      )
    },
  }
}

export function executeSql(sql, persistTo) {
  return createLocalTarget(persistTo).executeSql(sql)
}

function main() {
  runCatalogImportCli({
    projectRoot,
    usage,
    errorPrefix: 'D1 catalog import',
    parseOptions: parseArgs,
    createTarget: (options) => createLocalTarget(options.persistTo),
  })
}

const isEntrypoint =
  process.argv[1] !== undefined &&
  pathToFileURL(resolve(process.argv[1])).href === import.meta.url

if (isEntrypoint) main()
