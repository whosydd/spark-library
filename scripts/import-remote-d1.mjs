import { dirname, resolve } from 'node:path'
import process from 'node:process'
import { fileURLToPath, pathToFileURL } from 'node:url'
import {
  createRemoteD1Target,
  parseCatalogArgs,
  runCatalogImportCli,
} from './d1-catalog.mjs'

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')

const usage = `Usage: node scripts/import-remote-d1.mjs [options]

Validate the Catalog data, apply migrations to a remote D1 database, and
import every Site. Re-running the command leaves the same Sites with no
duplicate Sites.

Options:
  --database-id <id>  Remote D1 database ID (default: SPARKDOT_D1_DATABASE_ID)
  --input <path>      Catalog JSON file (default: src/data/sites.json)
  --help              Show this help
`

function parseArgs(argv) {
  return parseCatalogArgs(argv, {
    projectRoot,
    allowDatabaseId: true,
    defaultDatabaseId: process.env.SPARKDOT_D1_DATABASE_ID,
  })
}

function main() {
  runCatalogImportCli({
    projectRoot,
    usage,
    errorPrefix: 'Remote D1 import',
    parseOptions: parseArgs,
    createTarget: (options) => createRemoteD1Target(projectRoot, options.databaseId),
  })
}

const isEntrypoint =
  process.argv[1] !== undefined &&
  pathToFileURL(resolve(process.argv[1])).href === import.meta.url

if (isEntrypoint) main()
