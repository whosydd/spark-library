import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, createFileRoute, redirect } from '@tanstack/react-router'
import { AuthShell } from '../auth/auth-shell'
import { authClient } from '../auth/client'
import { loginErrorMessage } from '../auth/form-errors'
import { safeRedirectPath } from '../auth/redirect'

type LoginSearch = {
  redirect?: string
}

const validateSearch = (search: Record<string, unknown>): LoginSearch => ({
  redirect: safeRedirectPath(search.redirect),
})

export const Route = createFileRoute('/login')({
  validateSearch,
  beforeLoad: ({ context, search }) => {
    if (context.session) {
      throw redirect({ href: search.redirect ?? '/' })
    }
  },
  component: LoginPage,
})

function LoginPage() {
  const search = Route.useSearch()
  const redirectTarget = search.redirect ?? '/'
  const notice = search.redirect?.startsWith('/submit')
    ? '请先登录后提交站点。'
    : search.redirect?.startsWith('/moderation')
      ? '请先登录后访问审核队列。'
      : null
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (pending) return
    setPending(true)
    setError(null)
    try {
      const result = await authClient.signIn.email({ email: email.trim(), password })
      if (result.error) {
        setError(loginErrorMessage(result.error))
        setPending(false)
        return
      }
      window.location.assign(redirectTarget)
    } catch {
      setError(loginErrorMessage(null))
      setPending(false)
    }
  }

  return (
    <AuthShell>
      <section className="auth-panel" aria-labelledby="login-title">
        <p className="section-kicker">ACCOUNT <span>/ SIGN IN</span></p>
        <h1 id="login-title">登录</h1>
        <p className="auth-lead">登录后可使用站点提交并查看自己的提交状态。</p>
        {notice && <p className="auth-notice" role="status">{notice}</p>}
        {error && <p className="auth-error" role="alert">{error}</p>}
        <form className="auth-form" onSubmit={handleSubmit}>
          <div className="auth-field">
            <label htmlFor="login-email">邮箱</label>
            <input
              id="login-email"
              name="email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(event) => setEmail(event.currentTarget.value)}
            />
          </div>
          <div className="auth-field">
            <label htmlFor="login-password">密码</label>
            <input
              id="login-password"
              name="password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(event) => setPassword(event.currentTarget.value)}
            />
          </div>
          <button className="auth-submit" type="submit" disabled={pending}>登录</button>
        </form>
        <p className="auth-switch">
          还没有账号？
          <Link to="/register" search={search.redirect ? { redirect: search.redirect } : {}}>注册新账号</Link>
        </p>
      </section>
    </AuthShell>
  )
}
