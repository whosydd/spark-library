export type PublicBaseEnv = {
  BETTER_AUTH_URL?: string
}

const crawlRules = [
  'User-agent: *',
  'Allow: /',
  'Disallow: /api/',
  'Disallow: /account',
  'Disallow: /moderation',
  'Disallow: /submit',
  'Disallow: /forgot-password',
  'Disallow: /reset-password',
]

const sitemapNamespace = 'http://www.sitemaps.org/schemas/sitemap/0.9'

function escapeXml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;')
}

export function readPublicBaseUrl(runtimeEnv: PublicBaseEnv): string | null {
  const configured = runtimeEnv.BETTER_AUTH_URL?.trim()
  if (!configured) return null

  let parsed: URL
  try {
    parsed = new URL(configured)
  } catch {
    return null
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null

  return configured.replace(/\/+$/, '')
}

export function buildRobotsTxt(runtimeEnv: PublicBaseEnv): string {
  const baseUrl = readPublicBaseUrl(runtimeEnv)
  const lines = [...crawlRules]
  if (baseUrl) lines.push('', `Sitemap: ${baseUrl}/sitemap.xml`)
  return `${lines.join('\n')}\n`
}

export function buildSitemapXml(runtimeEnv: PublicBaseEnv): string {
  const baseUrl = readPublicBaseUrl(runtimeEnv)
  if (!baseUrl) {
    return ['<?xml version="1.0" encoding="UTF-8"?>', `<urlset xmlns="${sitemapNamespace}"></urlset>`, ''].join('\n')
  }

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<urlset xmlns="${sitemapNamespace}">`,
    '  <url>',
    `    <loc>${escapeXml(`${baseUrl}/`)}</loc>`,
    '  </url>',
    '</urlset>',
    '',
  ].join('\n')
}
