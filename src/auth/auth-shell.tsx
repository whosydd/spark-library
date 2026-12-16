import type { ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { AccountNav } from './account-nav'
import { BrandLockup } from './brand-lockup'

export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div className="app-shell auth-shell">
      <header className="site-header">
        <div className="header-inner">
          <BrandLockup />
          <Link className="header-jump" to="/">返回资源库</Link>
          <AccountNav />
        </div>
      </header>
      <main className="auth-main page-width">{children}</main>
      <footer className="site-footer page-width">
        <BrandLockup footer />
        <p>为每一次创造，收藏一点好灵感。</p>
      </footer>
    </div>
  )
}
