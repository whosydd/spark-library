import { useState } from 'react'
import { Link, useRouteContext } from '@tanstack/react-router'
import { authClient } from './client'

function useSessionUser() {
  const { session } = useRouteContext({ from: '__root__' })
  return session?.user ?? null
}

export function AccountNav() {
  const user = useSessionUser()
  const [signingOut, setSigningOut] = useState(false)

  const handleSignOut = async () => {
    if (signingOut) return
    setSigningOut(true)
    try {
      const result = await authClient.signOut()
      if (result.error) {
        setSigningOut(false)
        return
      }
      window.location.assign('/')
    } catch {
      setSigningOut(false)
    }
  }

  return (
    <nav className="header-auth" aria-label="账号">
      {user ? (
        <>
          <Link className="header-auth-link" to="/submit">提交站点</Link>
          {user.role === 'reviewer' && (
            <Link className="header-auth-link" to="/moderation">审核队列</Link>
          )}
          <span className="header-auth-user" title={user.email}>{user.email}</span>
          <button className="header-auth-logout" type="button" onClick={handleSignOut} disabled={signingOut}>
            退出登录
          </button>
        </>
      ) : (
        <>
          <Link className="header-auth-link" to="/submit">提交站点</Link>
          <Link className="header-auth-link" to="/login">登录</Link>
          <Link className="header-auth-link is-primary" to="/register">注册</Link>
        </>
      )}
    </nav>
  )
}
