import { createFileRoute } from '@tanstack/react-router'
import { env } from 'cloudflare:workers'
import { buildSitemapXml, type PublicBaseEnv } from '../server/crawl-resources'

export const Route = createFileRoute('/sitemap.xml')({
  server: {
    handlers: {
      GET: async () =>
        new Response(buildSitemapXml(env as unknown as PublicBaseEnv), {
          headers: { 'content-type': 'application/xml; charset=utf-8' },
        }),
    },
  },
})
