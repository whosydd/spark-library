export function safeRedirectPath(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  if (!value.startsWith('/') || value.startsWith('//') || value.includes('\\')) return undefined

  try {
    const url = new URL(value, 'http://sparkdot.local')
    if (url.origin !== 'http://sparkdot.local') return undefined
    if (url.pathname === '/login' || url.pathname === '/register') return undefined
    return `${url.pathname}${url.search}${url.hash}`
  } catch {
    return undefined
  }
}
