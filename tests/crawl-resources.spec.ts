import { expect, test } from '@playwright/test'
import { buildRobotsTxt, buildSitemapXml, readPublicBaseUrl } from '../src/server/crawl-resources'

const configuredBase = 'https://sparkdot.example.com'
const configuredEnv = { BETTER_AUTH_URL: configuredBase }
const missingBaseEnv = {}

const expectedRobotsRules = [
  'User-agent: *',
  'Allow: /',
  'Disallow: /api/',
  'Disallow: /account',
  'Disallow: /moderation',
  'Disallow: /submit',
  'Disallow: /forgot-password',
  'Disallow: /reset-password',
]

test('serves robots.txt with the agreed crawl rules and no Sitemap line without a configured base', async ({
  request,
}) => {
  const response = await request.get('/robots.txt', { headers: { 'X-Forwarded-Host': 'spoofed.example' } })

  expect(response.status()).toBe(200)
  expect(response.headers()['content-type']).toContain('text/plain')
  const body = await response.text()
  expect(body).toBe(`${expectedRobotsRules.join('\n')}\n`)
  expect(body).not.toContain('Disallow: /login')
  expect(body).not.toContain('Disallow: /register')
  expect(body).not.toContain('Sitemap:')
  expect(body).not.toContain('spoofed.example')
  expect(body).not.toContain('127.0.0.1')
})

test('serves a valid empty sitemap.xml without a configured base and ignores the request Host', async ({ request }) => {
  const response = await request.get('/sitemap.xml', { headers: { 'X-Forwarded-Host': 'spoofed.example' } })

  expect(response.status()).toBe(200)
  expect(response.headers()['content-type']).toContain('application/xml')
  const body = await response.text()
  expect(body).toBe(
    '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"></urlset>\n',
  )
  expect(body).not.toContain('<loc>')
  expect(body).not.toContain('spoofed.example')
  expect(body).not.toContain('127.0.0.1')
})

test('reads the public base URL from BETTER_AUTH_URL and degrades when it is missing', () => {
  expect(readPublicBaseUrl(configuredEnv)).toBe(configuredBase)
  expect(readPublicBaseUrl({ BETTER_AUTH_URL: `${configuredBase}/` })).toBe(configuredBase)
  expect(readPublicBaseUrl({ BETTER_AUTH_URL: '   ' })).toBeNull()
  expect(readPublicBaseUrl(missingBaseEnv)).toBeNull()
})

test('lists only the Catalog root under the configured BETTER_AUTH_URL in sitemap.xml', () => {
  const body = buildSitemapXml(configuredEnv)

  expect(body).toBe(
    [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
      '  <url>',
      `    <loc>${configuredBase}/</loc>`,
      '  </url>',
      '</urlset>',
      '',
    ].join('\n'),
  )
  const locs = [...body.matchAll(/<loc>(.*?)<\/loc>/g)].map((match) => match[1])
  expect(locs).toEqual([`${configuredBase}/`])
  expect(locs[0]).not.toContain('?')
  expect(body).not.toMatch(
    /\/login|\/register|\/submit|\/moderation|\/account|\/forgot-password|\/reset-password|\/api\//,
  )
  expect(body).not.toContain('site-preview')
})

test('includes the configured Sitemap line in robots.txt', () => {
  const body = buildRobotsTxt(configuredEnv)

  expect(body).toBe(`${expectedRobotsRules.join('\n')}\n\nSitemap: ${configuredBase}/sitemap.xml\n`)
})
