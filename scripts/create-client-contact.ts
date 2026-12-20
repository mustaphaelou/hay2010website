/**
 * Operator CLI to pre-provision (or update password of) one Espace client
 * contact (#182, ADR-0011).
 *
 * Usage:
 *   CLIENT_EMAIL=contact@client.ma \
 *   CLIENT_NAME="Prénom Nom" \
 *   CLIENT_ORG_REF="ODOO-123" \
 *   CLIENT_ORG_LABEL="Société Cliente" \
 *   CLIENT_INITIAL_PASSWORD='<12–128 caractères, facultatif>' \
 *   npm run auth:create-client-contact
 *
 * Flags (`--email=… --name=… --org-ref=… --org-label=… --password=…`) are
 * accepted too. Idempotent and never prints the password.
 */
import { getPayload } from "payload"

import config from "../payload.config"
import {
  CLIENT_MAX_PASSWORD_LENGTH,
  CLIENT_MIN_PASSWORD_LENGTH,
} from "../lib/auth/client-policy"
import { setClientCredential } from "../lib/auth/client-provision"

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/u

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

function readInputs(argv: readonly string[]) {
  const email = (flag(argv, "email") ?? process.env.CLIENT_EMAIL ?? "")
    .trim()
    .toLowerCase()
  const name = (flag(argv, "name") ?? process.env.CLIENT_NAME ?? "").trim()
  const orgRef = (flag(argv, "org-ref") ?? process.env.CLIENT_ORG_REF ?? "").trim()
  const orgLabel = (
    flag(argv, "org-label") ??
    process.env.CLIENT_ORG_LABEL ??
    orgRef
  ).trim()
  const rawPassword =
    flag(argv, "password") ?? process.env.CLIENT_INITIAL_PASSWORD ?? ""
  const password = rawPassword.length > 0 ? rawPassword : undefined
  return { email, name, orgRef, orgLabel, password }
}

function validate(inputs: ReturnType<typeof readInputs>): void {
  if (!EMAIL_PATTERN.test(inputs.email)) {
    throw new Error("E-mail invalide (--email ou CLIENT_EMAIL).")
  }
  if (!inputs.name) {
    throw new Error("Nom requis (--name ou CLIENT_NAME).")
  }
  if (!inputs.orgRef) {
    throw new Error("Référence organisation requise (--org-ref ou CLIENT_ORG_REF).")
  }
  if (
    inputs.password !== undefined &&
    (inputs.password.length < CLIENT_MIN_PASSWORD_LENGTH ||
      inputs.password.length > CLIENT_MAX_PASSWORD_LENGTH)
  ) {
    throw new Error(
      `Le mot de passe doit contenir entre ${CLIENT_MIN_PASSWORD_LENGTH} et ${CLIENT_MAX_PASSWORD_LENGTH} caractères.`
    )
  }
}

async function main(): Promise<void> {
  const inputs = readInputs(process.argv.slice(2))
  validate(inputs)
  const payload = await getPayload({ config })

  const orgQuery = await payload.find({
    collection: "client_organizations",
    where: { externalRef: { equals: inputs.orgRef } },
    limit: 1,
    depth: 0,
    overrideAccess: true,
  })
  const org =
    orgQuery.docs[0] ??
    (await payload.create({
      collection: "client_organizations",
      data: {
        externalRef: inputs.orgRef,
        label: inputs.orgLabel,
        active: true,
      },
      overrideAccess: true,
    }))

  const existing = await payload.find({
    collection: "client_users",
    where: { email: { equals: inputs.email } },
    limit: 1,
    depth: 0,
    overrideAccess: true,
  })
  const current = existing.docs[0]

  if (current) {
    if (inputs.password !== undefined) {
      await setClientCredential(payload, current.id, inputs.password)
      console.log(
        `client-auth: contact ${inputs.email} déjà présent — identifiant e-mail/mot de passe mis à jour`
      )
    } else {
      console.log(
        `client-auth: contact ${inputs.email} déjà présent — aucun changement`
      )
    }
    return
  }

  const created = await payload.create({
    collection: "client_users",
    data: {
      email: inputs.email,
      name: inputs.name,
      organisation: org.id,
      active: true,
      emailVerified: true,
    },
    overrideAccess: true,
  })

  if (inputs.password !== undefined) {
    await setClientCredential(payload, created.id, inputs.password)
    console.log(
      `client-auth: contact ${inputs.email} créé (${inputs.orgRef}) — connexion e-mail/mot de passe et fournisseurs sociaux`
    )
  } else {
    console.log(
      `client-auth: contact ${inputs.email} créé (${inputs.orgRef}) — connexion par fournisseur social uniquement`
    )
  }
}

try {
  await main()
  process.exit(0)
} catch (error) {
  console.error("client-auth: échec")
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
}
