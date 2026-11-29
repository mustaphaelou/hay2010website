/**
 * Bilingual **Logo Guidelines** helper box of the Logo client Add/Edit form
 * (#72, spec #68).
 *
 * It is always visible inside the form and covers exactly the four preparation
 * rules the Administrateur needs: Format, Dimensions, Couleur, Nommage. The
 * copy is French by default and English when the Payload **admin** language is
 * English — that is `req.i18n` (resolved by Payload from the `payload-lng`
 * cookie, then `Accept-Language`, then the `fr` fallback), never the content
 * localization: the CMS deliberately enables none (content model §5).
 *
 * This is a server component on purpose. Only a React Server Component
 * receives `i18n` as a server prop, so the language resolved for the request is
 * the one rendered in the document; `npm run test:cms` asserts both languages
 * on the served admin page. It imports nothing from the app graph and stays a
 * presentation block. The import map entry is
 * `"/components/admin/client-logos/logo-guidelines#LogoGuidelines"`; regenerate
 * it with `npm run generate:importmap` after touching this file.
 */
import type { CSSProperties } from "react"

/** The only two back-office languages configured in `payload.config.ts`. */
type AdminLanguage = "fr" | "en"

/** One of the four required rules, marked for the served-HTML assertions. */
interface GuidelineRule {
  readonly key: "format" | "dimensions" | "color" | "naming"
  readonly label: string
  readonly body: string
}

interface GuidelinesCopy {
  readonly title: string
  readonly intro: string
  readonly rules: readonly GuidelineRule[]
}

/** French first: `fr` is the configured fallback, English only on request. */
const GUIDELINES: Readonly<Record<AdminLanguage, GuidelinesCopy>> = {
  fr: {
    title: "Guide des logos",
    intro:
      "Préparez chaque logo avant l’envoi : quatre règles suffisent pour un rendu net et homogène sur l’Accueil.",
    rules: [
      {
        key: "format",
        label: "Format",
        body:
          "Envoyez un SVG (meilleure qualité) ou un PNG/WebP transparent — évitez les JPG et les logos posés sur un fond blanc ou coloré.",
      },
      {
        key: "dimensions",
        label: "Dimensions",
        body:
          "Privilégiez un rapport horizontal d’environ 3:1 à 4:1 (par exemple 400 × 120 px pour un PNG), avec un cadrage serré et sans marge vide autour du logo.",
      },
      {
        key: "color",
        label: "Couleur",
        body:
          "Utilisez une version monochrome (noir ou blanc) ou à fort contraste : le site applique automatiquement des niveaux de gris et une opacité légère pour équilibrer l’ensemble des logos.",
      },
      {
        key: "naming",
        label: "Nommage",
        body:
          "Saisissez le nom exact de l’entreprise : il sert de texte alternatif pour l’accessibilité et le référencement.",
      },
    ],
  },
  en: {
    title: "Logo guidelines",
    intro:
      "Prepare every logo before uploading: four rules are enough for a crisp, consistent Accueil band.",
    rules: [
      {
        key: "format",
        label: "Format",
        body:
          "Upload an SVG (best quality) or a transparent PNG/WebP — avoid JPGs and logos with white or coloured background boxes.",
      },
      {
        key: "dimensions",
        label: "Dimensions",
        body:
          "Aim for a horizontal ratio of about 3:1 to 4:1 (for example 400 × 120 px for a PNG), tightly cropped with no empty margin around the logo.",
      },
      {
        key: "color",
        label: "Color",
        body:
          "Use a clean monochrome (black or white) or high-contrast version of the logo: the site automatically applies grayscale and a subtle opacity to keep every logo visually balanced.",
      },
      {
        key: "naming",
        label: "Naming",
        body:
          "Enter the exact company name: it is used as the alt text for accessibility and SEO.",
      },
    ],
  },
}

const panelStyle: CSSProperties = {
  border: "1px solid var(--theme-elevation-150)",
  borderRadius: "4px",
  marginBottom: "24px",
  padding: "20px 24px",
  background: "var(--theme-elevation-0)",
}

const headingStyle: CSSProperties = {
  fontSize: "16px",
  fontWeight: 600,
  margin: "0 0 4px",
}

const introStyle: CSSProperties = {
  fontSize: "13px",
  margin: "0 0 12px",
  opacity: 0.8,
}

const listStyle: CSSProperties = {
  display: "grid",
  fontSize: "13px",
  gap: "8px 16px",
  gridTemplateColumns: "max-content 1fr",
  margin: 0,
}

const termStyle: CSSProperties = { fontWeight: 600, opacity: 0.85 }

const definitionStyle: CSSProperties = { margin: 0 }

/**
 * Props handed to a field-level `admin.components.Field` server component.
 * Only the fields this block uses are declared; Payload also passes `field`,
 * `path`, `permissions`, `readOnly`, `schemaPath`, `req`, `user` and `data`.
 */
interface LogoGuidelinesProps {
  readonly i18n?: { readonly language?: string }
}

/** The always-visible, four-rule preparation box of the Logo client form. */
export function LogoGuidelines({ i18n }: LogoGuidelinesProps) {
  const language: AdminLanguage = i18n?.language === "en" ? "en" : "fr"
  const copy = GUIDELINES[language]

  return (
    <section
      data-hay-logo-guidelines
      data-language={language}
      lang={language}
      aria-labelledby="hay-logo-guidelines-title"
      style={panelStyle}
    >
      <h2 id="hay-logo-guidelines-title" style={headingStyle}>
        {copy.title}
      </h2>
      <p style={introStyle}>{copy.intro}</p>
      <dl style={listStyle}>
        {copy.rules.map((rule) => (
          <div key={rule.key} data-guideline={rule.key} style={{ display: "contents" }}>
            <dt style={termStyle}>{rule.label}</dt>
            <dd style={definitionStyle}>{rule.body}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
