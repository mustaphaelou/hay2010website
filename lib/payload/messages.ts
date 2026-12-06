/**
 * Language of a user-facing hook message.
 *
 * The admin UI is French by default and English when the operator's admin
 * language is English; Payload exposes the negotiated language on
 * `req.i18n.language`. Collection hooks run before Payload formats a validation
 * body, so the message they attach to `path: "file"` is the only text the editor
 * sees for that failure — it must speak their language.
 *
 * Shared by the upload gates (`client-logo-upload.ts`, `image-metadata.ts`) so
 * "English when the admin language is English, French otherwise" is decided in
 * exactly one place.
 */

/** The two languages the back-office copy is written in. */
export type MessageLanguage = "fr" | "en"

/** The admin UI language, French unless it is English. */
export function messageLanguage(language: string | undefined): MessageLanguage {
  return typeof language === "string" && language.startsWith("en") ? "en" : "fr"
}
