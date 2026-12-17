import { HeadContent, Scripts, createRootRoute } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import appCss from '../styles.css?url'
import figmaCss from '../figma-workspace.css?url'
import featuredCarouselCss from '../featured-carousel.css?url'
import mobileCatalogCss from '../mobile-catalog.css?url'
import mobilePreviewCss from '../mobile-preview.css?url'
import authCss from '../auth.css?url'
import { NotFoundPage, RouteErrorPage } from '../route-status'
import { getSession } from '../server/auth.functions'

export const Route = createRootRoute({
  beforeLoad: async () => ({ session: await getSession() }),
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { title: 'SparkDot — 设计灵感资源库' },
      {
        name: 'description',
        content: '把精选的 UI 组件、动效、配色与设计灵感收进一个可搜索的资源库。',
      },
      { name: 'theme-color', content: '#10110f' },
    ],
    links: [
      { rel: 'stylesheet', href: appCss },
      { rel: 'stylesheet', href: figmaCss },
      { rel: 'stylesheet', href: featuredCarouselCss },
      { rel: 'stylesheet', href: mobileCatalogCss },
      { rel: 'stylesheet', href: mobilePreviewCss },
      { rel: 'stylesheet', href: authCss },
    ],
  }),
  shellComponent: RootDocument,
  notFoundComponent: NotFoundPage,
  errorComponent: RouteErrorPage,
})

function RootDocument({ children }: { children: ReactNode }) {
  return (
    <html lang="zh-CN">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  )
}
