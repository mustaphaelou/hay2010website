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
import { inspectRuntimeConfig, type RuntimeConfig } from "../runtime-config"
import {
  ClientPortalConfigurationError,
  ClientPortalUnavailableError,
} from "./errors"
import { getClientPortalSource } from "./index"
import type { ClientPortalSource, DossierSummary } from "./types"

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

/** Organisation-bound read operations exposed to an authorised route. */
export interface EspaceClientPortal {
  listDossiers(): Promise<EspaceClientReadOutcome<readonly DossierSummary[]>>
}

/** The Runtime Config facts this seam consumes. */
export type EspaceClientRuntimeInspection =
  | { readonly ok: true; readonly config: RuntimeConfig }
  | { readonly ok: false; readonly config: null }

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

function createPortal(
  resolveSource: (runtime: RuntimeConfig) => ClientPortalSource,
  runtime: RuntimeConfig,
  organisationRef: string
): EspaceClientPortal {
  return {
    async listDossiers() {
      try {
        return {
          status: "ok",
          value: await resolveSource(runtime).listDossiers(organisationRef),
        }
      } catch (error) {
        if (isExpectedPortalFailure(error)) return { status: "unavailable" }
        throw error
      }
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
