import { env } from 'cloudflare:workers'
import type { Site } from '../catalog/site'

const siteColumns = {
  id: 'id',
  name: 'name',
  url: 'url',
  domain: 'domain',
  category: 'category',
  description: 'description',
  useCase: 'use_case',
  tags: 'tags',
  paid: 'paid',
} as const satisfies Record<keyof Site, string>

type SiteRow = {
  [Field in keyof typeof siteColumns as (typeof siteColumns)[Field]]:
    Field extends 'paid' ? number : string
}

export async function readCatalog(): Promise<Site[]> {
  const catalogDb = env.CATALOG_DB
  if (!catalogDb) {
    throw new Error('The CATALOG_DB D1 binding is not configured')
  }
  const { results } = await catalogDb
    .prepare(
      `SELECT ${Object.values(siteColumns).join(', ')}
       FROM sites
       ORDER BY rowid`,
    )
    .all<SiteRow>()

  if (results.length === 0) {
    throw new Error('The Catalog contains no Sites')
  }

  return results.map((row) => ({
    id: row[siteColumns.id],
    name: row[siteColumns.name],
    url: row[siteColumns.url],
    domain: row[siteColumns.domain],
    category: row[siteColumns.category],
    description: row[siteColumns.description],
    useCase: row[siteColumns.useCase],
    tags: JSON.parse(row[siteColumns.tags]) as string[],
    paid: row[siteColumns.paid] === 1,
  }))
}
