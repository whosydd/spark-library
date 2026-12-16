import { createServerFn } from '@tanstack/react-start'
import { getRequestHeaders } from '@tanstack/react-start/server'
import { readAuthSession } from './auth.server'

export const getSession = createServerFn({ method: 'GET' }).handler(async () => {
  try {
    return await readAuthSession(getRequestHeaders())
  } catch (error) {
    console.error('Session unavailable', error)
    return null
  }
})

export const getSubmissionAccess = createServerFn({ method: 'GET' }).handler(async () => {
  const session = await readAuthSession(getRequestHeaders())
  if (!session) return { status: 'anonymous' as const }
  return { status: 'registered' as const, user: session.user }
})

export const getModerationAccess = createServerFn({ method: 'GET' }).handler(async () => {
  const session = await readAuthSession(getRequestHeaders())
  if (!session) return { status: 'anonymous' as const }
  if (session.user.role !== 'reviewer') return { status: 'forbidden' as const }
  return { status: 'reviewer' as const, user: session.user }
})
