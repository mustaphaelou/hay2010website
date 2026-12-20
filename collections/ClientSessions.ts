/**
 * `client_sessions` — Better Auth session records for the Espace client
 * (#182, ADR-0011). Always points to `client_users`, NEVER `users`.
 */
import type { CollectionConfig } from "payload"

import { isDeveloper, isDeveloperAdmin } from "../access/roles"

export const ClientSessions: CollectionConfig = {
  slug: "client_sessions",
  labels: {
    singular: "Session client",
    plural: "Sessions client",
  },
  admin: {
    useAsTitle: "expiresAt",
    group: "Espace client",
    defaultColumns: ["user", "expiresAt", "createdAt"],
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
      name: "expiresAt",
      type: "date",
      required: true,
    },
    {
      name: "token",
      type: "text",
      required: true,
      unique: true,
      access: { read: () => false },
    },
    {
      name: "ipAddress",
      type: "text",
    },
    {
      name: "userAgent",
      type: "text",
    },
    {
      name: "user",
      type: "relationship",
      relationTo: "client_users",
      required: true,
      index: true,
    },
  ],
}
