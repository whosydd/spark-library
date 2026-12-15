import { bindings, defineConfig } from 'cf/config'

/**
 * Worker names for the modes the app is built and deployed in. The mode is
 * selected with Vite's `--mode` flag (or `cf deploy --mode`), so development,
 * preview and production never point at the same Worker.
 */
const workerNames = {
  development: 'sparkdot-dev',
  preview: 'sparkdot-preview',
  production: 'sparkdot',
} as const

const localDatabaseId = '29a1b2c3-d4e5-4f6a-8b7c-9d0e1f2a3b4c'

export default defineConfig((ctx) => {
  const mode = ctx.mode ?? 'production'

  return {
    worker: {
      name: workerNames[mode as keyof typeof workerNames] ?? `sparkdot-${mode}`,
      compatibilityDate: '2026-12-08',
      compatibilityFlags: ['nodejs_compat'],
      entrypoint: '@tanstack/react-start/server-entry',
      observability: { enabled: true },
      env: {
        CATALOG_DB: bindings.d1({ id: localDatabaseId }),
      },
    },
  }
})
