/**
 * `users` — the staff accounts of the back office and their role (content
 * model §4, §5.2).
 *
 * No public sign-up: accounts are pre-provisioned by the developer (seed for
 * local development, Payload admin or the operator script for a real
 * deployment). An employee then signs in with Better Auth — Google, LinkedIn,
 * Facebook, or e-mail/password for an account that has a credential — and the
 * provider is linked to this row only when its e-mail matches an existing,
 * e-mail-verified staff account (`lib/auth/config.ts`). Nobody can create an
 * account through the sign-in flow.
 *
 * Payload's own local strategy is replaced by Better Auth's session strategy:
 * `betterAuthStrategy()` resolves the session cookie and returns this
 * collection's document, so `req.user.role` and `req.user.active` feed the
 * same capability predicates in `access/roles.ts` as before. The developer
 * still manages accounts; the owner may edit their own name and password,
 * never their role or the `active` switch.
 *
 * `active` is the revocation switch, wired into the authentication path:
 * Better Auth's session-creation hook refuses an inactive account a new
 * session, and `afterChange` deletes every Better Auth session already issued
 * for it, so a token minted before the switch was flipped stops working on its
 * next request. `userRole()` in `access/roles.ts` is the last line.
 *
 * The sign-in contract moved to Better Auth (#109 parity): an eight-hour
 * absolute session, a `Secure`/`HttpOnly`/`SameSite=Lax` session cookie, and
 * five failed e-mail/password logins locking the account for ten minutes.
 * `POST /api/users/unlock` lets a developer lift the lock; the lock columns
 * (`login_attempts`, `lock_until`) are hidden from REST.
 */
import { APIError, type CollectionConfig, type PayloadRequest } from "payload"
import { betterAuthStrategy } from "@delmaredigital/payload-better-auth"

import {
  canAccessAdmin,
  developerOnlyField,
  isDeveloper,
  isStaff,
  userRole,
} from "../access/roles"
import { setStaffCredential } from "../lib/auth/provision"

/** Request-context slot carrying a developer-supplied password to afterChange. */
const STAFF_PASSWORD_CONTEXT = "staffPassword"
const MIN_STAFF_PASSWORD_LENGTH = 12
const MAX_STAFF_PASSWORD_LENGTH = 128

/** Delete every Better Auth session belonging to one staff account. */
async function revokeSessions(
  req: PayloadRequest,
  userId: number | string
): Promise<void> {
  await req.payload.delete({
    collection: "sessions",
    where: { user: { equals: userId } },
    overrideAccess: true,
    req,
  })
}

/** The JSON body of a custom endpoint request, parsed once. */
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

export const Users: CollectionConfig = {
  slug: "users",
  labels: { singular: "Compte", plural: "Comptes" },
  admin: {
    useAsTitle: "email",
    defaultColumns: ["email", "name", "role", "active"],
    group: "Administration",
    description:
      "Comptes du back-office. Le développeur crée les comptes du personnel avec l'adresse e-mail de leur compte Google, LinkedIn ou Facebook ; l'employé se connecte ensuite avec ce fournisseur. Aucune inscription publique n'est possible.",
  },
  auth: {
    // Better Auth owns credentials and sessions; Payload's local strategy is off.
    disableLocalStrategy: true,
    strategies: [betterAuthStrategy()],
  },
  access: {
    admin: canAccessAdmin,
    read: isStaff,
    create: isDeveloper,
    // The developer manages accounts; every role may update their own record
    // (name, password). `role` and `active` stay developer-only fields.
    update: ({ req: { user }, id }) =>
      userRole(user) === "developer" ||
      (Boolean(user) && String((user as { id?: unknown }).id) === String(id)),
    delete: isDeveloper,
  },
  endpoints: [
    {
      path: "/unlock",
      method: "post",
      /**
       * Developer-only counterpart of Better Auth's per-account lockout: clears
       * `loginAttempts` and `lockUntil` on the account with this e-mail. The
       * former Payload `/api/users/unlock` route moved with the lockout logic.
       */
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
          collection: "users",
          where: { email: { equals: email } },
          limit: 1,
          depth: 0,
          overrideAccess: true,
          req,
        })
        const target = found.docs[0]
        if (!target) {
          return Response.json(
            { errors: [{ message: "Compte introuvable." }] },
            { status: 404 }
          )
        }
        await req.payload.update({
          collection: "users",
          id: target.id,
          data: { loginAttempts: 0, lockUntil: null },
          overrideAccess: true,
          req,
        })
        return Response.json({ message: "Compte déverrouillé." })
      },
    },
  ],
  hooks: {
    /**
     * Staff e-mails are compared case-insensitively by Better Auth (lowercased
     * before lookup), so store them normalized: a provider asserting
     * `Prenom@Exemple.fr` must match the allowlisted row.
     */
    beforeChange: [
      ({ data, req }) => {
        if (typeof data.email === "string") {
          data.email = data.email.trim().toLowerCase()
        }
        // Virtual `password` field: developer-only, never stored on the row.
        // It is captured here and hashed into a Better Auth credential in
        // afterChange (the row id only exists after create).
        const supplied = (data as { password?: unknown }).password
        if (supplied !== undefined) {
          if (userRole(req.user) === "developer") {
            if (typeof supplied !== "string" || supplied.length === 0) {
              throw new APIError(
                "Le mot de passe doit être une chaîne non vide.",
                400
              )
            }
            if (
              supplied.length < MIN_STAFF_PASSWORD_LENGTH ||
              supplied.length > MAX_STAFF_PASSWORD_LENGTH
            ) {
              throw new APIError(
                `Le mot de passe doit contenir entre ${MIN_STAFF_PASSWORD_LENGTH} et ${MAX_STAFF_PASSWORD_LENGTH} caractères.`,
                400
              )
            }
            req.context[STAFF_PASSWORD_CONTEXT] = supplied
          }
          delete (data as { password?: unknown }).password
        }
        return data
      },
    ],
    /**
     * Deactivation must also end the live sessions, not only new logins.
     * Deleting the Better Auth sessions here makes every cookie issued before
     * the switch stop working on its next request; the `previousDoc` guard
     * runs only on the active → inactive transition.
     */
    afterChange: [
      async ({ doc, previousDoc, req }) => {
        if (previousDoc?.active !== false && doc.active === false) {
          await revokeSessions(req, doc.id)
        }
        const staffPassword = req.context[STAFF_PASSWORD_CONTEXT]
        if (typeof staffPassword === "string" && staffPassword.length > 0) {
          delete req.context[STAFF_PASSWORD_CONTEXT]
          await setStaffCredential(req.payload, doc.id, staffPassword, req)
        }
        return doc
      },
    ],
    /**
     * A deleted account leaves no orphaned sessions or linked identities.
     * Runs before the row disappears: `sessions.user_id` is NOT NULL with
     * `ON DELETE SET NULL`, and accounts are cleared so a later re-create of
     * the same e-mail starts without a stale social link.
     */
    beforeDelete: [
      async ({ id, req }) => {
        await revokeSessions(req, id)
        await req.payload.delete({
          collection: "accounts",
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
      admin: {
        description:
          "Doit correspondre à l'adresse du compte Google, LinkedIn ou Facebook de l'employé : le fournisseur s'y lie au premier sign-in.",
      },
    },
    {
      name: "name",
      type: "text",
      label: "Nom",
      required: true,
      admin: { description: "Nom affiché dans le back-office." },
    },
    {
      name: "emailVerified",
      type: "checkbox",
      label: "E-mail vérifié",
      defaultValue: true,
      access: { create: developerOnlyField, update: developerOnlyField },
      admin: {
        description:
          "Autorise le rattachement d'un compte Google, LinkedIn ou Facebook à cette fiche. Coché par défaut pour un compte créé par le développeur.",
      },
    },
    {
      name: "image",
      type: "text",
      admin: { hidden: true },
      access: { create: () => false, update: () => false },
    },
    {
      /**
       * Write-only, developer-only virtual field: the initial password (or a
       * reset) for e-mail/password sign-in. Never stored in `users`; the
       * beforeChange hook captures it and afterChange stores only Better
       * Auth's hash in the linked `accounts` credential row. Hidden from the
       * admin UI and REST responses; the developer sets it through the REST
       * API or provisioning helpers.
       */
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
      name: "role",
      type: "select",
      label: "Rôle",
      required: true,
      defaultValue: "editor",
      saveToJWT: true,
      options: [
        { label: "Développeur", value: "developer" },
        { label: "Éditeur", value: "owner" },
        { label: "Contributeur", value: "editor" },
      ],
      access: { create: developerOnlyField, update: developerOnlyField },
      admin: {
        description:
          "Développeur : tous les droits. Éditeur : modifier, publier, dépublier, sans suppression. Contributeur : brouillons seulement.",
      },
    },
    {
      name: "active",
      type: "checkbox",
      label: "Actif",
      defaultValue: true,
      access: { create: developerOnlyField, update: developerOnlyField },
      admin: {
        description:
          "Un compte inactif ne peut plus se connecter, et ses sessions ouvertes sont fermées immédiatement.",
      },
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
