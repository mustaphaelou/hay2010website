/**
 * Espace client access — the server-only, session-bound read seam for the
 * private client portal surfaces (ADR-0011).
 *
 * The module resolves the runtime gate and the active Contact client once per
 * request, binds that session's Organisation client reference internally, and
 * returns typed outcomes for expected states. Routes never select a source or
 * pass an organisationRef into a read; unexpected failures still propagate.
 */
import type { ClientContactSession } from "../auth/client-policy"
import { getClientSession } from "../auth/client-session"
import {
  inspectRuntimeConfig,
  type RuntimeConfig,
  type RuntimeConfigInspection,
} from "../runtime-config"
import {
  ClientPortalConfigurationError,
  ClientPortalUnavailableError,
} from "./errors"
import { isSafePortalIdentifier } from "./id"
import { getClientPortalSource } from "./index"
import type {
  ClientPortalSource,
  DossierDetail,
  DossierSummary,
  SharedDocumentDownload,
  SharedDocumentMeta,
} from "./types"

/** Result of resolving the Espace client runtime gate and Contact client session. */
export type EspaceClientAccess =
  | { readonly status: "disabled" }
  | { readonly status: "anonymous" }
  | {
      readonly status: "authorised"
      readonly session: ClientContactSession
      readonly portal: EspaceClientPortal
    }

/** Result of one Organisation-bound portal read. */
export type EspaceClientReadOutcome<T> =
  | { readonly status: "ok"; readonly value: T }
  | { readonly status: "not-found" }
  | { readonly status: "unavailable" }

/** The Documents partagés sub-result of the aggregate Dossier client read. */
export type SharedDocumentsOutcome =
  | { readonly status: "ok"; readonly documents: readonly SharedDocumentMeta[] }
  | { readonly status: "unavailable" }

/** Result of reading one Dossier client with its Documents partagés. */
export type DossierDetailReadOutcome =
  | { readonly status: "not-found" }
  | { readonly status: "unavailable" }
  | {
      readonly status: "ok"
      readonly dossier: DossierDetail
      readonly documents: SharedDocumentsOutcome
    }

/** Organisation-bound read operations exposed to an authorised route. */
export interface EspaceClientPortal {
  listDossiers(): Promise<EspaceClientReadOutcome<readonly DossierSummary[]>>
  getDossier(dossierId: string): Promise<DossierDetailReadOutcome>
  openSharedDocument(
    dossierId: string,
    documentId: string
  ): Promise<EspaceClientReadOutcome<SharedDocumentDownload>>
}

/** Pick from each union member, so the union's discrimination survives. */
type DistributivePick<T, K extends keyof T> = T extends unknown
  ? Pick<T, K>
  : never

/**
 * The Runtime Config facts this seam consumes: the `ok`/`config` slice of
 * RuntimeConfigInspection, without the operational fields this seam does not read.
 */
export type EspaceClientRuntimeInspection = DistributivePick<
  RuntimeConfigInspection,
  "ok" | "config"
>

/** Dependencies accepted by the injectable access factory. */
export interface EspaceClientAccessDependencies {
  readonly inspectRuntime: () => EspaceClientRuntimeInspection
  readonly resolveSession: (
    headers?: Headers
  ) => Promise<ClientContactSession | null>
  readonly resolveSource: (runtime: RuntimeConfig) => ClientPortalSource
}

function isExpectedPortalFailure(error: unknown): boolean {
  return (
    error instanceof ClientPortalUnavailableError ||
    error instanceof ClientPortalConfigurationError
  )
}

type ExpectedPortalRead<T> =
  { readonly ok: true; readonly value: T } | { readonly ok: false }

/**
 * Run one portal read and classify its expected failures. Unexpected failures
 * propagate unchanged.
 */
async function attemptPortalRead<T>(
  read: () => Promise<T> | T
): Promise<ExpectedPortalRead<T>> {
  try {
    return { ok: true, value: await read() }
  } catch (error) {
    if (!isExpectedPortalFailure(error)) throw error
    return { ok: false }
  }
}

function createPortal(
  resolveSource: (runtime: RuntimeConfig) => ClientPortalSource,
  runtime: RuntimeConfig,
  organisationRef: string
): EspaceClientPortal {
  const source = () => resolveSource(runtime)

  return {
    async listDossiers() {
      const result = await attemptPortalRead(() =>
        source().listDossiers(organisationRef)
      )
      if (!result.ok) return { status: "unavailable" }
      return { status: "ok", value: result.value }
    },

    async getDossier(dossierId) {
      if (!isSafePortalIdentifier(dossierId)) return { status: "not-found" }

      const dossierRead = await attemptPortalRead(async () => {
        const portalSource = source()
        const dossier = await portalSource.getDossier(
          organisationRef,
          dossierId
        )
        return { portalSource, dossier }
      })
      if (!dossierRead.ok) return { status: "unavailable" }

      const { portalSource, dossier } = dossierRead.value
      if (dossier === null) return { status: "not-found" }

      const documentsRead = await attemptPortalRead(() =>
        portalSource.listSharedDocuments(organisationRef, dossierId)
      )
      if (!documentsRead.ok) {
        return {
          status: "ok",
          dossier,
          documents: { status: "unavailable" },
        }
      }
      if (documentsRead.value === null) return { status: "not-found" }
      return {
        status: "ok",
        dossier,
        documents: { status: "ok", documents: documentsRead.value },
      }
    },

    async openSharedDocument(dossierId, documentId) {
      if (
        !isSafePortalIdentifier(dossierId) ||
        !isSafePortalIdentifier(documentId)
      ) {
        return { status: "not-found" }
      }

      const download = await attemptPortalRead(() =>
        source().openSharedDocument(organisationRef, dossierId, documentId)
      )
      if (!download.ok) return { status: "unavailable" }
      return download.value
        ? { status: "ok", value: download.value }
        : { status: "not-found" }
    },
  }
}

/**
 * Resolve one request's Espace client access with injected dependencies.
 * This factory is the test interface for the access seam.
 */
export async function createEspaceClientAccess(
  dependencies: EspaceClientAccessDependencies,
  requestHeaders?: Headers
): Promise<EspaceClientAccess> {
  const inspection = dependencies.inspectRuntime()
  if (!inspection.ok || !inspection.config.clientPortal.enabled) {
    return { status: "disabled" }
  }

  const session = await dependencies.resolveSession(requestHeaders)
  if (!session) return { status: "anonymous" }

  return {
    status: "authorised",
    session,
    portal: createPortal(
      dependencies.resolveSource,
      inspection.config,
      session.organisationRef
    ),
  }
}

/** Default production wiring for the Espace client read surfaces. */
export async function getEspaceClientAccess(
  requestHeaders?: Headers
): Promise<EspaceClientAccess> {
  return createEspaceClientAccess(
    {
      inspectRuntime: inspectRuntimeConfig,
      resolveSession: getClientSession,
      resolveSource: getClientPortalSource,
    },
    requestHeaders
  )
}
