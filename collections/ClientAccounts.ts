/**
 * `client_accounts` — Better Auth linked credential/OAuth accounts for the
 * Espace client (#182, ADR-0011). Always points to `client_users`, NEVER
 * `users`. Secrets and password hashes are unreadable through REST/admin.
 */
import type { CollectionConfig } from "payload"

import { isDeveloper, isDeveloperAdmin } from "../access/roles"

export const ClientAccounts: CollectionConfig = {
  slug: "client_accounts",
  labels: {
    singular: "Compte client lié",
    plural: "Comptes client liés",
  },
  admin: {
    useAsTitle: "providerId",
    group: "Espace client",
    defaultColumns: ["user", "providerId", "accountId"],
  },
  access: {
    admin: isDeveloperAdmin,
    read: isDeveloper,
    create: () => false,
    update: () => false,
    delete: isDeveloper,
  },
  fields: [
    {
      name: "accountId",
      type: "text",
      required: true,
    },
    {
      name: "providerId",
      type: "text",
      required: true,
    },
    {
      name: "user",
      type: "relationship",
      relationTo: "client_users",
      required: true,
      index: true,
    },
    {
      name: "accessToken",
      type: "text",
      access: { read: () => false },
      admin: { hidden: true },
    },
    {
      name: "refreshToken",
      type: "text",
      access: { read: () => false },
      admin: { hidden: true },
    },
    {
      name: "idToken",
      type: "text",
      access: { read: () => false },
      admin: { hidden: true },
    },
    {
      name: "accessTokenExpiresAt",
      type: "date",
    },
    {
      name: "refreshTokenExpiresAt",
      type: "date",
    },
    {
      name: "scope",
      type: "text",
    },
    {
      name: "password",
      type: "text",
      access: { read: () => false },
      admin: { hidden: true },
    },
  ],
}
