/**
 * `projects` — named case studies behind `/realisations/{slug}` (content model
 * §5.2 `projects`, realisations strategy §4, ticket #30 schema).
 *
 * The *model* and its publish rules are what this ticket delivers; public
 * presence is the one Publication decision's answer (ADR-0008):
 *
 * - a named case study is publishable only when the permission fields are
 *   recorded: a `clientName` requires the written client authorisation and its
 *   reference (content model §5.2, §9.3);
 * - an anonymized card requires its `evidenceReference` and no `clientName`;
 * - the cover and gallery images pass the same media-rights gate as every other
 *   upload (owed permission = no publish);
 * - identifiable people require the project-level `peopleRelease`, and a
 *   testimonial requires `testimonialPermission` + reference.
 *
 * The owner drafts; permanent deletion stays developer-only (unpublish instead).
 */
import { ValidationError } from "payload"
import type { CollectionBeforeValidateHook, CollectionConfig } from "payload"

import {
  canAccessAdmin,
  canCreateContent,
  deleteDeveloperOnly,
  developerOnlyField,
  ownerOrDeveloperField,
  readPublishedOrStaff,
  updateContent,
} from "../access/roles"
import { richTextField, seoField, textareaField, textField, uploadField } from "../lib/payload/fields"
import { normalizeAndValidateMapItems } from "../lib/payload/map-fields"
import {
  preventEditorPublish,
  publishedMediaRightsHook,
  resolveMediaValue,
} from "../lib/payload/media-rights"
import {
  isValidExpectedCompletionYear,
  projectEligibility,
} from "../lib/payload/project-eligibility"
import { CONTENT_TAGS, invalidateContent } from "../lib/payload/revalidate"

/**
 * Resolve every upload referenced by a project (cover, gallery images, and
 * street-specific map trace photos).
 */
async function referencedMediaIds(merged: Record<string, unknown>): Promise<unknown[]> {
  const values: unknown[] = []
  if (merged.cover !== undefined && merged.cover !== null && merged.cover !== "") {
    values.push(merged.cover)
  }
  const gallery = Array.isArray(merged.gallery) ? merged.gallery : []
  for (const item of gallery) {
    const image = (item as { image?: unknown } | null)?.image
    if (image !== undefined && image !== null && image !== "") values.push(image)
  }
  const mapItems = Array.isArray(merged.mapItems) ? merged.mapItems : []
  for (const trace of mapItems) {
    const photos = (trace as { photos?: unknown } | null)?.photos
    if (!Array.isArray(photos)) continue
    for (const photo of photos) {
      const image = (photo as { image?: unknown } | null)?.image
      if (image !== undefined && image !== null && image !== "") values.push(image)
    }
  }
  return values
}

/**
 * Validate `mapItems[]` geometry/type alignment and recompute deterministic
 * `centroid` (`lat`/`lng`) coordinates on every save that supplies `mapItems`
 * (or on publish, checking the merged record). Mode anonymisé coordinates
 * remain non-blocking.
 */
export const normalizeProjectMapItems: CollectionBeforeValidateHook = ({
  data,
  originalDoc,
}) => {
  const incoming = data as Record<string, unknown> | undefined
  const original = (originalDoc ?? {}) as Record<string, unknown>
  const hasIncomingItems = Array.isArray(incoming?.mapItems)
  const mergedStatus = incoming?._status ?? original._status

  if (!hasIncomingItems && mergedStatus !== "published") return data

  const sourceItems = hasIncomingItems
    ? (incoming!.mapItems as readonly unknown[])
    : Array.isArray(original.mapItems)
      ? (original.mapItems as readonly unknown[])
      : null

  if (!sourceItems) return data

  const { items, errors } = normalizeAndValidateMapItems(sourceItems)
  if (errors.length) {
    throw new ValidationError({
      errors: errors.map((error) => ({
        message: error.message,
        path: error.path,
      })),
    })
  }

  if (hasIncomingItems && data) {
    return { ...data, mapItems: items }
  }
  return data
}

/**
 * Publish validation — the permission chain of content model §5.2/§9.3.
 *
 * It reads the merged (effective) record because a publish PATCH carries only
 * `_status`; without the merge, a permission could be "missing" on the update
 * payload and the publish would silently pass (or falsely fail).
 *
 * The synchronous requirements are `projectEligibility` (ticket #99,
 * lib/payload/project-eligibility.ts): the pure module returns the shared
 * `Eligibility` decision and this hook only maps each unmet requirement onto
 * its Payload field error. The media-derived `peopleRelease` rule needs an
 * asynchronous upload read, so it stays here.
 */
export const validateProjectPublish: CollectionBeforeValidateHook = async ({
  data,
  originalDoc,
  req,
}) => {
  const merged: Record<string, unknown> = {
    ...((originalDoc ?? {}) as Record<string, unknown>),
    ...((data ?? {}) as Record<string, unknown>),
  }
  if (merged._status !== "published") return data

  const errors: Array<{ message: string; path: string }> = []

  const eligibility = projectEligibility(merged)
  if (!eligibility.eligible) {
    for (const requirement of eligibility.missing) {
      errors.push({ message: requirement.message, path: requirement.path })
    }
  }

  for (const value of await referencedMediaIds(merged)) {
    const media = await resolveMediaValue(value, req)
    if (media?.peoplePresent === true && merged.peopleRelease !== true) {
      errors.push({
        message:
          "Personnes identifiables sur une image : l’autorisation de diffusion du projet est requise (peopleRelease).",
        path: "peopleRelease",
      })
      break
    }
  }

  if (errors.length) throw new ValidationError({ errors })
  return data
}

/** The project upload fields checked by the media-rights publish gate. */
const PROJECT_UPLOAD_FIELDS = [
  "cover",
  "gallery.*.image",
  "mapItems.*.photos.*.image",
] as const

export const Projects: CollectionConfig = {
  slug: "projects",
  labels: { singular: "Étude de cas", plural: "Études de cas" },
  admin: {
    useAsTitle: "title",
    defaultColumns: ["title", "slug", "projectStatus", "clientName", "_status", "updatedAt"],
    group: "Contenu (fermé)",
    description:
      "Études de cas nommées. Une étude nommée n’est publiable qu’avec l’autorisation écrite du client ; une carte anonymisée exige une référence de preuve. La visibilité publique suit la décision de publication, dont les bloqueurs sont affichés au tableau de bord.",
  },
  versions: {
    drafts: { autosave: false },
  },
  access: {
    admin: canAccessAdmin,
    read: readPublishedOrStaff,
    create: canCreateContent,
    update: updateContent,
    delete: deleteDeveloperOnly,
  },
  hooks: {
    beforeValidate: [
      normalizeProjectMapItems,
      publishedMediaRightsHook([...PROJECT_UPLOAD_FIELDS, "seo.ogImage"]),
      validateProjectPublish,
    ],
    beforeChange: [preventEditorPublish],
    afterChange: [
      async ({ doc }) => {
        invalidateContent({
          paths: ["/realisations", "/", "/contact"],
          tags: [CONTENT_TAGS.projects],
        })
        return doc
      },
    ],
  },
  fields: [
    textField("title", "Titre", "Objet de l’étude de cas, sans nom de client inventé.", true),
    textField(
      "slug",
      "Identifiant (slug)",
      "Identifiant de la fiche Réalisation (/realisations/{slug}).",
      true
    ),
    {
      name: "services",
      type: "relationship",
      relationTo: "domaines",
      hasMany: true,
      label: "Domaines d’activité",
      required: true,
      admin: { description: "Domaines d’activité associés à la réalisation." },
    },
    textField("location", "Lieu", "Région par défaut ; une ville seulement si elle n’identifie pas le client."),
    {
      name: "year",
      type: "number",
      label: "Année",
      admin: { step: 1 },
    },
    {
      // #156 `projectStatus` — the one content-model change. The name avoids
      // Payload's own `_status` (draft/published). Absent means `livre`.
      name: "projectStatus",
      type: "select",
      label: "Statut",
      required: true,
      defaultValue: "livre",
      index: true,
      options: [
        { label: "Livré", value: "livre" },
        { label: "En cours", value: "en-cours" },
      ],
      admin: {
        description:
          "« Livré » : Réalisation publiée. « En cours » : Chantier en cours, publiable uniquement avec sa preuve d’engagement (bon de commande, ordre de service ou contrat), jamais avec un procès-verbal de réception.",
      },
    },
    {
      name: "expectedCompletion",
      type: "number",
      label: "Livraison prévue",
      validate: (value: unknown) => {
        if (value === undefined || value === null || value === "") return true
        return (
          isValidExpectedCompletionYear(value) ||
          "Livraison prévue : indiquer une année entière à quatre chiffres (2000–2100), uniquement pour un chantier en cours attesté par sa preuve d’engagement."
        )
      },
      admin: {
        step: 1,
        description:
          "Uniquement une échéance contractuelle attestée (année entière, 2000–2100).",
      },
    },
    {
      name: "clientName",
      type: "text",
      label: "Nom du client",
      admin: {
        description:
          "Ne s’affiche qu’avec l’autorisation écrite du client. Laisser vide pour une carte anonymisée.",
      },
    },
    {
      name: "clientPermission",
      type: "checkbox",
      label: "Autorisation écrite du client",
      defaultValue: false,
      admin: {
        description:
          "Obligatoire pour publier un nom de client (content model §9.3).",
      },
    },
    {
      name: "clientPermissionRef",
      type: "text",
      label: "Référence de l’autorisation client",
      access: { create: developerOnlyField, update: developerOnlyField },
    },
    textareaField("scope", "Périmètre (une ligne)"),
    richTextField("challenge", "Contexte et enjeu"),
    richTextField("solution", "Solution mise en œuvre"),
    richTextField("results", "Résultats"),
    {
      name: "cover",
      type: "upload",
      relationTo: "media",
      label: "Image de couverture",
      admin: {
        description:
          "Optionnelle pour une carte anonymisée (repli typographique). Une image sans droits validés bloque la publication.",
      },
    },
    {
      name: "gallery",
      type: "array",
      label: "Galerie",
      fields: [uploadField("image", "Image", "Droits validés requis."), textField("caption", "Légende")],
    },
    {
      name: "peopleRelease",
      type: "checkbox",
      label: "Autorisation des personnes photographiées",
      defaultValue: false,
    },
    {
      name: "peopleReleaseRef",
      type: "text",
      label: "Référence de l’autorisation des personnes",
      access: { create: developerOnlyField, update: developerOnlyField },
    },
    {
      name: "testimonial",
      type: "textarea",
      label: "Témoignage",
      access: { create: ownerOrDeveloperField, update: ownerOrDeveloperField },
    },
    {
      name: "testimonialPermission",
      type: "checkbox",
      label: "Accord écrit de l’auteur du témoignage",
      defaultValue: false,
    },
    {
      name: "testimonialPermissionRef",
      type: "text",
      label: "Référence de l’accord du témoignage",
      access: { create: developerOnlyField, update: developerOnlyField },
    },
    {
      name: "evidenceReference",
      type: "text",
      label: "Référence de preuve",
      access: { create: developerOnlyField, update: developerOnlyField },
      admin: {
        description:
          "Contrat ou procès-verbal de réception pour une carte anonymisée ; pour un chantier en cours, la preuve d’engagement (bon de commande, ordre de service ou contrat), jamais un procès-verbal de réception.",
      },
    },
    {
      name: "featured",
      type: "checkbox",
      label: "Éligible au renvoi de la page d’accueil",
      defaultValue: false,
    },
    {
      name: "publishedAt",
      type: "date",
      label: "Date de publication",
      admin: { date: { pickerAppearance: "dayOnly" } },
    },
    {
      type: "collapsible",
      label: "Localisation sur la carte",
      admin: {
        initCollapsed: true,
        description:
          "Opt-in pour la Carte de présence (Accueil et Contact). Les chantiers « En cours » n’apparaissent jamais sur la carte. En mode anonymisé, évitez de pointer précisément un site client confidentiel (préférez la précision « Zone ») : ce rappel ne bloque jamais la publication.",
      },
      fields: [
        {
          name: "showOnMap",
          type: "checkbox",
          label: "Afficher sur la carte",
          defaultValue: false,
          admin: {
            description:
              "Désactivé par défaut. Active l’affichage des tracés d’intervention livrés sur la Carte de présence.",
          },
        },
        {
          name: "mapAnonymizedNotice",
          type: "ui",
          admin: {
            components: {
              Field:
                "/components/admin/presence-map/anonymized-notice#AnonymizedMapNotice",
            },
          },
        },
        {
          name: "mapImportHelper",
          type: "ui",
          admin: {
            components: {
              Field:
                "/components/admin/presence-map/map-items-importer#MapItemsImporter",
            },
          },
        },
        {
          name: "mapItems",
          type: "array",
          label: "Tracés d’intervention",
          admin: {
            initCollapsed: true,
            description:
              "Un ou plusieurs axes routiers (LineString / MultiLineString) ou sites ponctuels (Point) avec photographies spécifiques éventuelles soumises aux droits sur l’image.",
          },
          fields: [
            textField(
              "label",
              "Rue, avenue ou site",
              "Libellé court facultatif (ex. « Avenue Mohammed VI »)."
            ),
            {
              name: "geometryType",
              type: "select",
              label: "Type de géométrie",
              required: true,
              defaultValue: "line",
              options: [
                { label: "Tracé linéaire (rue / axe)", value: "line" },
                { label: "Point (site / poste)", value: "point" },
              ],
            },
            {
              name: "geometry",
              type: "json",
              label: "Géométrie GeoJSON",
              required: true,
              admin: {
                description:
                  "Objet GeoJSON valide (Point, LineString ou MultiLineString) aligné sur le type sélectionné.",
                components: {
                  Field:
                    "/components/admin/presence-map/trace-geometry-field-server#TraceGeometryFieldServer",
                },
              },
            },
            {
              name: "centroid",
              type: "group",
              label: "Centroïde calculé",
              admin: {
                readOnly: true,
                description:
                  "Calculé automatiquement à partir de la géométrie pour le cadrage et le clustering.",
              },
              fields: [
                {
                  name: "lat",
                  type: "number",
                  label: "Latitude",
                  admin: { readOnly: true, step: 0.000001 },
                },
                {
                  name: "lng",
                  type: "number",
                  label: "Longitude",
                  admin: { readOnly: true, step: 0.000001 },
                },
              ],
            },
            {
              name: "precision",
              type: "select",
              label: "Précision",
              options: [
                { label: "Exacte", value: "exact" },
                { label: "Zone", value: "zone" },
              ],
              admin: {
                description:
                  "Indiquez « Zone » en mode anonymisé si l’emplacement exact pourrait identifier le client.",
              },
            },
            {
              name: "photos",
              type: "array",
              label: "Photographies du tracé",
              admin: {
                initCollapsed: true,
                description:
                  "Prioritaires sur la couverture et la galerie dans la carte. Toute image sans droits validés bloque la publication.",
              },
              fields: [
                uploadField("image", "Image", "Droits validés requis."),
                textField("caption", "Légende"),
              ],
            },
          ],
        },
      ],
    },
    seoField(),
  ],
}
