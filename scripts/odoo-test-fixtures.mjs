/**
 * Shared content literals for the loopback Odoo JSON-2 fake and its tests
 * (#185/#186). Keeping the expected bytes in one module makes the fake's seed
 * and every byte assertion read the same source of truth.
 */
export const PDF_101 = [
  "%PDF-1.4",
  "% Odoo JSON-2 loopback fixture - dossier 101",
  "1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj",
  "2 0 obj << /Type /Pages /Kids [] /Count 0 >> endobj",
  "trailer << /Root 1 0 R >>",
  "%%EOF",
  "",
].join("\n")

export const PLAN_101 =
  "HAY2010 - Planning d'intervention (Odoo)\nDossier : ODOO-PRJ-101\nOrganisation : FIX-ORG-A\n"
export const NOTE_101 =
  "CONFIDENTIEL INTERNE ODOO - ne doit jamais etre expose dans l'Espace client.\n"
export const REVOKED_101 =
  "ACCES RETIRE ODOO - ancien bordereau retire, ne doit jamais etre expose.\n"
export const NOTE_102 =
  "NOTE INTERNE ODOO - dossier 102, aucun document partage.\n"
export const PROPOSAL_201 =
  "HAY2010 - Proposition reservee a FIX-ORG-B (Odoo)\nDossier : ODOO-DEV-201\n"
