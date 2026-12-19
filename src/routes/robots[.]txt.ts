import { createFileRoute } from '@tanstack/react-router'
import { env } from 'cloudflare:workers'
import { buildRobotsTxt, type PublicBaseEnv } from '../server/crawl-resources'

export const Route = createFileRoute('/robots.txt')({
  server: {
    handlers: {
      GET: async () =>
        new Response(buildRobotsTxt(env as unknown as PublicBaseEnv), {
          headers: { 'content-type': 'text/plain; charset=utf-8' },
        }),
    },
  },
})
