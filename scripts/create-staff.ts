/**
 * Operator CLI to pre-provision (or repair) one staff account with Better Auth.
 *
 * Run against the full source with the same environment as the app:
 *
 *   STAFF_EMAIL=employe@hay2010.ma \
 *   STAFF_NAME="Prénom Nom" \
 *   STAFF_ROLE=owner \
 *   STAFF_INITIAL_PASSWORD='<12–128 caractères, facultatif>' \
 *   npm run auth:create-user
 *
 * Flags (`--email=… --name=… --role=…`) are accepted too. The password is
 * optional: without it the account signs in through Google, LinkedIn or
 * Facebook only. With it, the credential is hashed by Better Auth and stored in
 * the linked `accounts` row — never in the `users` table. The command is
 * idempotent and never prints the password.
 *
 * Staff-only by design: no public sign-up exists, and seed `.test` accounts are
 * development fixtures. This is the supported way to create the first real
 * developer account on a fresh database (the former
 * `/api/users/first-register` route was Payload's local auth and is gone).
 */
import { getPayload } from "payload"

import config from "../payload.config"
import { setStaffCredential } from "../lib/auth/provision"
import { STAFF_ROLES, isStaffRole, type StaffRole } from "../lib/auth/policy"

const MIN_PASSWORD_LENGTH = 12
const MAX_PASSWORD_LENGTH = 128
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/u

/** Read `--name=value` / `--name value` without external dependencies. */
function flag(argv: readonly string[], name: string): string | undefined {
  const prefix = `--${name}=`
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index]
    if (argument === undefined) continue
    if (argument.startsWith(prefix)) return argument.slice(prefix.length)
    if (argument === `--${name}`) return argv[index + 1]
  }
  return undefined
}

function readInputs(argv: readonly string[]): {
  email: string
  name: string
  role: string
  password: string | undefined
} {
  const email = (flag(argv, "email") ?? process.env.STAFF_EMAIL ?? "")
    .trim()
    .toLowerCase()
  const name = (flag(argv, "name") ?? process.env.STAFF_NAME ?? "").trim()
  const role = (flag(argv, "role") ?? process.env.STAFF_ROLE ?? "").trim()
  const rawPassword =
    flag(argv, "password") ?? process.env.STAFF_INITIAL_PASSWORD ?? ""
  const password = rawPassword.length > 0 ? rawPassword : undefined
  return { email, name, role, password }
}

function validate(inputs: ReturnType<typeof readInputs>): void {
  if (!EMAIL_PATTERN.test(inputs.email)) {
    throw new Error("E-mail invalide (--email ou STAFF_EMAIL).")
  }
  if (inputs.name.length === 0) {
    throw new Error("Nom requis (--name ou STAFF_NAME).")
  }
  if (!isStaffRole(inputs.role)) {
    throw new Error(
      `Rôle invalide : ${inputs.role || "(vide)"}. Valeurs acceptées : ${STAFF_ROLES.join(", ")}.`
    )
  }
  if (
    inputs.password !== undefined &&
    (inputs.password.length < MIN_PASSWORD_LENGTH ||
      inputs.password.length > MAX_PASSWORD_LENGTH)
  ) {
    throw new Error(
      `Le mot de passe doit contenir entre ${MIN_PASSWORD_LENGTH} et ${MAX_PASSWORD_LENGTH} caractères.`
    )
  }
}

async function main(): Promise<void> {
  const inputs = readInputs(process.argv.slice(2))
  validate(inputs)
  const payload = await getPayload({ config })
  const existing = await payload.find({
    collection: "users",
    where: { email: { equals: inputs.email } },
    limit: 1,
    depth: 0,
    overrideAccess: true,
  })
  const current = existing.docs[0]

  if (current) {
    if (inputs.password !== undefined) {
      await setStaffCredential(payload, current.id, inputs.password)
      console.log(
        `auth: compte ${inputs.email} déjà présent — identifiant e-mail/mot de passe mis à jour`
      )
    } else {
      console.log(`auth: compte ${inputs.email} déjà présent — aucun changement`)
    }
    return
  }

  const created = await payload.create({
    collection: "users",
    data: {
      email: inputs.email,
      name: inputs.name,
      role: inputs.role as StaffRole,
      active: true,
      emailVerified: true,
    },
    overrideAccess: true,
  })
  if (inputs.password !== undefined) {
    await setStaffCredential(payload, created.id, inputs.password)
    console.log(
      `auth: compte ${inputs.email} créé (${inputs.role}) — connexion e-mail/mot de passe et fournisseurs sociaux`
    )
  } else {
    console.log(
      `auth: compte ${inputs.email} créé (${inputs.role}) — connexion par fournisseur social uniquement (aucun mot de passe défini)`
    )
  }
}

try {
  await main()
  process.exit(0)
} catch (error) {
  console.error("auth: échec")
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
}
