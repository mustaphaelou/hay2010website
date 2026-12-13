/**
 * `users` — the launch accounts and their role (content model §4, §5.2).
 *
 * No public sign-up: the first accounts are created by `scripts/seed.ts` with
 * the Local API (`overrideAccess: true`), never through `/admin/create-first-user`,
 * so a fresh environment is reproducible. The developer manages accounts; the
 * owner may edit their own name and password, but never their role or the
 * `active` switch.
 *
 * `active` is the revocation switch, so it is wired into the authentication path
 * rather than left declarative: `beforeLogin` refuses a deactivated account a
 * new session, and the deactivation clears the Payload sessions the JWT strategy
 * checks, which is what invalidates the tokens already issued for it. Payload's
 * local login reads no custom field of its own (3.94.2 `auth/operations/login`),
 * and `useSessions` is on by default, so the session id is the one server-side
 * handle the strategy honours on every request.
 *
 * The session contract (#109) is declared here, not left to Payload's defaults:
 * the cookie is `Secure` and `SameSite=Lax` (Payload always writes `HttpOnly`),
 * its `Expires` follows the eight-hour `tokenExpiration`, and five failed
 * logins lock the account for ten minutes. `tests/cms/cms.test.ts` asserts all
 * four cookie attributes on the login response and the lock at the row level.
 */
import { APIError } from "payload"
import type { CollectionConfig } from "payload"

import {
  canAccessAdmin,
  developerOnlyField,
  isDeveloper,
  isStaff,
  userRole,
} from "../access/roles"

/** The message an operator sees when a deactivated account tries to sign in. */
const INACTIVE_ACCOUNT_MESSAGE =
  "Compte désactivé : la connexion est refusée. Demandez au développeur de réactiver ce compte."

export const Users: CollectionConfig = {
  slug: "users",
  labels: { singular: "Compte", plural: "Comptes" },
  admin: {
    useAsTitle: "email",
    defaultColumns: ["email", "name", "role", "active"],
    group: "Administration",
    description:
      "Comptes du back-office. Le développeur gère les comptes ; le propriétaire peut modifier son nom et son mot de passe.",
  },
  auth: {
    /** Eight hours: bounds the JWT and the cookie's `Expires` together (#109). */
    tokenExpiration: 60 * 60 * 8,
    cookies: {
      // The back office is HTTPS-only, in staging and production alike (#109).
      secure: true,
      // Lax keeps the session on top-level navigations and drops it from
      // cross-site subrequests; Payload writes `HttpOnly` unconditionally.
      sameSite: "Lax",
    },
    /**
     * Brute-force floor (#109), explicit instead of Payload's implicit default:
     * the fifth failure locks the account for ten minutes and the sixth login
     * is refused with `LockedAuth`. The developer's unlock endpoint restores it.
     */
    maxLoginAttempts: 5,
    lockTime: 10 * 60 * 1000,
  },
  access: {
    admin: canAccessAdmin,
    read: isStaff,
    create: isDeveloper,
    // The developer manages accounts; every role may update their own record
    // (name, password). `role` and `active` stay developer-only fields.
    update: ({ req: { user }, id }) =>
      userRole(user) === "developer" || (Boolean(user) && String((user as { id?: unknown }).id) === String(id)),
    delete: isDeveloper,
  },
  hooks: {
    // `beforeLogin` is the only authentication hook that sees the resolved user
    // before a token exists; a thrown error aborts the login (403).
    beforeLogin: [
      ({ user }) => {
        if ((user as { active?: boolean | null }).active === false) {
          throw new APIError(INACTIVE_ACCOUNT_MESSAGE, 403)
        }
        return user
      },
    ],
    // Deactivation must also end the live session, not only new logins: the JWT
    // strategy accepts a token whose `sid` is still in `user.sessions`. Clearing
    // the sessions here makes every token issued before the switch stop working
    // on its next request. The `previousDoc` guard keeps the hook from re-entering
    // its own update.
    afterChange: [
      async ({ doc, previousDoc, req }) => {
        if (previousDoc?.active !== false && doc.active === false) {
          await req.payload.update({
            collection: "users",
            id: doc.id,
            data: { sessions: [] },
            overrideAccess: true,
            req,
          })
        }
        return doc
      },
    ],
  },
  fields: [
    {
      name: "name",
      type: "text",
      label: "Nom",
      required: true,
      admin: { description: "Nom affiché dans le back-office." },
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
  ],
}
