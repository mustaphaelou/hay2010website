/**
 * `client_users` — Contact client accounts for the invite-only Espace client
 * (#182, ADR-0011).
 *
 * Completely disjoint from Payload's staff `users` collection:
 * - never carries a staff role and never authenticates `/admin` or Payload APIs;
 * - managed by `owner` and `developer` (`editor` / Contributeur denied);
 * - e-mails normalized lowercase and unique;
 * - every contact belongs to exactly one `client_organizations` record;
 * - write-only developer-only virtual `password` field hashes into
 *   `client_accounts` (`providerId: "credential"`);
 * - `POST /api/client_users/unlock` clears lockout counters (developer-only);
 * - deactivation or organisation change immediately deletes all live
 *   `client_sessions`; deletion removes all `client_sessions` and
 *   `client_accounts`.
 */
import { APIError, type CollectionConfig, type PayloadRequest } from "payload"

import {
  developerOnlyField,
  ownerOrDeveloper,
  ownerOrDeveloperAdmin,
  ownerOrDeveloperField,
  userRole,
} from "../access/roles"
import { extractOrganisationId } from "../lib/auth/client-config"
import {
  CLIENT_MAX_PASSWORD_LENGTH,
  CLIENT_MIN_PASSWORD_LENGTH,
} from "../lib/auth/client-policy"
import { setClientCredential } from "../lib/auth/client-provision"

const CLIENT_PASSWORD_CONTEXT = "clientPassword"

async function revokeClientSessions(
  req: PayloadRequest,
  clientUserId: number | string
): Promise<void> {
  await req.payload.delete({
    collection: "client_sessions",
    where: { user: { equals: clientUserId } },
    overrideAccess: true,
    req,
  })
}

async function endpointBody(req: PayloadRequest): Promise<unknown> {
  const carrier = req as PayloadRequest & {
    data?: unknown
    json?: () => Promise<unknown>
  }
  if (carrier.data !== undefined) return carrier.data
  if (typeof carrier.json === "function") {
    try {
      return await carrier.json()
    } catch {
      return null
    }
  }
  return null
}

export const ClientUsers: CollectionConfig = {
  slug: "client_users",
  labels: {
    singular: "Contact client",
    plural: "Contacts client",
  },
  admin: {
    useAsTitle: "email",
    defaultColumns: ["email", "name", "organisation", "active"],
    group: "Espace client",
    description:
      "Contacts invités à accéder à l'Espace client. Chaque contact est rattaché à une seule organisation client et n'a aucun accès au back-office.",
  },
  access: {
    admin: ownerOrDeveloperAdmin,
    read: ownerOrDeveloper,
    create: ownerOrDeveloper,
    update: ownerOrDeveloper,
    delete: ownerOrDeveloper,
  },
  endpoints: [
    {
      path: "/unlock",
      method: "post",
      handler: async (req) => {
        if (userRole(req.user) !== "developer") {
          return Response.json(
            { errors: [{ message: "Réservé au développeur." }] },
            { status: 403 }
          )
        }
        const body = (await endpointBody(req)) as { email?: unknown } | null
        const email =
          typeof body?.email === "string"
            ? body.email.trim().toLowerCase()
            : ""
        if (!email) {
          return Response.json(
            { errors: [{ message: "Adresse e-mail requise." }] },
            { status: 400 }
          )
        }
        const found = await req.payload.find({
          collection: "client_users",
          where: { email: { equals: email } },
          limit: 1,
          depth: 0,
          overrideAccess: true,
          req,
        })
        const target = found.docs[0]
        if (!target) {
          return Response.json(
            { errors: [{ message: "Contact client introuvable." }] },
            { status: 404 }
          )
        }
        await req.payload.update({
          collection: "client_users",
          id: target.id,
          data: { loginAttempts: 0, lockUntil: null },
          overrideAccess: true,
          req,
        })
        return Response.json({ message: "Contact client déverrouillé." })
      },
    },
  ],
  hooks: {
    beforeChange: [
      ({ data, req }) => {
        if (typeof data.email === "string") {
          data.email = data.email.trim().toLowerCase()
        }
        if (typeof data.name === "string") {
          data.name = data.name.trim()
        }
        const supplied = (data as { password?: unknown }).password
        if (supplied !== undefined) {
          if (userRole(req.user) === "developer" || req.user === undefined) {
            if (typeof supplied !== "string" || supplied.length === 0) {
              throw new APIError(
                "Le mot de passe doit être une chaîne non vide.",
                400
              )
            }
            if (
              supplied.length < CLIENT_MIN_PASSWORD_LENGTH ||
              supplied.length > CLIENT_MAX_PASSWORD_LENGTH
            ) {
              throw new APIError(
                `Le mot de passe doit contenir entre ${CLIENT_MIN_PASSWORD_LENGTH} et ${CLIENT_MAX_PASSWORD_LENGTH} caractères.`,
                400
              )
            }
            req.context[CLIENT_PASSWORD_CONTEXT] = supplied
          }
          delete (data as { password?: unknown }).password
        }
        return data
      },
    ],
    afterChange: [
      async ({ doc, previousDoc, req }) => {
        const deactivated =
          previousDoc?.active !== false && doc.active === false
        const prevOrgId = previousDoc
          ? extractOrganisationId(previousDoc.organisation)
          : null
        const nextOrgId = extractOrganisationId(doc.organisation)
        const organisationChanged =
          previousDoc !== undefined && String(prevOrgId) !== String(nextOrgId)

        if (deactivated || organisationChanged) {
          await revokeClientSessions(req, doc.id)
        }

        const clientPassword = req.context[CLIENT_PASSWORD_CONTEXT]
        if (typeof clientPassword === "string" && clientPassword.length > 0) {
          delete req.context[CLIENT_PASSWORD_CONTEXT]
          await setClientCredential(req.payload, doc.id, clientPassword, req)
        }
        return doc
      },
    ],
    beforeDelete: [
      async ({ id, req }) => {
        await revokeClientSessions(req, id)
        await req.payload.delete({
          collection: "client_accounts",
          where: { user: { equals: id } },
          overrideAccess: true,
          req,
        })
      },
    ],
  },
  fields: [
    {
      name: "email",
      type: "email",
      label: "E-mail",
      required: true,
      unique: true,
    },
    {
      name: "name",
      type: "text",
      label: "Nom",
      required: true,
    },
    {
      name: "emailVerified",
      type: "checkbox",
      label: "E-mail vérifié",
      defaultValue: true,
      access: {
        create: ownerOrDeveloperField,
        update: ownerOrDeveloperField,
      },
    },
    {
      name: "image",
      type: "text",
      admin: { hidden: true },
      access: { create: () => false, update: () => false },
    },
    {
      name: "organisation",
      type: "relationship",
      relationTo: "client_organizations",
      label: "Organisation client",
      required: true,
      access: {
        create: ownerOrDeveloperField,
        update: ownerOrDeveloperField,
      },
    },
    {
      name: "active",
      type: "checkbox",
      label: "Actif",
      defaultValue: true,
      access: {
        create: ownerOrDeveloperField,
        update: ownerOrDeveloperField,
      },
      admin: {
        description:
          "Un contact inactif ne peut plus se connecter et ses sessions ouvertes sont révoquées immédiatement.",
      },
    },
    {
      name: "password",
      type: "text",
      virtual: true,
      label: "Mot de passe",
      access: {
        create: developerOnlyField,
        update: developerOnlyField,
        read: () => false,
      },
      admin: { hidden: true },
    },
    {
      name: "loginAttempts",
      type: "number",
      defaultValue: 0,
      access: {
        create: developerOnlyField,
        read: () => false,
        update: developerOnlyField,
      },
      admin: { hidden: true },
    },
    {
      name: "lockUntil",
      type: "date",
      access: {
        create: developerOnlyField,
        read: () => false,
        update: developerOnlyField,
      },
      admin: { hidden: true },
    },
  ],
}
