/**
 * Optional « Importer GeoJSON / KML » helper inside « Localisation sur la
 * carte » on `projects` (#231, Spec #224 §2).
 *
 * Accepts a `.geojson` / `.json` / `.kml` file or pasted content, parses and
 * normalises it via `lib/map/import.ts`, and appends validated `mapItems[]`
 * rows (with derived centroids) directly into Payload form state.
 */
"use client"

import { useRef, useState, type ChangeEvent } from "react"
import { useForm, useFormFields, useTranslation } from "@payloadcms/ui"

import { MAX_MAP_IMPORT_BYTES, parseMapImport } from "../../../lib/map/import"
import { adminLanguage, panelStyle, type AdminLanguage } from "./shared"

interface ImporterCopy {
  readonly title: string
  readonly intro: string
  readonly fileLabel: string
  readonly pasteLabel: string
  readonly pastePlaceholder: string
  readonly importButton: string
  readonly clearButton: string
  readonly showOnMapHint: string
  readonly successSingle: string
  readonly successMultiple: (count: number) => string
  readonly readError: string
  readonly fileTooLargeError: string
}

const COPY: Readonly<Record<AdminLanguage, ImporterCopy>> = {
  fr: {
    title: "Importer GeoJSON / KML",
    intro:
      "Importez des tracés exportés depuis Google Earth, QGIS ou AutoCAD (Point, LineString, MultiLineString ou MultiGeometry KML). Les centroïdes sont calculés automatiquement.",
    fileLabel: "Choisir un fichier (.geojson, .json, .kml)",
    pasteLabel: "Ou coller le contenu GeoJSON / KML",
    pastePlaceholder: '{"type":"FeatureCollection","features":[...]} ou <kml>...</kml>',
    importButton: "Importer les tracés",
    clearButton: "Vider",
    showOnMapHint:
      "Rappel : « Afficher sur la carte » est désactivé. Activez-le lorsque vous souhaitez afficher ces tracés sur le site.",
    successSingle: "1 tracé ajouté dans « Tracés d’intervention ».",
    successMultiple: (count) =>
      `${count} tracés ajoutés dans « Tracés d’intervention ».`,
    readError: "Impossible de lire le fichier sélectionné.",
    fileTooLargeError:
      "Fichier trop volumineux : la taille maximale autorisée est de 5 Mo.",
  },
  en: {
    title: "Import GeoJSON / KML",
    intro:
      "Import traces exported from Google Earth, QGIS or AutoCAD (Point, LineString, MultiLineString or KML MultiGeometry). Centroids are computed automatically.",
    fileLabel: "Choose a file (.geojson, .json, .kml)",
    pasteLabel: "Or paste GeoJSON / KML content",
    pastePlaceholder: '{"type":"FeatureCollection","features":[...]} or <kml>...</kml>',
    importButton: "Import traces",
    clearButton: "Clear",
    showOnMapHint:
      "Reminder: “Afficher sur la carte” is currently off. Enable it when ready to display these traces publicly.",
    successSingle: "1 trace added to “Tracés d’intervention”.",
    successMultiple: (count) =>
      `${count} traces added to “Tracés d’intervention”.`,
    readError: "Could not read the selected file.",
    fileTooLargeError: "File too large: the maximum allowed size is 5 MB.",
  },
}

export function MapItemsImporter() {
  const { i18n } = useTranslation()
  const language = adminLanguage(i18n?.language)
  const copy = COPY[language]

  const { addFieldRow, getDataByPath, disabled } = useForm()
  const showOnMap = useFormFields(([fields]) => fields?.showOnMap?.value)

  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const [rawText, setRawText] = useState("")
  const [fileName, setFileName] = useState<string | undefined>(undefined)
  const [error, setError] = useState<string | null>(null)
  const [warnings, setWarnings] = useState<readonly string[]>([])
  const [success, setSuccess] = useState<string | null>(null)

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return
    setError(null)
    setWarnings([])
    setSuccess(null)
    if (file.size > MAX_MAP_IMPORT_BYTES) {
      setError(copy.fileTooLargeError)
      if (fileInputRef.current) fileInputRef.current.value = ""
      return
    }
    try {
      const content = await file.text()
      setRawText(content)
      setFileName(file.name)
    } catch {
      setError(copy.readError)
    }
  }

  const handleImport = () => {
    setError(null)
    setWarnings([])
    setSuccess(null)

    const result = parseMapImport(rawText, { fileName })
    if (!result.ok) {
      setError(result.error)
      return
    }

    const existing = getDataByPath<unknown[]>("mapItems")
    const startIndex = Array.isArray(existing) ? existing.length : 0

    result.items.forEach((item, offset) => {
      const label = item.label ?? ""
      addFieldRow({
        path: "mapItems",
        schemaPath: "projects.mapItems",
        rowIndex: startIndex + offset,
        subFieldState: {
          label: {
            initialValue: label,
            passesCondition: true,
            valid: true,
            value: label,
          },
          geometryType: {
            initialValue: item.geometryType,
            passesCondition: true,
            valid: true,
            value: item.geometryType,
          },
          geometry: {
            initialValue: item.geometry,
            passesCondition: true,
            valid: true,
            value: item.geometry,
          },
          "centroid.lat": {
            initialValue: item.centroid.lat,
            passesCondition: true,
            valid: true,
            value: item.centroid.lat,
          },
          "centroid.lng": {
            initialValue: item.centroid.lng,
            passesCondition: true,
            valid: true,
            value: item.centroid.lng,
          },
        },
      })
    })

    setWarnings(result.warnings)
    setSuccess(
      result.items.length === 1
        ? copy.successSingle
        : copy.successMultiple(result.items.length)
    )
    setRawText("")
    setFileName(undefined)
    if (fileInputRef.current) {
      fileInputRef.current.value = ""
    }
  }

  const handleClear = () => {
    setRawText("")
    setFileName(undefined)
    setError(null)
    setWarnings([])
    setSuccess(null)
    if (fileInputRef.current) {
      fileInputRef.current.value = ""
    }
  }

  return (
    <section
      data-hay-map-importer
      data-language={language}
      aria-labelledby="hay-map-importer-title"
      style={panelStyle}
    >
      <details className="hay-map-editor__details">
        <summary
          id="hay-map-importer-title"
          className="hay-map-editor__summary"
        >
          {copy.title}
        </summary>
        <div className="hay-map-editor__importer-body">
          <p className="hay-map-editor__help">{copy.intro}</p>

          <label className="hay-map-editor__label">
            <span>{copy.fileLabel}</span>
            <input
              ref={fileInputRef}
              type="file"
              accept=".geojson,.json,.kml,application/geo+json,application/json,application/vnd.google-earth.kml+xml"
              disabled={disabled}
              onChange={handleFileChange}
              className="hay-map-editor__file-input"
            />
          </label>

          <label className="hay-map-editor__label">
            <span>{copy.pasteLabel}</span>
            <textarea
              value={rawText}
              disabled={disabled}
              onChange={(event) => {
                setRawText(event.target.value)
                setFileName(undefined)
              }}
              rows={5}
              placeholder={copy.pastePlaceholder}
              className="hay-map-editor__textarea"
            />
          </label>

          <div className="hay-map-editor__actions">
            <button
              type="button"
              disabled={disabled || rawText.trim().length === 0}
              onClick={handleImport}
              className="hay-map-editor__btn hay-map-editor__btn--primary"
            >
              {copy.importButton}
            </button>
            <button
              type="button"
              disabled={disabled || rawText.length === 0}
              onClick={handleClear}
              className="hay-map-editor__btn"
            >
              {copy.clearButton}
            </button>
          </div>

          {error ? (
            <div
              role="alert"
              data-hay-map-importer-error
              className="hay-map-editor__notice hay-map-editor__notice--error"
            >
              {error}
            </div>
          ) : null}

          {warnings.length > 0 ? (
            <div
              role="status"
              data-hay-map-importer-warnings
              className="hay-map-editor__notice hay-map-editor__notice--warning"
            >
              {warnings.map((warning, idx) => (
                <p key={`${idx}-${warning}`} className="hay-map-editor__notice-body">
                  {warning}
                </p>
              ))}
            </div>
          ) : null}

          {success ? (
            <div
              role="status"
              data-hay-map-importer-success
              className="hay-map-editor__notice hay-map-editor__notice--success"
            >
              <p className="hay-map-editor__notice-body">{success}</p>
              {showOnMap !== true ? (
                <p className="hay-map-editor__notice-body">
                  {copy.showOnMapHint}
                </p>
              ) : null}
            </div>
          ) : null}
        </div>
      </details>
    </section>
  )
}
