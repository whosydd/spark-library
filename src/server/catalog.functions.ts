import { createServerFn } from '@tanstack/react-start'
import { readCatalog } from './catalog.server'

export const getCatalog = createServerFn({ method: 'GET' }).handler(async () => readCatalog())
