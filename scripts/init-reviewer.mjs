import { randomUUID } from 'node:crypto'
import { dirname, resolve } from 'node:path'
import process from 'node:process'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { hashPassword } from 'better-auth/crypto'
import { createRemoteD1Target, parseFlagArgs, rowsToObjects, sqlLiteral } from './d1-catalog.mjs'
import { createLocalD1Target } from './init-local-d1.mjs'

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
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

  parseFlagArgs(argv, {
    '--help': {
      takesValue: false,
      apply: () => {
        options.help = true
      },
    },
    '-h': {
      takesValue: false,
      apply: () => {
        options.help = true
      },
    },
    '--email': {
      takesValue: true,
      apply: (value) => {
        options.email = value
      },
    },
    '--name': {
      takesValue: true,
      apply: (value) => {
        options.name = value
      },
    },
    '--password-env': {
      takesValue: true,
      apply: (value) => {
        options.passwordEnv = value
      },
    },
    '--persist-to': {
      takesValue: true,
      apply: (value) => {
        options.persistTo = resolve(process.cwd(), value)
      },
    },
    '--database-id': {
      takesValue: true,
      apply: (value) => {
        options.databaseId = value
      },
    },
  })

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

function findAccountByEmail(target, email) {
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
  const target = options.databaseId
    ? createRemoteD1Target(projectRoot, options.databaseId)
    : createLocalD1Target(options.persistTo)
  target.applyMigrations()

  const existing = findAccountByEmail(target, options.email)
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

  const verified = findAccountByEmail(target, options.email)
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
    console.error(`Reviewer initialization aborted: ${error instanceof Error ? error.message : String(error)}`)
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
    console.error(`Reviewer initialization failed: ${error instanceof Error ? error.message : String(error)}`)
    process.exitCode = 1
  }
}

const isEntrypoint = process.argv[1] !== undefined && pathToFileURL(resolve(process.argv[1])).href === import.meta.url

if (isEntrypoint) await main()
