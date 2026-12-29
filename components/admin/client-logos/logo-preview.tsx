/**
 * **Live Homepage Preview** of the Logo client Add/Edit form (#72, spec #68).
 *
 * The Administrateur sees the uploaded mark exactly as the Accueil logo band
 * renders it — on the white surface (`#ffffff`), in the band's mark box, forced
 * to ink at 60 % opacity — plus the full-opacity hover reference (ADR-0015).
 * That is how an opaque white box, uneven padding or a washed-out mark is
 * caught before publishing.
 *
 * It reads the Payload **form state**, never the stored document directly:
 * - `file` holds the pending selection (`File`, set by the upload control);
 * - `url` holds the stored file URL of an existing record.
 * A selected file wins and is exposed through `URL.createObjectURL`, revoked on
 * cleanup so repeated replacements do not leak blob URLs. The mark is always a
 * standard `<img>` — an uploaded SVG must never be injected inline (spec #68).
 *
 * This is a client component (hooks + object URLs), registered as the
 * field-level component of a `ui` field through the generated import map:
 * `"/components/admin/client-logos/logo-preview#LogoPreview"`.
 */
"use client"

import { useEffect, useState } from "react"
import { useField, useTranslation } from "@payloadcms/ui"

import type { CSSProperties } from "react"

import { adminLanguage, headingStyle, introStyle, panelStyle } from "./shared"
import type { AdminLanguage } from "./shared"

interface PreviewCopy {
  readonly title: string
  readonly intro: string
  readonly defaultState: string
  readonly hoverState: string
  readonly empty: string
  readonly hint: string
  readonly alt: string
}

/** French first: `fr` is the configured fallback, English only on request. */
const PREVIEW: Readonly<Record<AdminLanguage, PreviewCopy>> = {
  fr: {
    title: "Aperçu sur l’Accueil",
    intro:
      "Le rendu exact du bandeau blanc : fond clair, hauteur et largeur bornées, marque monochrome à l’encre.",
    defaultState: "Rendu par défaut — opacité 60 %, encre monochrome",
    hoverState: "Référence au survol — opacité 100 %, encre monochrome",
    empty: "Sélectionnez un fichier pour afficher l’aperçu du logo.",
    hint: "Fond #ffffff et contraintes de la bande : hauteur 32 px (40 px sur écran large), largeur maximale 140 px, image contenue et marque à l’encre.",
    alt: "Aperçu du logo",
  },
  en: {
    title: "Homepage preview",
    intro:
      "Exactly how the white logo band renders it: light surface, bounded height and width, ink monochrome mark.",
    defaultState: "Default rendering — 60% opacity, ink monochrome",
    hoverState: "Hover reference — 100% opacity, ink monochrome",
    empty: "Select a file to preview the logo.",
    hint: "#ffffff surface and band constraints: 32 px high (40 px on wide screens), max width 140 px, contained image and ink mark.",
    alt: "Logo preview",
  },
}

// The preview's intro keeps a slightly wider 16px gap than the guidelines'
// 12px; the shared typography is reused with only that margin overridden.
const previewIntroStyle: CSSProperties = { ...introStyle, margin: "0 0 16px" }

/**
 * The Accueil white band surface. Inline on purpose: `#ffffff` must survive the
 * admin's theme (and the served-document assertion) whatever the dark mode is.
 */
const surfaceStyle: CSSProperties = {
  alignItems: "center",
  background: "#ffffff",
  border: "1px solid rgba(0, 0, 0, 0.12)",
  borderRadius: "4px",
  display: "flex",
  flexWrap: "wrap",
  gap: "32px",
  justifyContent: "center",
  minHeight: "96px",
  padding: "32px 24px",
}

const figureStyle: CSSProperties = { margin: 0, textAlign: "center" }

const captionStyle: CSSProperties = {
  color: "rgba(0, 0, 0, 0.68)",
  fontSize: "12px",
  margin: "8px 0 0",
  maxWidth: "180px",
}

const emptyStyle: CSSProperties = {
  color: "rgba(0, 0, 0, 0.68)",
  fontSize: "13px",
  margin: 0,
  textAlign: "center",
}

const hintStyle: CSSProperties = {
  fontSize: "12px",
  margin: "10px 0 0",
  opacity: 0.75,
}

/** One mark of the band, with the exact `ClientLogoMark` box in the admin. */
function PreviewMark({
  alt,
  hover,
  src,
}: {
  alt: string
  hover: boolean
  src: string
}) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- standard <img>: an uploaded SVG is never injected inline (spec #68).
    <img
      data-hay-logo-preview-image
      className={
        hover
          ? "hay-logo-preview__mark hay-logo-preview__mark--hover"
          : "hay-logo-preview__mark"
      }
      src={src}
      alt={alt}
    />
  )
}

/** The live, always-visible preview of the pending or stored Logo client. */
export function LogoPreview() {
  const { i18n } = useTranslation()
  const language = adminLanguage(i18n?.language)
  const copy = PREVIEW[language]

  // Pending upload: the upload control writes the selected `File` at `file`.
  const { value: pendingFile } = useField<File | null>({ path: "file" })
  // Stored file: the generated upload field exposes it at `url`.
  const { value: storedUrl } = useField<string | null>({ path: "url" })
  // The company name doubles as the site's alt text — show it here too.
  const { value: clientName } = useField<string | null>({ path: "name" })

  // The blob URL is tied to the exact `File` it was created from, so a cleared
  // selection or a replacement can never show a stale mark.
  const [pendingMark, setPendingMark] = useState<{
    file: File
    url: string
  } | null>(null)

  useEffect(() => {
    if (!(pendingFile instanceof File)) return
    const objectUrl = URL.createObjectURL(pendingFile)
    // A replacement or an unmount must not leak the previous blob URL.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the preview URL is an external resource that only exists once the form has the selected File
    setPendingMark({ file: pendingFile, url: objectUrl })
    return () => URL.revokeObjectURL(objectUrl)
  }, [pendingFile])

  const pendingUrl =
    pendingMark && pendingMark.file === pendingFile ? pendingMark.url : null

  const storedSrc =
    typeof storedUrl === "string" && storedUrl.length > 0 ? storedUrl : null
  const src = pendingUrl ?? storedSrc
  const alt =
    typeof clientName === "string" && clientName.length > 0
      ? clientName
      : copy.alt

  return (
    <section
      data-hay-logo-preview
      data-language={language}
      data-state={src ? "ready" : "empty"}
      aria-labelledby="hay-logo-preview-title"
      style={panelStyle}
    >
      <h2 id="hay-logo-preview-title" style={headingStyle}>
        {copy.title}
      </h2>
      <p style={previewIntroStyle}>{copy.intro}</p>
      <div data-hay-logo-preview-surface style={surfaceStyle}>
        {src ? (
          <>
            <figure data-hay-logo-preview-state="default" style={figureStyle}>
              <PreviewMark alt={alt} hover={false} src={src} />
              <figcaption style={captionStyle}>{copy.defaultState}</figcaption>
            </figure>
            <figure data-hay-logo-preview-state="hover" style={figureStyle}>
              {/* The duplicate is a visual reference only. */}
              <PreviewMark alt="" hover src={src} />
              <figcaption style={captionStyle}>{copy.hoverState}</figcaption>
            </figure>
          </>
        ) : (
          <p data-hay-logo-preview-empty style={emptyStyle}>
            {copy.empty}
          </p>
        )}
      </div>
      <p style={hintStyle}>{copy.hint}</p>
    </section>
  )
}
