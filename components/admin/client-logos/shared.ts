/**
 * Styling shared by the two Logo client custom admin fields (#72).
 *
 * The Payload admin never loads the site's Tailwind stylesheet, so both fields
 * style their boxes with inline `CSSProperties`. Keeping the common values here
 * means the guidelines and the live preview cannot drift apart. This module is
 * deliberately free of app/CMS imports: it is loaded only inside the admin.
 */
import type { CSSProperties } from "react"

/** The only two back-office languages configured in `payload.config.ts`. */
export type AdminLanguage = "fr" | "en"

/** Payload's resolved admin language; `fr` is the configured fallback. */
export function adminLanguage(language: string | undefined): AdminLanguage {
  return language === "en" ? "en" : "fr"
}

export const panelStyle: CSSProperties = {
  border: "1px solid var(--theme-elevation-150)",
  borderRadius: "4px",
  marginBottom: "24px",
  padding: "20px 24px",
  background: "var(--theme-elevation-0)",
}

export const headingStyle: CSSProperties = {
  fontSize: "16px",
  fontWeight: 600,
  margin: "0 0 4px",
}

/** Common intro typography; callers may override the bottom margin. */
export const introStyle: CSSProperties = {
  fontSize: "13px",
  margin: "0 0 12px",
  opacity: 0.8,
}
