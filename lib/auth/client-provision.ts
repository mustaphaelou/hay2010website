/**
 * Provisioning helpers for pre-provisioned Espace client contacts (#182,
 * ADR-0011).
 *
 * Mirrors `lib/auth/provision.ts` for staff, but targets the separate client
 * identity collections (`client_accounts`) and hashes passwords through the
 * standalone client Better Auth instance (`getOrCreateClientAuth`).
 */
import type { Payload, PayloadRequest } from "payload"

import { readRuntimeConfig } from "../runtime-config"
import { getOrCreateClientAuth } from "./client-config"

const CREDENTIAL_PROVIDER = "credential"

async function findClientCredentialAccount(
  payload: Payload,
  clientUserId: number,
  req?: PayloadRequest
) {
  const found = await payload.find({
    collection: "client_accounts",
    where: {
      and: [
        { user: { equals: clientUserId } },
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

async function hashClientPassword(
  payload: Payload,
  password: string
): Promise<string> {
  const runtime = readRuntimeConfig()
  const auth = getOrCreateClientAuth(payload, runtime)
  const context = await auth.$context
  return context.password.hash(password)
}

/**
 * Attach an e-mail/password credential to an existing client contact if none
 * exists yet. Idempotent.
 */
export async function ensureClientCredential(
  payload: Payload,
  clientUserId: number,
  password: string,
  req?: PayloadRequest
): Promise<"created" | "exists"> {
  const existing = await findClientCredentialAccount(payload, clientUserId, req)
  if (existing) return "exists"

  const hash = await hashClientPassword(payload, password)
  await payload.create({
    collection: "client_accounts",
    data: {
      user: clientUserId,
      providerId: CREDENTIAL_PROVIDER,
      accountId: String(clientUserId),
      password: hash,
    },
    overrideAccess: true,
    req,
  })
  return "created"
}

/**
 * Create or replace the e-mail/password credential of an existing client
 * contact. Called by the developer-only virtual `password` field on
 * `client_users` and by `scripts/create-client-contact.ts`.
 */
export async function setClientCredential(
  payload: Payload,
  clientUserId: number,
  password: string,
  req?: PayloadRequest
): Promise<"created" | "updated"> {
  const existing = await findClientCredentialAccount(payload, clientUserId, req)
  const hash = await hashClientPassword(payload, password)
  if (existing) {
    await payload.update({
      collection: "client_accounts",
      id: existing.id,
      data: { password: hash },
      overrideAccess: true,
      req,
    })
    return "updated"
  }
  await payload.create({
    collection: "client_accounts",
    data: {
      user: clientUserId,
      providerId: CREDENTIAL_PROVIDER,
      accountId: String(clientUserId),
      password: hash,
    },
    overrideAccess: true,
    req,
  })
  return "created"
}
