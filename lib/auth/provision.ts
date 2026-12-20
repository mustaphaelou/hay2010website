/**
 * Provisioning helpers for pre-provisioned staff accounts.
 *
 * Better Auth never creates a staff account here: the Payload `users` row is
 * the allowlist, written by the developer (Payload Local API in seed/tests, or
 * the admin). A credential account is only attached to an existing staff row
 * for e-mail/password sign-in (seed accounts, operator-created accounts,
 * tests). Social sign-in needs no credential row at all.
 *
 * The credential row is written through Payload's Local API with the caller's
 * `req` when one exists, so it joins that request's transaction (creating a
 * user and its password is atomic). The password is hashed with Better Auth's
 * own hasher; this module never stores plaintext.
 */
import type { PayloadWithAuth } from "@delmaredigital/payload-better-auth"
import type { Payload, PayloadRequest } from "payload"

/** The credential provider id Better Auth stores in `accounts`. */
const CREDENTIAL_PROVIDER = "credential"

async function findCredentialAccount(
  payload: Payload,
  userId: number,
  req?: PayloadRequest
) {
  const found = await payload.find({
    collection: "accounts",
    where: {
      and: [
        { user: { equals: userId } },
        { providerId: { equals: CREDENTIAL_PROVIDER } },
      ],
    },
    limit: 1,
    depth: 0,
    overrideAccess: true,
    req,
  })
  return found.docs[0] ?? null
}

async function hashStaffPassword(
  payload: Payload,
  password: string
): Promise<string> {
  const auth = (payload as PayloadWithAuth).betterAuth
  const context = await auth.$context
  return context.password.hash(password)
}

/**
 * Attach an e-mail/password credential to an existing staff user, hashed with
 * Better Auth's own password hasher. Idempotent: an existing credential is
 * left untouched, so the seed never resets a locally changed password.
 *
 * Returns `"created"` when a credential was added and `"exists"` when the
 * account already had one.
 */
export async function ensureStaffCredential(
  payload: Payload,
  userId: number,
  password: string,
  req?: PayloadRequest
): Promise<"created" | "exists"> {
  const existing = await findCredentialAccount(payload, userId, req)
  if (existing) return "exists"

  const hash = await hashStaffPassword(payload, password)
  await payload.create({
    collection: "accounts",
    data: {
      user: userId,
      providerId: CREDENTIAL_PROVIDER,
      accountId: String(userId),
      password: hash,
    },
    overrideAccess: true,
    req,
  })
  return "created"
}

/**
 * Create or replace the e-mail/password credential of an existing staff user.
 *
 * Used by the developer-only virtual `password` field on the Users collection
 * (account creation and password resets in the back office); the password is
 * hashed with Better Auth's hasher and never stored on the Payload document.
 */
export async function setStaffCredential(
  payload: Payload,
  userId: number,
  password: string,
  req?: PayloadRequest
): Promise<"created" | "updated"> {
  const existing = await findCredentialAccount(payload, userId, req)
  const hash = await hashStaffPassword(payload, password)
  if (existing) {
    await payload.update({
      collection: "accounts",
      id: existing.id,
      data: { password: hash },
      overrideAccess: true,
      req,
    })
    return "updated"
  }
  await payload.create({
    collection: "accounts",
    data: {
      user: userId,
      providerId: CREDENTIAL_PROVIDER,
      accountId: String(userId),
      password: hash,
    },
    overrideAccess: true,
    req,
  })
  return "created"
}
