/**
 * `media` — uploads carrying their rights evidence (content model §5.2 `media`,
 * §7 rights table; spec "Admin and editorial rules").
 *
 * An image is publishable only when it is `cleared` AND its evidence is
 * coherent (see `lib/payload/media-rights.ts`): a rights reference, a release
 * when people are identifiable, client + trademark permission when client marks
 * are visible. The `media` collection enforces the coherence on save; every
 * collection/global that references an upload enforces the publish gate.
 *
 * Storage: object storage (R2 through the S3 API) when `S3_BUCKET` is set,
 * Payload's local disk otherwise (dev, merge gate, disposable-DB check). The
 * S3 plugin config lives in `lib/payload/storage.ts` so the schema stays
 * identical in every environment.
 *
 * Two promises the public bucket imposes, both enforced in code rather than
 * documented: an upload is stripped of EXIF/GPS before it is stored
 * (`lib/payload/image-metadata.ts`), and withdrawing an image deletes its
 * objects instead of leaving them readable at a durable public URL
 * (`purgeOnRevoke` in `lib/payload/media-storage.ts`).
 */
import path from "node:path"

import type { CollectionConfig } from "payload"

import {
  canAccessAdmin,
  deleteDeveloperOnly,
  developerOnlyField,
  ownerMayClearRights,
  ownerOrDeveloper,
  ownerOrDeveloperField,
} from "../access/roles"
import { stripImageMetadata } from "../lib/payload/image-metadata"
import { purgeOnRevoke } from "../lib/payload/media-storage"
import { validateMediaRights } from "../lib/payload/media-rights"
import { CONTENT_TAGS, invalidateContent } from "../lib/payload/revalidate"
import { enforceUploadSize } from "../lib/payload/upload-limits"

/**
 * Repository `media/` directory of the local-disk fallback (gitignored).
 *
 * Resolved from `process.cwd()` at runtime (the app root for `next start` and
 * `payload run`); production uses object storage, so this path is dev/test only.
 * Keep it a plain path string: a `new URL(..., import.meta.url)` here makes
 * Turbopack treat it as a module to resolve and fails the build.
 */
const LOCAL_UPLOADS_DIR = path.join(process.cwd(), "media")

export const Media: CollectionConfig = {
  slug: "media",
  labels: { singular: "Média", plural: "Médias" },
  admin: {
    useAsTitle: "filename",
    defaultColumns: ["filename", "alt", "rightsBasis", "rightsStatus", "updatedAt"],
    group: "Médias",
    description:
      "Photographies et visuels. Aucune image ne peut être publiée sur une page tant que ses droits ne sont pas enregistrés et validés (« cleared »).",
  },
  upload: {
    staticDir: LOCAL_UPLOADS_DIR,
    mimeTypes: ["image/jpeg", "image/png", "image/webp"],
    // No external-source uploads: Payload also accepts `{ filename, url }` and
    // fetches the bytes server-side, a transport that never sets `req.file`, so
    // the size ceiling and the EXIF strip below would both return early. With
    // this off the create is refused before any fetch.
    pasteURL: false,
    imageSizes: [
      { name: "thumbnail", width: 400 },
      { name: "card", width: 800 },
      { name: "hero", width: 1920 },
      { name: "og", width: 1200, height: 630, position: "centre" },
    ],
    adminThumbnail: "thumbnail",
    focalPoint: true,
  },
  access: {
    admin: canAccessAdmin,
    create: ownerOrDeveloper,
    // Public API reads: anonymous callers only ever see cleared records; staff
    // see the whole library (drafts, pending rights).
    //
    // This access only governs the **record**. It cannot govern the bytes: with
    // object storage on, `lib/payload/storage.ts` sets
    // `disablePayloadAccessControl: true`, so no Payload route sits in front of
    // the bucket and the public CDN URL stays readable no matter what this
    // filter returns. Revocation removes the object itself instead
    // (`purgeOnRevoke`), which is the only mechanism that actually withdraws an
    // image from a public bucket.
    read: ({ req: { user } }) =>
      user ? true : { rightsStatus: { equals: "cleared" } },
    update: ownerOrDeveloper,
    delete: deleteDeveloperOnly,
  },
  hooks: {
    // `beforeOperation` runs before Payload's `generateFileData`, so the size
    // ceiling rejects an oversized upload before it is decoded and the EXIF
    // strip happens before the original is stored or any derivative is
    // generated from it.
    beforeOperation: [enforceUploadSize, stripImageMetadata],
    // `beforeChange` runs after the core has generated file metadata and every
    // size. Validate the rights that decide publication, and only then destroy
    // the previous objects when the image is withdrawn, so a validation error
    // aborts before any byte is deleted.
    beforeChange: [
      validateMediaRights,
      purgeOnRevoke,
    ],
    // A rights change (clearance or revocation) hides/shows the image on every
    // published page that references it: invalidate the whole frontend layout.
    afterChange: [
      async ({ doc }) => {
        invalidateContent({ tags: [CONTENT_TAGS.media] })
        return doc
      },
    ],
    afterDelete: [
      async () => {
        invalidateContent({ tags: [CONTENT_TAGS.media] })
      },
    ],
  },
  fields: [
    {
      name: "alt",
      type: "text",
      label: "Texte alternatif",
      required: true,
      admin: {
        description:
          "Obligatoire, en français : décrit l’image, pas un mot-clé SEO. Une image sans texte alternatif ne part jamais sur le site.",
      },
    },
    {
      name: "caption",
      type: "text",
      label: "Légende",
      access: { create: ownerOrDeveloperField, update: ownerOrDeveloperField },
    },
    {
      name: "credit",
      type: "text",
      label: "Crédit",
      access: { create: ownerOrDeveloperField, update: ownerOrDeveloperField },
      admin: { description: "Photographe ou source de l’image." },
    },
    {
      type: "collapsible",
      label: "Droits et autorisations",
      admin: {
        description:
          "Ces champs décident si l’image peut être publiée. Le développeur classe l’origine des droits et valide les autorisations ; le propriétaire peut valider une image déjà classée « propriété de l’entreprise », sans personne identifiable et sans marque client.",
      },
      fields: [
        {
          name: "rightsBasis",
          type: "select",
          label: "Origine des droits",
          required: true,
          defaultValue: "unknown",
          options: [
            { label: "Propriété de l’entreprise", value: "company-owned" },
            { label: "Licence acquise", value: "licensed" },
            { label: "Fournie par le client", value: "client-supplied" },
            { label: "Inconnue", value: "unknown" },
          ],
          // Classification is the developer's evidence, and the owner's
          // clearance predicate reads it: if the owner could write it, the same
          // request could supply the fact that authorises the clearance.
          access: { create: developerOnlyField, update: developerOnlyField },
          admin: {
            description:
              "Classe l’image (propriété de l’entreprise, licence, fournie par le client). Réservé au développeur : c’est la preuve sur laquelle repose la validation des droits.",
          },
        },
        {
          name: "rightsStatus",
          type: "select",
          label: "Statut des droits",
          required: true,
          defaultValue: "pending",
          index: true,
          options: [
            { label: "En attente", value: "pending" },
            { label: "Validés (utilisable)", value: "cleared" },
            { label: "Retirés", value: "revoked" },
          ],
          access: { create: ownerMayClearRights, update: ownerMayClearRights },
          admin: {
            description:
              "Seul un média « Validés » peut illustrer une page publiée. Le propriétaire ne peut valider qu’une image déjà classée « propriété de l’entreprise » par le développeur, sans personne identifiable et sans marque client. « Retirés » supprime définitivement le fichier du stockage public : pour remettre l’image en ligne, téléversez un nouveau fichier et validez de nouveau ses droits.",
          },
        },
        {
          name: "rightsReference",
          type: "text",
          label: "Référence des droits",
          access: { create: ownerOrDeveloperField, update: ownerOrDeveloperField },
          admin: {
            description:
              "Licence, facture, autorisation ou référence de propriété. Obligatoire pour déclarer l’image utilisable.",
          },
        },
        {
          name: "peoplePresent",
          type: "checkbox",
          label: "Personnes identifiables",
          defaultValue: false,
          access: { create: developerOnlyField, update: developerOnlyField },
        },
        {
          name: "releaseStatus",
          type: "select",
          label: "Autorisation de diffusion",
          defaultValue: "not-required",
          options: [
            { label: "Non requise", value: "not-required" },
            { label: "En attente", value: "pending" },
            { label: "Obtenue", value: "cleared" },
          ],
          access: { create: developerOnlyField, update: developerOnlyField },
        },
        {
          name: "releaseReference",
          type: "text",
          label: "Référence de l’autorisation de diffusion",
          access: { create: developerOnlyField, update: developerOnlyField },
        },
        {
          name: "clientMarks",
          type: "checkbox",
          label: "Marque ou site client identifiable",
          defaultValue: false,
          access: { create: developerOnlyField, update: developerOnlyField },
        },
        {
          name: "clientPermission",
          type: "checkbox",
          label: "Autorisation du client",
          defaultValue: false,
          access: { create: developerOnlyField, update: developerOnlyField },
        },
        {
          name: "clientPermissionRef",
          type: "text",
          label: "Référence de l’autorisation client",
          access: { create: developerOnlyField, update: developerOnlyField },
        },
        {
          name: "trademarkPermission",
          type: "checkbox",
          label: "Autorisation de la marque",
          defaultValue: false,
          access: { create: developerOnlyField, update: developerOnlyField },
        },
        {
          name: "trademarkPermissionRef",
          type: "text",
          label: "Référence de l’autorisation de marque",
          access: { create: developerOnlyField, update: developerOnlyField },
        },
        {
          name: "takenAt",
          type: "date",
          label: "Date de prise de vue",
          access: { create: developerOnlyField, update: developerOnlyField },
          admin: { date: { pickerAppearance: "dayOnly" } },
        },
      ],
    },
  ],
}
