import { Link } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { SparkIcon } from './auth/brand-lockup'
import { SiteFooter, SiteHeader } from './site-chrome'

function StatusPage({
  kicker,
  title,
  description,
  alert = false,
  children,
}: {
  kicker: string
  title: string
  description: string
  alert?: boolean
  children: ReactNode
}) {
  return (
    <div className="app-shell catalog-unavailable-shell">
      <SiteHeader />
      <main className="catalog-unavailable page-width">
        <section
          className="catalog-unavailable-panel"
          role={alert ? 'alert' : undefined}
          aria-labelledby="route-status-title"
        >
          <span className="catalog-unavailable-icon" aria-hidden="true">
            <SparkIcon />
          </span>
          <p className="section-kicker">{kicker}</p>
          <h1 id="route-status-title">{title}</h1>
          <p>{description}</p>
          <div className="route-status-actions">{children}</div>
        </section>
      </main>
      <SiteFooter />
    </div>
  )
}

export function NotFoundPage() {
  return (
    <StatusPage
      kicker="404 / PAGE MISSING"
      title="页面不存在"
      description="你访问的地址不存在或已被移动。返回资源库，继续浏览精选站点。"
    >
      <Link className="route-status-action" to="/">
        返回资源库
      </Link>
    </StatusPage>
  )
}

export function RouteErrorPage() {
  return (
    <StatusPage
      alert
      kicker="PAGE UNAVAILABLE"
      title="页面暂时无法加载"
      description="页面遇到了意外问题，请稍后刷新页面重试。"
    >
      <button className="route-status-action" type="button" onClick={() => window.location.reload()}>
        刷新重试
      </button>
      <Link className="route-status-action route-status-action-secondary" to="/">
        返回资源库
      </Link>
    </StatusPage>
  )
}
