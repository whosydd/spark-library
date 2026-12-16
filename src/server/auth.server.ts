import { betterAuth } from 'better-auth'
import { tanstackStartCookies } from 'better-auth/tanstack-start'
import { env } from 'cloudflare:workers'
import { DEFAULT_USER_ROLE, resolveUserRole, type UserRole } from '../auth/roles'

type AuthRuntimeEnv = {
  CATALOG_DB?: D1Database
  BETTER_AUTH_SECRET?: string
  BETTER_AUTH_URL?: string
}

const runtimeEnv = env as unknown as AuthRuntimeEnv
const catalogDb = runtimeEnv.CATALOG_DB
const isProductionBuild = import.meta.env.PROD
const authSecret = runtimeEnv.BETTER_AUTH_SECRET

if (!catalogDb) {
  throw new Error('The CATALOG_DB D1 binding is not configured')
}

if (isProductionBuild && (!authSecret || authSecret.length < 32)) {
  throw new Error('BETTER_AUTH_SECRET must be configured with at least 32 characters for production builds')
}

export const auth = betterAuth({
  appName: 'SparkDot',
  database: catalogDb,
  ...(authSecret ? { secret: authSecret } : {}),
  ...(runtimeEnv.BETTER_AUTH_URL ? { baseURL: runtimeEnv.BETTER_AUTH_URL } : {}),
  emailAndPassword: {
    enabled: true,
  },
  user: {
    additionalFields: {
      role: {
        type: 'string',
        required: false,
        defaultValue: DEFAULT_USER_ROLE,
        input: false,
      },
    },
  },
  rateLimit: {
    enabled: isProductionBuild,
  },
  advanced: {
    useSecureCookies: isProductionBuild,
    ipAddress: {
      ipAddressHeaders: ['cf-connecting-ip'],
    },
  },
  plugins: [tanstackStartCookies()],
})

export type DomainSession = {
  user: {
    id: string
    name: string
    email: string
    role: UserRole
  }
}

export async function readAuthSession(headers: Headers): Promise<DomainSession | null> {
  const session = await auth.api.getSession({ headers })
  if (!session) return null

  return {
    user: {
      id: session.user.id,
      name: session.user.name,
      email: session.user.email,
      role: resolveUserRole(session.user.role),
    },
  }
}
