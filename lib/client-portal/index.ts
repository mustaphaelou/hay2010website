/**
 * Single seam entry point for the Espace client data source (#183, ADR-0011).
 *
 * Every Espace client route goes through `getClientPortalSource()` and never
 * imports a provider directly.
 *
 * Fail-closed rules:
 * - `disabled` (or `!enabled`): throws `ClientPortalConfigurationError`.
 * - `fixture`: allowed strictly outside `production`; defense-in-depth check
 *   here backs up `lib/runtime-config.ts`.
 * - `odoo`: reserved until #185; throws `ClientPortalConfigurationError` with
 *   no fallback to fixture data.
 */
import { readRuntimeConfig, type RuntimeConfig } from "../runtime-config"
import {
  buildContentDispositionHeader,
  formatFileSize,
  formatMediaTypeLabel,
  normalizeMediaType,
  safeDownloadMediaType,
} from "./documents"
import {
  ClientPortalConfigurationError,
  ClientPortalUnavailableError,
} from "./errors"
import { isSafePortalIdentifier } from "./id"
import { getFixtureClientPortalSource } from "./providers/fixture"
import {
  DOSSIER_KIND_LABELS,
  type ClientPortalSource,
  type DossierDetail,
  type DossierDetailField,
  type DossierKind,
  type DossierStatus,
  type DossierSummary,
  type SharedDocumentDownload,
  type SharedDocumentMeta,
} from "./types"

export {
  buildContentDispositionHeader,
  ClientPortalConfigurationError,
  ClientPortalUnavailableError,
  DOSSIER_KIND_LABELS,
  formatFileSize,
  formatMediaTypeLabel,
  isSafePortalIdentifier,
  normalizeMediaType,
  safeDownloadMediaType,
}
export type {
  ClientPortalSource,
  DossierDetail,
  DossierDetailField,
  DossierKind,
  DossierStatus,
  DossierSummary,
  SharedDocumentDownload,
  SharedDocumentMeta,
}

const FRENCH_DATE_FORMATTER = new Intl.DateTimeFormat("fr-FR", {
  day: "numeric",
  month: "long",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Africa/Casablanca",
})

/** Format an ISO timestamp deterministically in French (Rabat time zone). */
export function formatDossierUpdatedAt(isoTimestamp: string): string {
  const parsed = new Date(isoTimestamp)
  if (Number.isNaN(parsed.getTime())) return isoTimestamp
  return FRENCH_DATE_FORMATTER.format(parsed)
}

/** Format a shared-document ISO timestamp deterministically in French (Rabat time zone). */
export function formatSharedDocumentDate(isoTimestamp: string): string {
  return formatDossierUpdatedAt(isoTimestamp)
}

/**
 * Resolve the configured read-only `ClientPortalSource`.
 * Never falls back from `odoo`, `disabled`, or misconfiguration to `fixture`.
 */
export function getClientPortalSource(
  runtime: RuntimeConfig = readRuntimeConfig()
): ClientPortalSource {
  if (!runtime.clientPortal.enabled) {
    throw new ClientPortalConfigurationError(
      "L’Espace client est désactivé dans cette configuration."
    )
  }

  switch (runtime.clientPortal.source) {
    case "fixture":
      if (runtime.siteEnv === "production") {
        throw new ClientPortalConfigurationError(
          "La source de démonstration ne peut jamais être utilisée en production."
        )
      }
      return getFixtureClientPortalSource()
    case "odoo":
      throw new ClientPortalConfigurationError(
        "L’adaptateur Odoo n’est pas encore activé."
      )
    case "disabled":
    default:
      throw new ClientPortalConfigurationError()
  }
}
