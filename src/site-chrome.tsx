import type { ReactNode } from 'react'
import { AccountNav } from './auth/account-nav'
import { BrandLockup } from './auth/brand-lockup'

export function SiteHeader({ children }: { children?: ReactNode }) {
  return (
    <header className="site-header">
      <div className="header-inner">
        <BrandLockup />
        {children}
        <AccountNav />
      </div>
    </header>
  )
}

export function SiteFooter({ children }: { children?: ReactNode }) {
  return (
    <footer className="site-footer page-width">
      <BrandLockup footer />
      <p>为每一次创造，收藏一点好灵感。</p>
      {children}
    </footer>
  )
}
