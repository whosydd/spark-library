import { dirname, resolve } from 'node:path'
import process from 'node:process'
import { fileURLToPath, pathToFileURL } from 'node:url'
import {
  createRemoteD1Target,
  parseCatalogArgs,
  prepareCatalogCommand,
  readStoredSites,
  verifyStoredSites,
} from './d1-catalog.mjs'

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const defaultUrl = 'https://sparkdot.sparkdot.workers.dev/'

const usage = `Usage: node scripts/verify-online-catalog.mjs [options]

Verify the deployed Worker homepage and its D1 database serve the same 295
Sites as src/data/sites.json.

Options:
  --url <url>         Homepage URL (default: ${defaultUrl})
  --database-id <id>  Remote D1 database ID (default: SPARKDOT_D1_DATABASE_ID)
  --input <path>      Catalog JSON file (default: src/data/sites.json)
  --help              Show this help
`

function parseArgs(argv) {
  return parseCatalogArgs(argv, {
    projectRoot,
    allowDatabaseId: true,
    allowUrl: true,
    defaultDatabaseId: process.env.SPARKDOT_D1_DATABASE_ID,
    defaultUrl,
  })
}

function decodeHtmlAttribute(value) {
  return value.replace(
    /&(#x[0-9a-f]+|#[0-9]+|amp|quot|apos|lt|gt);/gi,
    (entity, code) => {
      const lowerCode = code.toLowerCase()
      if (lowerCode === 'amp') return '&'
      if (lowerCode === 'quot') return '"'
      if (lowerCode === 'apos') return "'"
      if (lowerCode === 'lt') return '<'
      if (lowerCode === 'gt') return '>'
      if (lowerCode.startsWith('#x')) {
        return String.fromCodePoint(Number.parseInt(lowerCode.slice(2), 16))
      }
      if (lowerCode.startsWith('#')) {
        return String.fromCodePoint(Number.parseInt(lowerCode.slice(1), 10))
      }
      return entity
    },
  )
}

function extractSiteCardUrls(html) {
  const urls = []
  for (const match of html.matchAll(/<article class="site-card[\s\S]*?<\/article>/g)) {
    const link = match[0].match(/<a class="visit-link" href="([^"]+)"/)
    if (!link) throw new Error('A rendered Site card is missing its visit link')
    urls.push(decodeHtmlAttribute(link[1]))
  }
  return urls
}

function verifyHomepage(catalog, html, url) {
  const siteUrls = extractSiteCardUrls(html)
  if (siteUrls.length !== catalog.length) {
    throw new Error(
      `Online homepage ${url} rendered ${siteUrls.length} Site cards; expected ${catalog.length}`,
    )
  }

  const seen = new Set()
  const duplicates = new Set()
  for (const siteUrl of siteUrls) {
    if (seen.has(siteUrl)) duplicates.add(siteUrl)
    seen.add(siteUrl)
  }
  if (duplicates.size > 0) {
    throw new Error(
      `Online homepage ${url} contains duplicate Site URLs: ${[...duplicates].join(', ')}`,
    )
  }

  const expectedUrls = new Set(catalog.map((site) => site.url))
  const missingUrls = catalog.filter((site) => !seen.has(site.url)).map((site) => site.url)
  const unexpectedUrls = [...seen].filter((siteUrl) => !expectedUrls.has(siteUrl))
  if (missingUrls.length > 0 || unexpectedUrls.length > 0) {
    const details = []
    if (missingUrls.length > 0) details.push(`missing Site URLs: ${missingUrls.join(', ')}`)
    if (unexpectedUrls.length > 0) {
      details.push(`unexpected Site URLs: ${unexpectedUrls.join(', ')}`)
    }
    throw new Error(
      `Online homepage ${url} does not match the Catalog seed: ${details.join('; ')}`,
    )
  }

  return siteUrls.length
}

async function main() {
  const prepared = prepareCatalogCommand({
    projectRoot,
    argv: process.argv.slice(2),
    usage,
    errorPrefix: 'Online Catalog verification',
    parseOptions: parseArgs,
  })
  if (!prepared) return
  const { options, catalog } = prepared

  try {
    const response = await fetch(options.url, { signal: AbortSignal.timeout(30_000) })
    if (!response.ok) {
      throw new Error(`GET ${options.url} returned ${response.status}`)
    }
    const html = await response.text()
    const siteCount = verifyHomepage(catalog, html, options.url)

    const target = createRemoteD1Target(projectRoot, options.databaseId)
    const storedRows = readStoredSites(target)
    verifyStoredSites(catalog, storedRows, target.label)

    console.log(
      `Verified online Catalog at ${options.url}: ${siteCount} Site cards match the Catalog seed with unique Site URLs.`,
    )
    console.log(
      `Verified ${target.label}: ${storedRows.length} Sites match the Catalog seed with unique normalized Site URLs.`,
    )
  } catch (error) {
    console.error(
      `Online Catalog verification failed: ${error instanceof Error ? error.message : String(error)}`,
    )
    process.exitCode = 1
  }
}

const isEntrypoint =
  process.argv[1] !== undefined &&
  pathToFileURL(resolve(process.argv[1])).href === import.meta.url

if (isEntrypoint) await main()
