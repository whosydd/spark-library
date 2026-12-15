import { env } from 'cloudflare:workers'
import type { Site } from '../catalog/site'

type SiteRow = {
  id: string
  name: string
  url: string
  domain: string
  category: string
  description: string
  use_case: string
  tags: string
  paid: number
}

export async function readCatalog(): Promise<Site[]> {
  const { results } = await env.CATALOG_DB.prepare(
    `SELECT id, name, url, domain, category, description, use_case, tags, paid
     FROM sites
     ORDER BY rowid`,
  ).all<SiteRow>()

  return results.map((row) => ({
    id: row.id,
    name: row.name,
    url: row.url,
    domain: row.domain,
    category: row.category,
    description: row.description,
    useCase: row.use_case,
    tags: JSON.parse(row.tags) as string[],
    paid: row.paid === 1,
  }))
}
