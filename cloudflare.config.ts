import { defineConfig } from 'cf/config'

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

export default defineConfig((ctx) => {
  const mode = ctx.mode ?? 'production'

  return {
    worker: {
      name: workerNames[mode as keyof typeof workerNames] ?? `sparkdot-${mode}`,
      compatibilityDate: '2026-12-08',
      compatibilityFlags: ['nodejs_compat'],
      entrypoint: '@tanstack/react-start/server-entry',
      observability: { enabled: true },
    },
  }
})
