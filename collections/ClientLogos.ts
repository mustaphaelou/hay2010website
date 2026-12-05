/**
 * `client-logos` — the operational Logo client uploads of the Accueil trust
 * strip (spec #68, ticket #69; ADR-0003).
 *
 * This is a deliberate carve-out from ADR-0002 for the homepage band only: a
 * Logo client is a purely operational asset, governed by an Active/Hidden
 * toggle instead of an in-CMS **Preuve documentaire** workflow, and both the
 * Administrateur (`owner`) and the `developer` may DELETE it (the rest of the
 * content model keeps permanent deletion developer-only).
 *
 * The mark is served as uploaded — SVG, transparent PNG or WebP — so no sharp
 * photo derivative (`imageSizes`) is generated: a vector mark must stay
 * lossless. Display order is Payload's native `_order` fractional index
 * (`orderable: true`), which is what the admin list view drag-and-drop and the
 * `/api/reorder` endpoint move. The frontend reads the records through the
 * single content seam (`getClientLogos()`), never from Payload directly.
 *
 * Storage: object storage through `lib/payload/storage.ts` in production
 * (prefix `client-logos`, public CDN URL), Payload's local disk under `media/`
 * otherwise. The schema is identical in both environments.
 *
 * Uploads are validated before they are stored (#70): the `beforeOperation`
 * hook in `lib/payload/client-logo-upload.ts` owns every user-facing error
 * (500 KB ceiling, declared/actual format and SVG safety), localized in French
 * by default and in English on request; Payload core's own sniffing and SVG
 * sanitiser still run afterwards as defence in depth.
 */
import path from "node:path"

import type { CollectionConfig } from "payload"

import { ownerOrDeveloper, ownerOrDeveloperAdmin, userRole } from "../access/roles"
import { validateClientLogoUpload } from "../lib/payload/client-logo-upload"
import {
  CONTENT_TAGS,
  RUBRIQUE_ROUTES,
  invalidateContent,
} from "../lib/payload/revalidate"

/**
 * Repository `media/` directory of the local-disk fallback (gitignored).
 *
 * Same resolution rule as `collections/Media.ts`: a plain runtime path, never
 * a `new URL(..., import.meta.url)`, which Turbopack would treat as a module.
 */
const LOCAL_UPLOADS_DIR = path.join(process.cwd(), "media")

/**
 * Every write invalidates the Accueil route and both content tags immediately
 * (no rebuild, no stale cached HTML). Shared by `afterChange` and `afterDelete`
 * so the two paths cannot drift apart.
 */
function invalidateAccueil(): void {
  invalidateContent({
    paths: [RUBRIQUE_ROUTES.accueil],
    tags: [CONTENT_TAGS.homepage, CONTENT_TAGS.clientLogos],
  })
}

/**
 * The collection and its access matrix (spec #68 "Access Control & API
 * Contracts"). Read is the only asymmetric rule: an anonymous caller only ever
 * sees active marks, staff see the whole list (active and hidden), and the
 * `editor` role has no access at all (story 26).
 */
export const ClientLogos: CollectionConfig = {
  slug: "client-logos",
  orderable: true,
  labels: {
    singular: { fr: "Logo client", en: "Client logo" },
    plural: { fr: "Logos client", en: "Client logos" },
  },
  admin: {
    useAsTitle: "name",
    defaultColumns: ["name", "filename", "isActive", "updatedAt"],
    group: { fr: "Accueil", en: "Homepage" },
    description: {
      fr: "Logos des clients affichés dans la bande de confiance de l’Accueil. Activez ou masquez un logo, et faites glisser les lignes pour choisir l’ordre d’affichage.",
      en: "Client logos shown in the Accueil trust strip. Toggle a logo active or hidden, and drag the rows to choose the display order.",
    },
  },
  upload: {
    staticDir: LOCAL_UPLOADS_DIR,
    // A mark is served as uploaded: vector stays vector, transparency stays
    // transparent. No `imageSizes` on purpose (spec #68 "Data Model"), so the
    // admin thumbnail is the original upload rather than a named size.
    mimeTypes: ["image/svg+xml", "image/png", "image/webp"],
    // No external-source uploads: `validateClientLogoUpload` keys on `req.file`
    // (the size ceiling, declared/actual format and SVG safety), and Payload's
    // `{ filename, url }` transport never sets it. Refuse the create instead of
    // storing bytes no rule inspected.
    pasteURL: false,
    adminThumbnail: ({ doc }) =>
      typeof doc.url === "string" && doc.url.length > 0 ? doc.url : null,
  },
  access: {
    // The collection is invisible to the `editor` role: the admin list route
    // does not render it (spec #68 story 26).
    admin: ownerOrDeveloperAdmin,
    create: ownerOrDeveloper,
    read: ({ req: { user } }) => {
      const role = userRole(user)
      if (role === "developer" || role === "owner") return true
      if (role === "editor") return false
      // The public REST API (and the file route) never leak a hidden record.
      return { isActive: { equals: true } }
    },
    // ADR-0003: the Administrateur manages the strip end to end, deletion
    // included — this is the one collection where `owner` may permanently
    // delete (the rest of the content model keeps `deleteDeveloperOnly`).
    update: ownerOrDeveloper,
    delete: ownerOrDeveloper,
  },
  hooks: {
    // The one localized upload gate (#70): size, declared/actual format and
    // SVG safety, on both create and update. `beforeOperation` is the earliest
    // collection hook, so it runs before Payload's own file checks and before
    // an update can delete the file it would have replaced.
    beforeOperation: [validateClientLogoUpload],
    afterChange: [
      async ({ doc }) => {
        invalidateAccueil()
        return doc
      },
    ],
    afterDelete: [
      async () => {
        invalidateAccueil()
      },
    ],
  },
  fields: [
    {
      // Always visible, above the fields: the bilingual preparation guide
      // (French by default, English when the admin language is English).
      name: "logoGuidelines",
      type: "ui",
      admin: {
        components: {
          Field:
            "/components/admin/client-logos/logo-guidelines#LogoGuidelines",
        },
      },
    },
    {
      name: "name",
      type: "text",
      required: true,
      label: { fr: "Nom du client", en: "Client name" },
      admin: {
        description: {
          fr: "Nom exact de l’entreprise, sans mention « logo » : il sert de titre dans le back-office et de texte alternatif de l’image sur le site.",
          en: "Exact company name, without the word “logo”: it is the back-office title and the image alt text on the site.",
        },
      },
    },
    {
      name: "isActive",
      type: "checkbox",
      defaultValue: true,
      index: true,
      label: { fr: "Actif", en: "Active" },
      admin: {
        description: {
          fr: "Un logo actif apparaît dans la bande de l’Accueil. Décochez-le pour le masquer sans le supprimer.",
          en: "An active logo appears in the Accueil strip. Untick it to hide the mark without deleting it.",
        },
      },
    },
    {
      // Live Accueil preview of the pending or stored mark, right after the
      // Active/Hidden toggle: the last thing checked before saving.
      name: "logoPreview",
      type: "ui",
      admin: {
        components: {
          Field: "/components/admin/client-logos/logo-preview#LogoPreview",
        },
      },
    },
  ],
}
