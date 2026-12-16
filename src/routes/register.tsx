import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, createFileRoute, redirect } from '@tanstack/react-router'
import { AuthShell } from '../auth/auth-shell'
import { authClient } from '../auth/client'
import { registerErrorMessage } from '../auth/form-errors'
import { safeRedirectPath } from '../auth/redirect'

type RegisterSearch = {
  redirect?: string
}

const validateSearch = (search: Record<string, unknown>): RegisterSearch => ({
  redirect: safeRedirectPath(search.redirect),
})

export const Route = createFileRoute('/register')({
  validateSearch,
  beforeLoad: ({ context, search }) => {
    if (context.session) {
      throw redirect({ href: search.redirect ?? '/' })
    }
  },
  component: RegisterPage,
})

function RegisterPage() {
  const search = Route.useSearch()
  const redirectTarget = search.redirect ?? '/'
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
      const normalizedEmail = email.trim()
      const result = await authClient.signUp.email({
        name: normalizedEmail.split('@')[0] || 'SparkDot 用户',
        email: normalizedEmail,
        password,
      })
      if (result.error) {
        setError(registerErrorMessage(result.error))
        setPending(false)
        return
      }
      window.location.assign(redirectTarget)
    } catch {
      setError(registerErrorMessage(null))
      setPending(false)
    }
  }

  return (
    <AuthShell>
      <section className="auth-panel" aria-labelledby="register-title">
        <p className="section-kicker">ACCOUNT <span>/ SIGN UP</span></p>
        <h1 id="register-title">注册</h1>
        <p className="auth-lead">用邮箱和密码建立 SparkDot 账号，之后可以提交站点并查看审核状态。</p>
        {error && <p className="auth-error" role="alert">{error}</p>}
        <form className="auth-form" onSubmit={handleSubmit}>
          <div className="auth-field">
            <label htmlFor="register-email">邮箱</label>
            <input
              id="register-email"
              name="email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(event) => setEmail(event.currentTarget.value)}
            />
          </div>
          <div className="auth-field">
            <label htmlFor="register-password">密码</label>
            <input
              id="register-password"
              name="password"
              type="password"
              autoComplete="new-password"
              required
              aria-describedby="register-password-hint"
              value={password}
              onChange={(event) => setPassword(event.currentTarget.value)}
            />
            <p className="auth-hint" id="register-password-hint">密码至少需要 8 个字符。</p>
          </div>
          <button className="auth-submit" type="submit" disabled={pending}>注册</button>
        </form>
        <p className="auth-switch">
          已有账号？
          <Link to="/login" search={search.redirect ? { redirect: search.redirect } : {}}>直接登录</Link>
        </p>
      </section>
    </AuthShell>
  )
}
