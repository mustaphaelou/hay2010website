/**
 * `actualites` global — the Actualités listing trame (content model §5.1
 * `actualites`; ticket #30 schema).
 *
 * The owner may prepare the listing copy here and the `communiques` collection.
 * Public visibility follows the one Publication decision (ADR-0008); its
 * canonical blockers are shown on the admin dashboard, and this file describes
 * editing only.
 */
import type { GlobalConfig } from "payload"

import { readPublishedOrStaff, updateContent } from "../access/roles"
import {
  richTextField,
  seoField,
  textareaField,
  textField,
} from "../lib/payload/fields"
import {
  preventEditorPublishGlobal,
  publishedGlobalMediaRightsHook,
} from "../lib/payload/media-rights"
import { CONTENT_TAGS, invalidateContent } from "../lib/payload/revalidate"

export const Actualites: GlobalConfig = {
  slug: "actualites",
  label: "Actualités (fermée)",
  admin: {
    group: "Contenu (fermé)",
    description:
      "Modèle de la page Actualités. Le contenu est éditable ici ; sa visibilité publique suit la décision de publication, dont les bloqueurs sont affichés au tableau de bord.",
  },
  versions: {
    drafts: { autosave: false },
  },
  access: {
    read: readPublishedOrStaff,
    update: updateContent,
  },
  hooks: {
    beforeValidate: [publishedGlobalMediaRightsHook(["seo.ogImage"])],
    beforeChange: [preventEditorPublishGlobal],
    afterChange: [
      async ({ doc }) => {
        invalidateContent({ tags: [CONTENT_TAGS.actualites] })
        return doc
      },
    ],
  },
  fields: [
    {
      name: "hero",
      type: "group",
      label: "Ouverture de la liste",
      fields: [
        textField("title", "Titre de la page (h1)"),
        textareaField("subtitle", "Accroche"),
      ],
    },
    {
      name: "intro",
      type: "group",
      label: "Introduction",
      fields: [richTextField("body", "Texte d’introduction")],
    },
    seoField(),
  ],
}
