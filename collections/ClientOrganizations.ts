/**
 * `client_organizations` — Organisation client records for the Espace client
 * (#182, ADR-0011).
 *
 * Only identity/membership scope lives here (`label`, `externalRef`, `active`).
 * Odoo remains the system of record for client-company details, dossiers and
 * shared documents.
 *
 * Managed by `owner` (Administrateur/Éditeur) and `developer`; `editor`
 * (Contributeur) and anonymous visitors have no access.
 */
import { APIError, type CollectionConfig } from "payload"

import { ownerOrDeveloper, ownerOrDeveloperAdmin } from "../access/roles"

export const ClientOrganizations: CollectionConfig = {
  slug: "client_organizations",
  labels: {
    singular: "Organisation client",
    plural: "Organisations client",
  },
  admin: {
    useAsTitle: "label",
    defaultColumns: ["label", "externalRef", "active"],
    group: "Espace client",
    description:
      "Organisations autorisées à accéder à l'Espace client. Odoo reste la source de référence des données métier.",
  },
  access: {
    admin: ownerOrDeveloperAdmin,
    read: ownerOrDeveloper,
    create: ownerOrDeveloper,
    update: ownerOrDeveloper,
    delete: ownerOrDeveloper,
  },
  hooks: {
    beforeChange: [
      ({ data }) => {
        if (typeof data.label === "string") {
          data.label = data.label.trim()
        }
        if (typeof data.externalRef === "string") {
          data.externalRef = data.externalRef.trim()
        }
        return data
      },
    ],
    afterChange: [
      async ({ doc, previousDoc, req }) => {
        // Deactivating an organisation immediately revokes all live client
        // sessions for its contacts.
        if (previousDoc?.active !== false && doc.active === false) {
          let page = 1
          while (true) {
            const members = await req.payload.find({
              collection: "client_users",
              where: { organisation: { equals: doc.id } },
              limit: 100,
              page,
              depth: 0,
              overrideAccess: true,
              req,
            })
            const memberIds = members.docs.map((member) => member.id)
            if (memberIds.length > 0) {
              await req.payload.delete({
                collection: "client_sessions",
                where: { user: { in: memberIds } },
                overrideAccess: true,
                req,
              })
            }
            if (!members.hasNextPage) break
            page += 1
          }
        }
        return doc
      },
    ],
    beforeDelete: [
      async ({ id, req }) => {
        const linked = await req.payload.find({
          collection: "client_users",
          where: { organisation: { equals: id } },
          limit: 1,
          depth: 0,
          overrideAccess: true,
          req,
        })
        if (linked.totalDocs > 0) {
          throw new APIError(
            "Impossible de supprimer cette organisation tant que des contacts client y sont rattachés.",
            409
          )
        }
      },
    ],
  },
  fields: [
    {
      name: "label",
      type: "text",
      label: "Nom affiché",
      required: true,
    },
    {
      name: "externalRef",
      type: "text",
      label: "Référence externe (Odoo)",
      required: true,
      unique: true,
      admin: {
        description:
          "Identifiant unique de l'organisation dans la source métier (ex. référence Odoo).",
      },
    },
    {
      name: "active",
      type: "checkbox",
      label: "Active",
      defaultValue: true,
      admin: {
        description:
          "Une organisation inactive bloque immédiatement l'accès de tous ses contacts client.",
      },
    },
  ],
}
