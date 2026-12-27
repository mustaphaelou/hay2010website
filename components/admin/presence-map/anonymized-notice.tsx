/**
 * Non-blocking inline confidentiality reminder displayed inside « Localisation
 * sur la carte » on `projects` whenever Mode anonymisé is active (no
 * authorised `clientName`). Preserves full editorial control (Spec #224 §2,
 * #231).
 */
"use client"

import { useFormFields, useTranslation } from "@payloadcms/ui"

import { adminLanguage, type AdminLanguage } from "./shared"

interface NoticeCopy {
  readonly title: string
  readonly body: string
}

const COPY: Readonly<Record<AdminLanguage, NoticeCopy>> = {
  fr: {
    title: "Mode anonymisé actif — rappel de confidentialité",
    body: "Aucun nom de client autorisé n’est actif sur cette réalisation. Évitez de pointer précisément l’adresse d’un site client confidentiel et privilégiez la précision « Zone ». Ce rappel est informatif : il ne bloque jamais l’enregistrement ni la publication.",
  },
  en: {
    title: "Anonymised mode active — confidentiality reminder",
    body: "No authorised client name is active on this project. Avoid pinpointing a confidential client site and prefer “Zone” precision. This reminder is informational and never blocks saving or publishing.",
  },
}

export function AnonymizedMapNotice() {
  const { i18n } = useTranslation()
  const language = adminLanguage(i18n?.language)
  const copy = COPY[language]

  const formState = useFormFields(([fields]) => ({
    clientName: fields?.clientName?.value,
    clientPermission: fields?.clientPermission?.value,
    clientPermissionRef: fields?.clientPermissionRef?.value,
  }))

  const clientName =
    typeof formState.clientName === "string" ? formState.clientName.trim() : ""
  const clientPermissionRef =
    typeof formState.clientPermissionRef === "string"
      ? formState.clientPermissionRef.trim()
      : ""
  const hasAuthorizedClient =
    clientName.length > 0 &&
    formState.clientPermission === true &&
    clientPermissionRef.length > 0

  if (hasAuthorizedClient) return null

  return (
    <div
      role="note"
      data-hay-map-anonymized-notice
      data-language={language}
      className="hay-map-editor__notice hay-map-editor__notice--warning"
    >
      <strong className="hay-map-editor__notice-title">{copy.title}</strong>
      <p className="hay-map-editor__notice-body">{copy.body}</p>
    </div>
  )
}
