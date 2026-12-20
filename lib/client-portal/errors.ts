/**
 * Explicit error classes for the read-only `ClientPortalSource` seam
 * (#183, ADR-0011).
 *
 * Callers must distinguish three outcomes:
 * - empty (`[]`) — the source answered and the organisation has no dossiers
 *   (or the dossier has no shared documents);
 * - not found (`null`) — the identifier is unknown, malformed, foreign or not
 *   shared with the organisation;
 * - unavailable (`ClientPortalUnavailableError`) — the upstream source could
 *   not answer; callers must fail closed without falling back to fixture data.
 */

export class ClientPortalUnavailableError extends Error {
  constructor(
    message = "Le service de suivi des dossiers est temporairement indisponible."
  ) {
    super(message)
    this.name = "ClientPortalUnavailableError"
  }
}

export class ClientPortalConfigurationError extends Error {
  constructor(
    message = "La source de données de l’Espace client n’est pas configurée pour cet environnement."
  ) {
    super(message)
    this.name = "ClientPortalConfigurationError"
  }
}
