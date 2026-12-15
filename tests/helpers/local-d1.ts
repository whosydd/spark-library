import { spawnSync } from 'node:child_process'
import { join } from 'node:path'
import process from 'node:process'
import { fileURLToPath, pathToFileURL } from 'node:url'

const projectRoot = fileURLToPath(new URL('../..', import.meta.url))
const initScript = join(projectRoot, 'scripts', 'init-local-d1.mjs')

export function prepareLocalD1StateDirectory(name: string): string {
  const stateDirectory = join(projectRoot, '.cloudflare', name)
  const result = spawnSync(process.execPath, [initScript, '--persist-to', stateDirectory], {
    cwd: projectRoot,
    encoding: 'utf8',
  })
  if (result.status !== 0) {
    throw new Error(
      `Could not initialize isolated local D1:\n${result.stderr || result.stdout}`,
    )
  }
  return stateDirectory
}

export async function runLocalD1Sql(sql: string): Promise<Record<string, unknown>[]> {
  const stateDirectory = process.env.SPARKDOT_D1_STATE_DIR
  if (!stateDirectory) {
    throw new Error('SPARKDOT_D1_STATE_DIR is not set for the local D1 test database')
  }

  const { CF_BIN, LOCAL_DATABASE_ID, rowsToObjects } = (await import(
    pathToFileURL(initScript).href
  )) as {
    CF_BIN: string
    LOCAL_DATABASE_ID: string
    rowsToObjects: (result: unknown) => Record<string, unknown>[]
  }

  const result = spawnSync(
    CF_BIN,
    [
      'd1',
      'raw',
      LOCAL_DATABASE_ID,
      '--local',
      '--persist-to',
      stateDirectory,
      '--sql',
      sql,
    ],
    { cwd: projectRoot, encoding: 'utf8' },
  )
  if (result.status !== 0) {
    throw new Error(`Local D1 statement failed:\n${result.stderr || result.stdout}`)
  }

  const statements = JSON.parse(result.stdout) as Array<{
    success: boolean
    errors?: unknown
    results: unknown
  }>
  return statements.flatMap((statement) => {
    if (!statement.success) {
      throw new Error(`Local D1 statement failed: ${JSON.stringify(statement.errors)}`)
    }
    return rowsToObjects(statement)
  })
}
