import { Link } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { SiteFooter, SiteHeader } from '../site-chrome'

export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div className="app-shell auth-shell">
      <SiteHeader>
        <Link className="header-jump" to="/">
          返回资源库
        </Link>
      </SiteHeader>
      <main className="auth-main page-width">{children}</main>
      <SiteFooter />
    </div>
  )
}
