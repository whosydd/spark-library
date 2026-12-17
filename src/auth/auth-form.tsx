import type { ReactNode } from 'react'
import { AuthShell } from './auth-shell'

export function AuthPanel({
  kickerSuffix,
  title,
  lead,
  notice,
  error,
  children,
}: {
  kickerSuffix: string
  title: string
  lead: string
  notice?: string | null
  error?: string | null
  children: ReactNode
}) {
  return (
    <AuthShell>
      <section className="auth-panel" aria-labelledby="auth-title">
        <p className="section-kicker">
          ACCOUNT <span>/ {kickerSuffix}</span>
        </p>
        <h1 id="auth-title">{title}</h1>
        <p className="auth-lead">{lead}</p>
        {notice && (
          <p className="auth-notice" role="status">
            {notice}
          </p>
        )}
        {error && (
          <p className="auth-error" role="alert">
            {error}
          </p>
        )}
        {children}
      </section>
    </AuthShell>
  )
}

export function AuthTextField({
  id,
  label,
  name,
  type,
  autoComplete,
  value,
  onChange,
  hint,
}: {
  id: string
  label: string
  name: string
  type: 'email' | 'password'
  autoComplete: string
  value: string
  onChange: (value: string) => void
  hint?: string
}) {
  const hintId = hint ? `${id}-hint` : undefined

  return (
    <div className="auth-field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        name={name}
        type={type}
        autoComplete={autoComplete}
        required
        aria-describedby={hintId}
        value={value}
        onChange={(event) => onChange(event.currentTarget.value)}
      />
      {hint && (
        <p className="auth-hint" id={hintId}>
          {hint}
        </p>
      )}
    </div>
  )
}
