import sites from '../data/sites.json'
import type { Site } from '../catalog/site'

export async function readCatalog(): Promise<Site[]> {
  return sites
}
