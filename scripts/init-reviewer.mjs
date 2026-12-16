import { randomUUID } from 'node:crypto'
import { dirname, join, resolve } from 'node:path'
import process from 'node:process'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { hashPassword } from 'better-auth/crypto'
import { LOCAL_DATABASE_ID } from './local-d1.mjs'
import {
  createCfRunner,
  parseCfJsonResults,
  rowsToObjects,
  sqlLiteral,
} from './d1-catalog.mjs'

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const migrationsDirectory = join(projectRoot, 'migrations')
const DEFAULT_PASSWORD_ENV = 'SPARKDOT_REVIEWER_PASSWORD'

const usage = `Usage: node scripts/init-reviewer.mjs --email <email> [options]

Create or promote a Reviewer account in the SparkDot D1 database. Re-running the
command for the same email leaves one Reviewer account with the Reviewer role.
New accounts use the password from SPARKDOT_REVIEWER_PASSWORD; existing accounts
only have their role updated.

Options:
  --email <email>       Reviewer email (required)
  --name <name>         Display name for a new account (default: email)
  --password-env <var>  Environment variable with the new-account password (default: ${DEFAULT_PASSWORD_ENV})
  --persist-to <dir>    Local D1 state directory
  --database-id <id>    Remote D1 database ID (default: SPARKDOT_D1_DATABASE_ID)
  --help                Show this help
`

function parseArgs(argv) {
  const options = {
    email: undefined,
    name: undefined,
    passwordEnv: DEFAULT_PASSWORD_ENV,
    persistTo: undefined,
    databaseId: undefined,
    help: false,
  }

  const valueOptions = new Set(['--email', '--name', '--password-env', '--persist-to', '--database-id'])
  const setOption = (flag, value) => {
    if (flag === '--email') options.email = value
    else if (flag === '--name') options.name = value
    else if (flag === '--password-env') options.passwordEnv = value
    else if (flag === '--persist-to') options.persistTo = resolve(process.cwd(), value)
    else if (flag === '--database-id') options.databaseId = value
  }

  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index]
    if (argument === '--help' || argument === '-h') {
      options.help = true
      continue
    }
    if (valueOptions.has(argument)) {
      const value = argv[index + 1]
      if (!value) throw new Error(`${argument} requires a value`)
      index += 1
      setOption(argument, value)
      continue
    }
    const equalsIndex = argument.indexOf('=')
    if (equalsIndex > 0) {
      const flag = argument.slice(0, equalsIndex)
      const value = argument.slice(equalsIndex + 1)
      if (valueOptions.has(flag)) {
        if (!value) throw new Error(`${flag} requires a value`)
        setOption(flag, value)
        continue
      }
    }
    throw new Error(`Unknown argument: ${argument}`)
  }

  return options
}

function validateOptions(options) {
  if (options.help) return undefined
  const email = options.email?.trim().toLowerCase()
  if (!email) throw new Error('missing --email')
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error(`invalid email address: ${options.email}`)
  }

  const envDatabaseId = process.env.SPARKDOT_D1_DATABASE_ID?.trim() || undefined
  const databaseId = (options.databaseId ?? envDatabaseId)?.trim() || undefined
  if (databaseId && options.persistTo) {
    throw new Error('use either --persist-to or --database-id, not both')
  }
  if (options.databaseId !== undefined && !databaseId) {
    throw new Error('--database-id requires a value')
  }
  if (!options.passwordEnv?.trim()) {
    throw new Error('--password-env requires a value')
  }

  return {
    ...options,
    email,
    name: options.name?.trim() || email,
    databaseId,
  }
}

function createTarget({ persistTo, databaseId }) {
  const runCf = createCfRunner(projectRoot)
  if (databaseId) {
    return {
      label: `remote database ${databaseId}`,
      applyMigrations() {
        runCf(['d1', 'migrations', 'apply', databaseId, '--dir', migrationsDirectory])
      },
      executeSql(sql) {
        return parseCfJsonResults(runCf(['d1', 'raw', databaseId, '--sql', sql]))
      },
    }
  }

  const persist = persistTo === undefined ? [] : ['--persist-to', persistTo]
  return {
    label: `local database ${LOCAL_DATABASE_ID}`,
    applyMigrations() {
      runCf([
        'd1',
        'migrations',
        'apply',
        LOCAL_DATABASE_ID,
        '--local',
        '--mode',
        'development',
        '--dir',
        migrationsDirectory,
        ...persist,
      ])
    },
    executeSql(sql) {
      return parseCfJsonResults(
        runCf([
          'd1',
          'raw',
          LOCAL_DATABASE_ID,
          '--local',
          '--mode',
          'development',
          ...persist,
          '--sql',
          sql,
        ]),
      )
    },
  }
}

function findReviewerAccount(target, email) {
  const [result] = target.executeSql(
    `SELECT id, email, role FROM "user" WHERE lower(email) = ${sqlLiteral(email)} LIMIT 1`,
  )
  const [account] = rowsToObjects(result)
  return account
}

function readNewAccountPassword(passwordEnv) {
  const password = process.env[passwordEnv]
  if (!password) {
    throw new Error(
      `account does not exist yet; set ${passwordEnv} to create the first Reviewer account (8-128 characters)`,
    )
  }
  if (password.length < 8) {
    throw new Error(`${passwordEnv} must contain at least 8 characters`)
  }
  if (password.length > 128) {
    throw new Error(`${passwordEnv} must contain at most 128 characters`)
  }
  return password
}

export async function initReviewer(options) {
  const target = createTarget(options)
  target.applyMigrations()

  const existing = findReviewerAccount(target, options.email)
  const now = new Date().toISOString()
  let outcome

  if (existing) {
    if (existing.role === 'reviewer') {
      outcome = `Reviewer ${options.email} is already initialized in ${target.label}.`
    } else {
      target.executeSql(
        `UPDATE "user" SET role = 'reviewer', updatedAt = ${sqlLiteral(now)} WHERE id = ${sqlLiteral(existing.id)}`,
      )
      outcome = `Promoted existing account ${options.email} to Reviewer in ${target.label}.`
    }
  } else {
    const password = readNewAccountPassword(options.passwordEnv)
    const userId = randomUUID()
    const passwordHash = await hashPassword(password)
    target.executeSql(`
INSERT INTO "user" ("id", "name", "email", "emailVerified", "createdAt", "updatedAt", "role")
VALUES (${sqlLiteral(userId)}, ${sqlLiteral(options.name)}, ${sqlLiteral(options.email)}, 0, ${sqlLiteral(now)}, ${sqlLiteral(now)}, 'reviewer');
INSERT INTO "account" ("id", "accountId", "providerId", "userId", "password", "createdAt", "updatedAt")
VALUES (${sqlLiteral(randomUUID())}, ${sqlLiteral(userId)}, 'credential', ${sqlLiteral(userId)}, ${sqlLiteral(passwordHash)}, ${sqlLiteral(now)}, ${sqlLiteral(now)});
`)
    outcome = `Initialized Reviewer ${options.email} in ${target.label}.`
  }

  const verified = findReviewerAccount(target, options.email)
  if (!verified || verified.role !== 'reviewer') {
    throw new Error(`could not verify Reviewer role for ${options.email} in ${target.label}`)
  }

  console.log(outcome)
  console.log(`Verified Reviewer role for ${verified.email} in ${target.label}.`)
}

async function main() {
  let options
  try {
    options = validateOptions(parseArgs(process.argv.slice(2)))
  } catch (error) {
    console.error(
      `Reviewer initialization aborted: ${error instanceof Error ? error.message : String(error)}`,
    )
    process.exitCode = 2
    return
  }

  if (!options) {
    console.log(usage)
    return
  }

  try {
    await initReviewer(options)
  } catch (error) {
    console.error(
      `Reviewer initialization failed: ${error instanceof Error ? error.message : String(error)}`,
    )
    process.exitCode = 1
  }
}

const isEntrypoint =
  process.argv[1] !== undefined &&
  pathToFileURL(resolve(process.argv[1])).href === import.meta.url

if (isEntrypoint) await main()
