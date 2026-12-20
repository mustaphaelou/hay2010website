/**
 * `client_verifications` — Better Auth verification/OAuth-state records for the
 * Espace client (#182, ADR-0011).
 */
import type { CollectionConfig } from "payload"

import { isDeveloper, isDeveloperAdmin } from "../access/roles"

export const ClientVerifications: CollectionConfig = {
  slug: "client_verifications",
  labels: {
    singular: "Vérification client",
    plural: "Vérifications client",
  },
  admin: {
    useAsTitle: "identifier",
    group: "Espace client",
    defaultColumns: ["identifier", "expiresAt"],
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
      name: "identifier",
      type: "text",
      required: true,
    },
    {
      name: "value",
      type: "text",
      required: true,
      access: { read: () => false },
      admin: { hidden: true },
    },
    {
      name: "expiresAt",
      type: "date",
      required: true,
    },
  ],
}
