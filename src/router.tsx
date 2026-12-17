import { createRouter as createTanStackRouter } from '@tanstack/react-router'
import { RouteErrorPage } from './route-status'
import { routeTree } from './routeTree.gen'

export function getRouter() {
  return createTanStackRouter({
    routeTree,
    scrollRestoration: true,
    defaultPreload: 'intent',
    defaultPreloadStaleTime: 0,
    // Each child route match (including future routes) renders its own error boundary from this
    // shared default; __root also sets errorComponent explicitly for root-level failures.
    defaultErrorComponent: RouteErrorPage,
  })
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof getRouter>
  }
}
