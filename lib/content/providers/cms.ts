/**
 * CMS content source — the Payload implementation of the #21 `ContentSource`
 * seam (docs/build/content-seam.md §9, extended by #30).
 *
 * This file is the ONLY module in the app that talks to Payload. It is loaded
 * through a dynamic `import()` from `lib/content/index.ts`, so a fixture build
 * and the whole `npm test` suite never bundle or boot a database. It is
 * activated by `CONTENT_SOURCE=cms` + `DATABASE_URL` (+ `PAYLOAD_SECRET` for
 * the admin), as documented in docs/build/cms.md.
 *
 * #30 maps the structured globals/collections of docs/content/content-model.md
 * §5 onto the seam's block union:
 *
 *   homepage     → Accueil document (hero, intro, domaines, repères, réalisations
 *                  teaser, engagements, contact CTA)
 *   entreprise   → À propos document (intro + chapters + contact CTA)
 *   metiers      → domain index document (intro + domain list placement)
 *   realisations → Réalisations document (hero, intro, services, references,
 *                  documentation, method, contact CTA; the qualifications
 *                  section is structural and code-owned, not a content block)
 *   contact      → Contact document (intro, email band, sections, steps)
 *   carrieres    → Carrières document (hero + culture intro)
 *   domaines     → domain documents (presentation, prestations, methods, CTA)
 *   jobs         → candidate job openings + their state facts (the Publication
 *                  decision applies revision, opening state and closing date)
 *   communiques  → actualités (candidate stub: no CMS communiqué read exists)
 *
 * Publication semantics are the seam's contract (docs/build/content-seam.md §5):
 * this provider supplies state facts and documents only, and the pure
 * Publication decision applies the code-owned conditions before the publication
 * state — a record published in the admin never opens a code-owned gate. That
 * is what makes the P2/P3 pages and the two gated domains impossible to open
 * from the admin, and it is asserted by docs/build/cms.md's verification suite.
 *
 * Code-owned content injected here on purpose (never CMS-editable):
 * - the repères band (`lib/site/facts.ts`);
 * - the qualifications section placement and fallback
 *   (`lib/site/realisations.ts`, `lib/content/conditioned.ts`);
 * - the F-113 careers channel and the legal pages' publish state;
 * - link destinations (the admin stores a target enum, `lib/payload/link-targets.ts`).
 */
import { AsyncLocalStorage } from "node:async_hooks"

import { CAREERS_CHANNEL_CLOSED } from "@/lib/content/conditioned"
import { mediaRightsCleared } from "@/lib/content/media-rights"
import {
  evaluatePublication,
  PRODUCTION_RUBRIQUE_PUBLICATION_POLICY,
  rubriqueSubject,
  type PublicationDecision,
} from "@/lib/content/publication-decision"
import type { Payload } from "payload"
import type { Config } from "@/payload-types"
import type {
  ActualiteSnapshot,
  ActualiteCandidate,
  CareersChannel,
  CaseStudyDocument,
  ClientLogo,
  ContentBlock,
  ContentLink,
  ContentSource,
  DomaineSnapshot,
  DomainDocument,
  DomainSlug,
  HeroBlock,
  JobOpening,
  JobOpeningCandidate,
  MediaRecord,
  OffreEmploiSnapshot,
  PageDocument,
  PublishState,
  RealisationFamilySnapshot,
  RubriqueSnapshot,
  RubriqueKey,
  SectionsBlock,
  StepsBlock,
} from "@/lib/content/types"
import { REPERES } from "@/lib/site/facts"
import { readRuntimeConfig } from "@/lib/runtime-config"
import { RUBRIQUE_REGISTRY } from "@/lib/site/rubrique-registry"
import {
  DOMAIN_KEYS,
  LEGAL_PAGE_KEYS,
  PAGE_GLOBALS,
} from "@/lib/payload/content-map"
import { resolveLinkTarget } from "@/lib/payload/link-targets"
import { richTextToParagraphs, richTextToPlainText } from "@/lib/payload/rich-text"
import { RUBRIQUE_ROUTES } from "@/lib/payload/revalidate"

/** A global slug of the generated config (page trames + Actualités listing). */
type PageGlobal = keyof Config["globals"]

/** Resolve a CMS label/target pair to a seam link; legacy or raw. */
type LinkResolver = (
  label: unknown,
  target: unknown
) => ContentLink | null | Promise<ContentLink | null>

/** A job row of the Payload `jobs` collection. */
type JobRow = Config["collections"]["jobs"]

const REGISTERED_RUBRIQUE_KEYS: ReadonlySet<RubriqueKey> = new Set(
  RUBRIQUE_REGISTRY.map((entry) => entry.key)
)

/** One Payload client per server process (it owns the Postgres pool). */
let payloadPromise: Promise<Payload> | null = null

/** Lazily boot Payload with the repo config. Dynamic imports keep it CMS-only. */
async function getPayloadClient(): Promise<Payload> {
  if (!payloadPromise) {
    payloadPromise = (async () => {
      // Runtime Config has already failed closed in a running CMS deployment
      // without a database; this guard keeps the provider honest if it is ever
      // reached directly.
      if (!readRuntimeConfig().databaseUrl) {
        throw new Error(
          "CONTENT_SOURCE=cms requires DATABASE_URL. Configure it in .env.local (see docs/build/cms.md) " +
            "or use CONTENT_SOURCE=fixture (défaut)."
        )
      }
      const { getPayload } = await import("payload")
      const { default: config } = await import("@payload-config")
      return getPayload({ config })
    })().catch((error: unknown) => {
      // Let a later request retry instead of caching a rejected promise forever.
      payloadPromise = null
      throw error
    })
  }
  return payloadPromise
}

/* ------------------------------------------------------------------------- *
 * Mapping helpers
 * ------------------------------------------------------------------------- */

/** A non-empty trimmed string, or `undefined`. */
function text(value: unknown): string | undefined {
  return typeof value === "string" && value.trim().length > 0 ? value : undefined
}

/** The media id of an upload relation (id or populated document). */
function mediaId(value: unknown): string | undefined {
  if (typeof value === "number" || typeof value === "string") return String(value)
  if (value && typeof value === "object" && "id" in value) {
    const id = (value as { id?: unknown }).id
    if (id !== undefined && id !== null) return String(id)
  }
  return undefined
}

/**
 * Normalise a Payload file URL for `next/image`.
 *
 * The local-disk fallback returns an absolute URL built from `serverURL`; an
 * absolute same-origin URL is treated as a remote image by Next, so it is
 * reduced to its pathname. Object-storage URLs (R2 public domain) stay
 * absolute — #32/#31 own the `images.remotePatterns` entry for that domain.
 */
function normalizeMediaUrl(
  url: string | null | undefined,
  serverUrl: string
): string | undefined {
  if (!url) return undefined
  try {
    const parsed = new URL(url)
    const base = new URL(serverUrl)
    if (parsed.origin === base.origin) return `${parsed.pathname}${parsed.search}`
  } catch {
    // Relative URL: use as-is.
  }
  return url
}

/** Map a CMS media row to the seam record; `null` when rights are not cleared. */
function toMediaRecord(media: {
  id: number | string
  url?: string | null
  alt: string
  caption?: string | null
  credit?: string | null
  width?: number | null
  height?: number | null
  sizes?: Record<string, { url?: string | null } | null> | null
  rightsStatus?: string | null
  rightsBasis?: string | null
  rightsReference?: string | null
  peoplePresent?: boolean | null
  releaseStatus?: string | null
  clientMarks?: boolean | null
  clientPermission?: boolean | null
  trademarkPermission?: boolean | null
}, serverUrl: string): MediaRecord | null {
  const basis: MediaRecord["rights"]["basis"] =
    media.rightsBasis === "client-supplied"
      ? "authorised"
      : media.rightsBasis === "licensed"
        ? "licensed"
        : media.rightsBasis === "company-owned"
          ? "company-owned"
          : "unknown"

  const rights: MediaRecord["rights"] = {
    status:
      media.rightsStatus === "cleared"
        ? "cleared"
        : media.rightsStatus === "revoked"
          ? "revoked"
          : "pending",
    basis,
    permissionReference: media.rightsReference ?? undefined,
    peoplePresent: media.peoplePresent === true,
    releaseStatus:
      (media.releaseStatus as MediaRecord["rights"]["releaseStatus"]) ?? "not-required",
    clientMarks: media.clientMarks === true,
    clientPermission: media.clientPermission === true,
    trademarkPermission: media.trademarkPermission === true,
  }

  // The seam and the admin apply the same rule: only a cleared record leaves.
  if (!mediaRightsCleared(rights)) return null

  return {
    id: String(media.id),
    src: normalizeMediaUrl(media.url, serverUrl),
    // The stored 1920 px derivative: the hero serves it directly (ADR-0004) and
    // falls back to the original when the upload was smaller than the size.
    srcLarge: normalizeMediaUrl(media.sizes?.hero?.url, serverUrl),
    alt: media.alt,
    caption: media.caption?.trim() || undefined,
    credit: media.credit?.trim() || undefined,
    width: media.width ?? undefined,
    height: media.height ?? undefined,
    rights,
  }
}

/** Reverse map route → rubrique key, for gate-aware internal links. */
const ROUTE_TO_KEY: ReadonlyMap<string, RubriqueKey> = new Map(
  (Object.entries(RUBRIQUE_ROUTES) as Array<[RubriqueKey, string]>).map(
    ([key, route]) => [route, key] as const
  )
)

/** Resolve a CMS label/target pair to a raw seam link, without any gate. */
function rawLink(label: unknown, target: unknown): ContentLink | null {
  const linkLabel = text(label)
  const href = resolveLinkTarget(target)
  if (!linkLabel || !href) return null
  return { label: linkLabel, href }
}

/**
 * Legacy link mapper: an internal link to a rubrique whose gate is closed is
 * omitted (docs/build/content-seam.md §5). `mailto:` and http(s) targets are
 * code-owned and always resolve. Kept verbatim until the publication-reader
 * cutover (#205–#208); snapshot reads use `RAW_LINK_RESOLVER` instead.
 */
async function publishedLink(
  payload: Payload,
  label: unknown,
  target: unknown
): Promise<ContentLink | null> {
  const link = rawLink(label, target)
  if (!link) return null
  const { href } = link
  if (href.startsWith("mailto:") || href.startsWith("http")) {
    return link
  }
  const key = ROUTE_TO_KEY.get(href)
  if (key) {
    // One Publication decision, with the CMS state snapshot: a target that is
    // not public (code gate, missing Published revision or document) is
    // omitted from the link set.
    const decision = await rubriqueDecisionOf(payload, key)
    if (decision.status !== "public") return null
  }
  return link
}

/** Bind the legacy gate-aware link resolver to one Payload client. */
function legacyLinkResolver(payload: Payload): LinkResolver {
  return (label, target) => publishedLink(payload, label, target)
}

/** Snapshot link resolver: raw target resolution only, never a decision. */
const RAW_LINK_RESOLVER: LinkResolver = (label, target) => rawLink(label, target)

/** Gather a hero block from a CMS hero group (only when it carries a title). */
async function mapHero(
  resolveLink: LinkResolver,
  hero:
    | {
        title?: string | null
        subtitle?: string | null
        image?: unknown
        primaryCtaLabel?: string | null
        primaryCtaTarget?: string | null
        secondaryCtaLabel?: string | null
        secondaryCtaTarget?: string | null
      }
    | null
    | undefined
): Promise<HeroBlock | null> {
  const headline = text(hero?.title)
  if (!headline) return null
  const links = [
    await resolveLink(hero?.primaryCtaLabel, hero?.primaryCtaTarget),
    await resolveLink(hero?.secondaryCtaLabel, hero?.secondaryCtaTarget),
  ].filter((link): link is ContentLink => link !== null)
  return {
    kind: "hero",
    headline,
    tagline: text(hero?.subtitle),
    mediaId: mediaId(hero?.image),
    links,
  }
}

/** Gather the optional contact CTA band; it requires a title. */
async function mapContactCta(
  resolveLink: LinkResolver,
  cta:
    | {
        title?: string | null
        body?: unknown
        ctaLabel?: string | null
        ctaTarget?: string | null
      }
    | null
    | undefined,
  fallbackLink?: { label: string; target: string }
): Promise<ContentBlock | null> {
  const title = text(cta?.title)
  if (!title) return null
  const link = fallbackLink
    ? await resolveLink(
        cta?.ctaLabel ?? fallbackLink.label,
        cta?.ctaTarget ?? fallbackLink.target
      )
    : await resolveLink(cta?.ctaLabel, cta?.ctaTarget)
  return {
    kind: "contact-cta",
    title,
    body: richTextToPlainText(cta?.body) || undefined,
    link: link ?? undefined,
  }
}

/** Build a `sections` block from a titled item array. */
function mapSections(
  title: unknown,
  items: ReadonlyArray<{ title?: string | null; body?: string | null }> | null | undefined
): SectionsBlock | null {
  const blockTitle = text(title)
  const mapped = (items ?? [])
    .map((item) => ({ title: text(item.title), body: text(item.body) }))
    .filter((item): item is { title: string; body: string | undefined } => Boolean(item.title))
    .map((item) => ({ title: item.title, body: item.body }))
  if (!blockTitle && mapped.length === 0) return null
  return { kind: "sections", title: blockTitle, items: mapped }
}

/** Build a `steps` block from a titled item array. */
function mapSteps(
  title: unknown,
  items: ReadonlyArray<{ title?: string | null; body?: string | null }> | null | undefined
): StepsBlock | null {
  const stepTitle = text(title)
  const mapped = (items ?? [])
    .map((item) => ({ title: text(item.title), body: text(item.body) }))
    .filter((item): item is { title: string; body: string | undefined } => Boolean(item.title))
    .map((item) => ({ title: item.title, body: item.body }))
  if (!stepTitle && mapped.length === 0) return null
  return { kind: "steps", title: stepTitle, items: mapped }
}

/* ------------------------------------------------------------------------- *
 * Page mapping (global → PageDocument)
 * ------------------------------------------------------------------------- */

interface PageDraft {
  readonly title?: string
  readonly description?: string
  readonly metadataTitle?: string
  readonly blocks: ContentBlock[]
}

/** homepage → Accueil trame (ticket #23 order). */
async function mapHomepage(
  resolveLink: LinkResolver,
  doc: Config["globals"]["homepage"]
): Promise<PageDraft> {
  const blocks: ContentBlock[] = []
  const hero = await mapHero(resolveLink, doc.hero)
  if (hero) blocks.push(hero)

  const introParagraphs = richTextToParagraphs(doc.intro?.body)
  if (introParagraphs.length) {
    blocks.push({ kind: "intro", paragraphs: introParagraphs })
  }

  const servicesBandTitle = text(doc.servicesBand?.title)
  if (servicesBandTitle) {
    blocks.push({ kind: "domaines", title: servicesBandTitle })
  }

  // Code-owned approved facts — never CMS-editable (content model §3).
  blocks.push({ kind: "reperes", items: REPERES.map((fact) => ({ ...fact })) })

  const teaser = doc.referencesTeaser
  const statement = richTextToPlainText(teaser?.fallbackText)
  if (statement) {
    const teaserLink = await resolveLink(
      teaser?.linkLabel,
      teaser?.linkTarget ?? "realisations"
    )
    blocks.push({
      kind: "credentials",
      statement,
      body: text(teaser?.body),
      items: [],
      link: teaserLink ?? undefined,
    })
  }

  if (Array.isArray(doc.engagements) && doc.engagements.length > 0) {
    blocks.push({
      kind: "engagements",
      items: doc.engagements
        .map((item) => ({ title: text(item.title), body: text(item.body) }))
        .filter((item): item is { title: string; body: string | undefined } => Boolean(item.title)),
    })
  }

  const cta = await mapContactCta(resolveLink, doc.contactCta)
  if (cta) blocks.push(cta)

  return {
    title: text(doc.hero?.title),
    description: text(doc.seo?.description),
    blocks,
  }
}

/** entreprise → À propos trame (ticket #25: intro, chapters, contact CTA). */
async function mapEntreprise(
  resolveLink: LinkResolver,
  doc: Config["globals"]["entreprise"]
): Promise<PageDraft> {
  const blocks: ContentBlock[] = []
  const introParagraphs = richTextToParagraphs(doc.intro?.body)
  if (introParagraphs.length) {
    blocks.push({ kind: "intro", paragraphs: introParagraphs })
  }

  for (const chapter of doc.chapters ?? []) {
    const block = mapSections(chapter.title, chapter.items)
    if (block) blocks.push(block)
  }

  const cta = await mapContactCta(resolveLink, doc.contactCta)
  if (cta) blocks.push(cta)

  return { title: text(doc.hero?.title), description: text(doc.seo?.description), blocks }
}

/** metiers → domain index trame (intro + domain-list placement). */
function mapMetiers(doc: Config["globals"]["metiers"]): PageDraft {
  const blocks: ContentBlock[] = []
  const introParagraphs = richTextToParagraphs(doc.intro?.body)
  if (introParagraphs.length) {
    blocks.push({ kind: "intro", paragraphs: introParagraphs })
  }
  // Placement marker: the list itself is derived from the published domains.
  blocks.push({ kind: "domaines" })
  return { title: text(doc.title), description: text(doc.seo?.description), blocks }
}

/** realisations → credentials-led Réalisations trame (ticket #24 order). */
async function mapRealisations(
  resolveLink: LinkResolver,
  doc: Config["globals"]["realisations"]
): Promise<PageDraft> {
  const blocks: ContentBlock[] = []

  const hero = await mapHero(resolveLink, doc.hero)
  if (hero) blocks.push(hero)

  const introParagraphs = richTextToParagraphs(doc.intro?.body)
  if (introParagraphs.length) {
    const introLink = await resolveLink(
      doc.intro?.linkLabel,
      doc.intro?.linkTarget
    )
    blocks.push({
      kind: "intro",
      paragraphs: introParagraphs,
      link: introLink ?? undefined,
    })
  }

  const servicesBandTitle = text(doc.servicesBand?.title)
  if (servicesBandTitle) {
    blocks.push({ kind: "domaines", title: servicesBandTitle })
  }

  const references = doc.references
  const statement = richTextToPlainText(references?.fallbackText)
  if (statement) {
    const link = await resolveLink(
      references?.linkLabel,
      references?.linkTarget ?? "references-mailto"
    )
    const items = (references?.items ?? []).map((item) => ({
      label: text(item.label) ?? "",
      description: text(item.description),
    }))
    blocks.push({
      kind: "credentials",
      title: text(references?.title),
      statement,
      body: text(references?.body),
      items: items.filter((item) => item.label.length > 0),
      link: link ?? undefined,
    })
  }

  const documentation = mapSections(doc.documentation?.title, doc.documentation?.items)
  if (documentation) blocks.push(documentation)

  const method = mapSteps(doc.method?.title, doc.method?.items)
  if (method) blocks.push(method)

  const cta = await mapContactCta(resolveLink, doc.contactCta)
  if (cta) blocks.push(cta)

  return { title: text(doc.title), description: text(doc.seo?.description), blocks }
}

/** contact → email-first Contact trame (ticket #26: no form, no channels at P1). */
async function mapContact(
  doc: Config["globals"]["contact"]
): Promise<PageDraft> {
  const blocks: ContentBlock[] = []

  const introParagraphs = richTextToParagraphs(doc.intro?.body)
  if (introParagraphs.length) {
    blocks.push({ kind: "intro", paragraphs: introParagraphs })
  }

  // The email band carries no link field: the mailto and address are code-owned
  // and rendered by the component (lib/site/contact.ts, lib/site/company.ts).
  const ctaTitle = text(doc.contactCta?.title)
  if (ctaTitle) {
    blocks.push({
      kind: "contact-cta",
      title: ctaTitle,
      body: richTextToPlainText(doc.contactCta?.body) || undefined,
    })
  }

  const sections = mapSections(doc.sections?.title, doc.sections?.items)
  if (sections) blocks.push(sections)
  const steps = mapSteps(doc.steps?.title, doc.steps?.items)
  if (steps) blocks.push(steps)

  return { title: text(doc.title), description: text(doc.seo?.description), blocks }
}

/** carrieres → Carrières trame (hero + culture intro; jobs come from the collection). */
function mapCarrieres(doc: Config["globals"]["carrieres"]): PageDraft {
  const blocks: ContentBlock[] = []
  const headline = text(doc.hero?.title)
  if (headline) {
    blocks.push({
      kind: "hero",
      headline,
      tagline: text(doc.hero?.subtitle),
      links: [],
    })
  }
  const introParagraphs = richTextToParagraphs(doc.intro?.body)
  if (introParagraphs.length) {
    blocks.push({ kind: "intro", paragraphs: introParagraphs })
  }
  return {
    title: headline,
    description: text(doc.seo?.description),
    blocks,
  }
}

/** Map one already-fetched global document through the raw or legacy link resolver. */
async function mapPageGlobal(
  key: RubriqueKey,
  global: PageGlobal,
  doc: unknown,
  resolveLink: LinkResolver
): Promise<PageDocument | null> {
  if (!doc) return null

  let draft: PageDraft
  switch (global) {
    case "homepage":
      draft = await mapHomepage(resolveLink, doc as Config["globals"]["homepage"])
      break
    case "entreprise":
      draft = await mapEntreprise(
        resolveLink,
        doc as Config["globals"]["entreprise"]
      )
      break
    case "metiers":
      draft = mapMetiers(doc as Config["globals"]["metiers"])
      break
    case "realisations":
      draft = await mapRealisations(
        resolveLink,
        doc as Config["globals"]["realisations"]
      )
      break
    case "contact":
      draft = await mapContact(
        doc as Config["globals"]["contact"]
      )
      break
    case "carrieres":
      draft = mapCarrieres(doc as Config["globals"]["carrieres"])
      break
    default:
      return null
  }

  // A global that was never filled must not pretend to be a page: the route
  // then 404s instead of rendering an empty trame (#29's rule, kept by #30).
  if (!draft.title && draft.blocks.length === 0) return null

  // All six page globals share the SEO group shape; read the owner's metadata
  // title once here rather than in every mapper. The rubrique-page module uses
  // it as the title phrase when it carries text.
  const seoTitle = (doc as { seo?: { title?: unknown } }).seo?.title

  return {
    key,
    title: draft.title,
    description: draft.description,
    metadataTitle: text(seoTitle),
    blocks: draft.blocks,
  }
}

/** Fetch and map one global at the source's stored main row. */
async function getPageFromGlobal(
  payload: Payload,
  key: RubriqueKey,
  global: PageGlobal
): Promise<PageDocument | null> {
  // No `draft: true`: Payload's stored main row is the **Published revision**.
  // A newer draft version never replaces it, and a failed read is not caught
  // here — it stays an error so the page render answers 5xx instead of 404.
  const doc: unknown = await payload.findGlobal({
    slug: global,
    depth: 0,
    overrideAccess: true,
  })
  if (!doc) return null
  return mapPageGlobal(key, global, doc, legacyLinkResolver(payload))
}

/** Domains collection row → domain document (seam contract). */
async function mapDomain(
  resolveLink: LinkResolver,
  doc: Config["collections"]["domaines"]
): Promise<DomainDocument> {
  const blocks: ContentBlock[] = []

  const presentationParagraphs = richTextToParagraphs(doc.presentation?.body)
  if (presentationParagraphs.length) {
    blocks.push({
      kind: "presentation",
      title: text(doc.presentation?.title),
      paragraphs: presentationParagraphs,
    })
  }

  const prestations = (doc.prestations?.items ?? [])
    .map((item) => ({ label: text(item.label), description: text(item.description) }))
    .filter((item): item is { label: string; description: string | undefined } => Boolean(item.label))
    .map((item) => ({ label: item.label, description: item.description }))
  if (prestations.length) {
    blocks.push({
      kind: "prestations",
      title: text(doc.prestations?.title),
      items: prestations,
    })
  }

  const methods = (doc.methods?.items ?? [])
    .map((item) => ({ title: text(item.title), body: text(item.body) }))
    .filter((item): item is { title: string; body: string | undefined } => Boolean(item.title))
    .map((item) => ({ title: item.title, body: item.body }))
  if (methods.length) {
    blocks.push({ kind: "methods", title: text(doc.methods?.title), items: methods })
  }

  const contactCta = await mapContactCta(resolveLink, doc.contactCta)
  if (contactCta) blocks.push(contactCta)

  return {
    slug: String(doc.slug),
    title: doc.title,
    summary: text(doc.summary),
    description: text(doc.seo?.description),
    blocks,
  }
}

/* ------------------------------------------------------------------------- *
 * Publication state facts and the one decision
 * ------------------------------------------------------------------------- */

/**
 * Does the CMS hold a **Published revision** of the global behind a rubrique?
 *
 * No `draft: true`: Payload's stored main row is the Published revision. A
 * newer draft version never replaces it, and a failed read is not caught —
 * it propagates so the page render answers 5xx instead of a false 404.
 */
async function globalIsPublished(payload: Payload, global: PageGlobal): Promise<boolean> {
  const doc = await payload.findGlobal({
    slug: global,
    depth: 0,
    overrideAccess: true,
  })
  return (doc as { _status?: string } | null)?._status === "published"
}

/**
 * The Published-revision state fact for one rubrique. The legal utility pages
 * are code-owned: they have no CMS revision (the policy's utility rule knows
 * they need none). This function never decides public presence.
 */
async function rubriqueHasPublishedRevision(
  payload: Payload,
  key: RubriqueKey
): Promise<boolean> {
  if (LEGAL_PAGE_KEYS.includes(key)) return false
  const global = PAGE_GLOBALS[key]
  if (!global) return false
  return globalIsPublished(payload, global)
}

/**
 * The page document at the Published revision, or `null` when the source has
 * none (a P2/P3 key has no CMS global). Presence only: whether the document is
 * public is the Publication decision's answer, never this read's.
 */
async function readRubriquePage(
  payload: Payload,
  key: RubriqueKey
): Promise<PageDocument | null> {
  if (LEGAL_PAGE_KEYS.includes(key)) {
    // Code-owned prose and identity block (#28): the legal page registers its
    // route only, with no CMS document.
    return { key, blocks: [] }
  }
  const global = PAGE_GLOBALS[key]
  if (!global) return null
  return getPageFromGlobal(payload, key, global)
}

/**
 * The rubriques whose page document is being mapped in this async call chain.
 * `publishedLink` asks the decision for its target while a page is mapped; a
 * target whose own document is already being mapped (a self-link, or a cycle
 * between page globals) is known to exist, so the decision still applies the
 * policy and Published revision without re-entering the mapping forever.
 */
const mappingRubriques = new AsyncLocalStorage<ReadonlySet<RubriqueKey>>()

/**
 * The one Publication decision for a rubrique in CMS mode: read the state
 * facts (Published revision, page-document presence) and ask the pure module
 * with the fixed production policy. Read errors propagate.
 */
async function rubriqueDecisionOf(
  payload: Payload,
  key: RubriqueKey
): Promise<PublicationDecision> {
  const active = mappingRubriques.getStore()
  const documentBeingMapped = active?.has(key) === true
  const next = new Set(active)
  next.add(key)
  return mappingRubriques.run(next, async () => {
    const [hasPublishedRevision, page] = documentBeingMapped
      ? [await rubriqueHasPublishedRevision(payload, key), null]
      : await Promise.all([
          rubriqueHasPublishedRevision(payload, key),
          readRubriquePage(payload, key),
        ])
    return evaluatePublication({
      subject: rubriqueSubject(key),
      policy: PRODUCTION_RUBRIQUE_PUBLICATION_POLICY,
      state: {
        hasPublishedRevision,
        hasRequiredPageDocument: documentBeingMapped || page !== null,
      },
    })
  })
}

/* ------------------------------------------------------------------------- *
 * ContentSource implementation
 * ------------------------------------------------------------------------- */

/** Canonical offre d'emploi order: featured first, then newest posted. */
function compareJobRows(a: JobRow, b: JobRow): number {
  if (Boolean(a.featured) !== Boolean(b.featured)) return a.featured ? -1 : 1
  return (b.postedAt ?? "").localeCompare(a.postedAt ?? "")
}

/** Map one jobs collection row to its raw seam document (no facts). */
function toJobOpeningDocument(job: JobRow): JobOpening {
  return {
    slug: job.slug,
    title: job.title,
    contractType: job.contractType,
    location: job.location ?? "Rabat",
    department: text(job.department),
    experience: text(job.experienceLevel),
    summary: job.summary,
    postedAt: text(job.postedAt)?.slice(0, 10),
    closingAt: text(job.closingAt)?.slice(0, 10),
  }
}

/** Build the `ContentSource` implementation bound to one Payload instance. */
export function createCmsContentSource(payload: Payload): ContentSource {
  // Resolve the canonical origin once per provider: every media comparison uses
  // the same normalised value as SEO and Payload's `serverURL`.
  const serverUrl = readRuntimeConfig().serverUrl

  return {
    async readRubriqueSnapshots(
      key?: RubriqueKey
    ): Promise<readonly RubriqueSnapshot[]> {
      // The family is the code-owned registry. An unregistered key is not a
      // subject and never queries storage.
      const keys =
        key === undefined
          ? RUBRIQUE_REGISTRY.map((entry) => entry.key)
          : REGISTERED_RUBRIQUE_KEYS.has(key)
            ? [key]
            : []
      if (keys.length === 0) return []

      // One batch for the family: every CMS-backed page global is read once,
      // in parallel, from its stored main row (never `draft: true`). The legal
      // utilities and P2/P3 keys without a global are state facts with no query.
      const pageGlobals = keys.flatMap((candidate) => {
        if (LEGAL_PAGE_KEYS.includes(candidate)) return []
        const global = PAGE_GLOBALS[candidate]
        return global ? [{ key: candidate, global }] : []
      })
      const docsByKey = new Map<RubriqueKey, unknown>()
      await Promise.all(
        pageGlobals.map(async ({ key: candidate, global }) => {
          const doc: unknown = await payload.findGlobal({
            slug: global,
            depth: 0,
            overrideAccess: true,
          })
          docsByKey.set(candidate, doc ?? null)
        })
      )

      const snapshots: RubriqueSnapshot[] = []
      for (const candidate of keys) {
        if (LEGAL_PAGE_KEYS.includes(candidate)) {
          snapshots.push({
            key: candidate,
            hasPublishedRevision: false,
            document: { key: candidate, blocks: [] },
          })
          continue
        }
        const global = PAGE_GLOBALS[candidate]
        if (!global) {
          snapshots.push({
            key: candidate,
            hasPublishedRevision: false,
            document: null,
          })
          continue
        }
        const doc = docsByKey.get(candidate) ?? null
        snapshots.push({
          key: candidate,
          hasPublishedRevision:
            (doc as { _status?: string } | null)?._status === "published",
          document: doc
            ? await mapPageGlobal(candidate, global, doc, RAW_LINK_RESOLVER)
            : null,
        })
      }
      return snapshots
    },

    async readDomaineSnapshots(
      slug?: DomainSlug
    ): Promise<readonly DomaineSnapshot[]> {
      // Validate the enum slug against the code-owned registry BEFORE any
      // query: `slug` is a Postgres enum column and an unknown value would
      // throw `invalid input value for enum` instead of "unknown" (404).
      if (slug !== undefined && !DOMAIN_KEYS.some((domain) => domain.slug === slug)) {
        return []
      }

      // One collection read for the whole family (or one narrowed query for a
      // known slug); the stored main rows are the Published revisions.
      const result =
        slug === undefined
          ? await payload.find({
              collection: "domaines",
              depth: 0,
              limit: 0,
              pagination: false,
              overrideAccess: true,
            })
          : await payload.find({
              collection: "domaines",
              where: { slug: { equals: slug } },
              depth: 0,
              limit: 1,
              pagination: false,
              overrideAccess: true,
            })

      const docsBySlug = new Map<
        string,
        (typeof result.docs)[number] & { _status?: string }
      >()
      for (const doc of result.docs) {
        const docSlug = String(doc.slug)
        if (!docsBySlug.has(docSlug)) {
          docsBySlug.set(docSlug, doc as (typeof result.docs)[number] & { _status?: string })
        }
      }
      const slugs =
        slug === undefined ? DOMAIN_KEYS.map((entry) => entry.slug) : [slug]
      return Promise.all(
        slugs.map(async (candidate) => {
          const doc = docsBySlug.get(candidate)
          return {
            slug: candidate,
            hasPublishedRevision: doc?._status === "published",
            document: doc
              ? await mapDomain(
                  RAW_LINK_RESOLVER,
                  doc as Config["collections"]["domaines"]
                )
              : null,
          }
        })
      )
    },

    async readRealisationSnapshots(): Promise<RealisationFamilySnapshot> {
      // Documented staging stub: no CMS project read exists yet, so there is
      // no candidate and no published family member. The family fact is still
      // carried on every read.
      return { candidates: [], hasPublishedCaseStudy: false }
    },

    async readActualiteSnapshots(): Promise<readonly ActualiteSnapshot[]> {
      // Documented candidate-data stub: the CMS communiqué read does not exist
      // yet. The reader derives required content from the raw document; no
      // derived `hasRequiredContent` fact is ever returned here.
      return []
    },

    async readOffreEmploiSnapshots(
      slug?: string
    ): Promise<readonly OffreEmploiSnapshot[]> {
      // One collection read over stored main rows (never `draft: true`); no
      // opening/closing pre-filter. The Publication reader owns that decision.
      const result =
        slug === undefined
          ? await payload.find({
              collection: "jobs",
              depth: 0,
              limit: 0,
              pagination: false,
              overrideAccess: true,
            })
          : await payload.find({
              collection: "jobs",
              where: { slug: { equals: slug } },
              depth: 0,
              limit: 1,
              pagination: false,
              overrideAccess: true,
            })
      return [...result.docs]
        .sort(compareJobRows)
        .map((job) => {
          const document = toJobOpeningDocument(job)
          return {
            slug: job.slug,
            hasPublishedRevision: job._status === "published",
            document,
            openingStatus: job.openingStatus === "open" ? "open" : "closed",
            closingAt: document.closingAt,
          }
        })
    },

    async getPublishState(key: RubriqueKey): Promise<PublishState> {
      // A state fact (Published revision exists), never the verdict.
      return { published: await rubriqueHasPublishedRevision(payload, key) }
    },

    async getPage(key: RubriqueKey): Promise<PageDocument | null> {
      return readRubriquePage(payload, key)
    },

    async listPublishedDomains(): Promise<readonly DomainDocument[]> {
      // Candidate documents only: the Publication decision filters them
      // through the code-owned Domaine gate, the Published revision and the
      // required page document. This read never decides and never repeats a
      // gate reason.
      const result = await payload.find({
        collection: "domaines",
        depth: 0,
        limit: 0,
        pagination: false,
        sort: "createdAt",
        overrideAccess: true,
      })
      return Promise.all(
        result.docs.map((doc) =>
          mapDomain(legacyLinkResolver(payload), doc)
        )
      )
    },

    async getDomainPublishState(slug: string): Promise<PublishState> {
      // Validate the slug against the code-owned enum BEFORE querying: `slug`
      // is a Postgres enum column, and an unknown value would make the query
      // throw `invalid input value for enum` (500) instead of "unknown"
      // (404). Unknown and closed slugs must be indistinguishable.
      if (!DOMAIN_KEYS.some((domain) => domain.slug === slug)) {
        return { published: false }
      }
      // State fact only: the stored main row is the **Published revision**
      // when `_status` says so. No `draft: true` — a newer draft version never
      // replaces it — and a failed read propagates (no false not-public).
      const result = await payload.find({
        collection: "domaines",
        where: { slug: { equals: slug } },
        depth: 0,
        limit: 1,
        pagination: false,
        overrideAccess: true,
      })
      const doc = result.docs[0] as { _status?: string } | undefined
      return { published: doc?._status === "published" }
    },

    async getDomain(slug: string): Promise<DomainDocument | null> {
      // Validate the slug against the code-owned enum BEFORE querying: `slug` is
      // a Postgres enum column, and an unknown value would make the query throw
      // `invalid input value for enum` (500) instead of returning "unknown"
      // (404). Unknown and closed slugs must be indistinguishable.
      if (!DOMAIN_KEYS.some((domain) => domain.slug === slug)) return null
      // Document presence only (the source's stored main row, never the newest
      // draft version with `draft: true`). Whether it is public is the
      // Publication decision's answer, not this read's. A failed read
      // propagates.
      const result = await payload.find({
        collection: "domaines",
        where: { slug: { equals: slug } },
        depth: 0,
        limit: 1,
        pagination: false,
        overrideAccess: true,
      })
      const doc = result.docs[0]
      if (!doc) return null
      return mapDomain(legacyLinkResolver(payload), doc)
    },

    async listActualiteCandidates(): Promise<readonly ActualiteCandidate[]> {
      // Documented candidate-data stub: the CMS communiqué read does not exist
      // yet. This provider owns no gate and no reason text — the Actualités
      // family gate, Published revision and required-content policy live in
      // the pure Publication decision (closed at launch, content model §6).
      return []
    },

    async listJobOpeningCandidates(): Promise<readonly JobOpeningCandidate[]> {
      // Candidate records + state facts only: no `where _status = published`
      // pre-filter and no opening/closing test here. Reading without
      // `draft: true` returns the stored main rows (the Published revision);
      // `_status` tells whether that revision exists. The site listing
      // (`lib/site/careers.ts`) asks the one Publication decision.
      const result = await payload.find({
        collection: "jobs",
        depth: 0,
        limit: 0,
        pagination: false,
        overrideAccess: true,
      })
      const ordered = [...result.docs].sort(compareJobRows)
      return ordered.map((job) => ({
        ...toJobOpeningDocument(job),
        hasPublishedRevision: job._status === "published",
        openingStatus: job.openingStatus === "open" ? "open" : "closed",
      }))
    },

    async getCareersChannel(): Promise<CareersChannel> {
      // F-113 gate — code-owned deployment state, NEVER CMS-editable: opening
      // `recrutement@hay2010.ma` is a gated claim until the CNDP authorization
      // covers the mailbox (facts register §2.3/§3, forms doc §4.4/§4.9). At
      // launch the gate is closed: the page points at contact@ only and never
      // invites a CV. Opening it is a code change that carries the real
      // authorization number and date — not an admin action (#30/#34). The one
      // closed value lives in the conditioned-element module; this provider
      // imports it instead of writing a second copy.
      return CAREERS_CHANNEL_CLOSED
    },

    async getMedia(id: string): Promise<MediaRecord | null> {
      const numericId = Number(id)
      if (!Number.isInteger(numericId) || numericId <= 0) return null
      try {
        const media = await payload.findByID({
          collection: "media",
          id: numericId,
          depth: 0,
          overrideAccess: true,
        })
        return toMediaRecord(media, serverUrl)
      } catch {
        return null
      }
    },

    async getClientLogos(): Promise<readonly ClientLogo[]> {
      // Deliberate deviation from the spec's "cache/tag results" wording: this
      // read is intentionally NOT wrapped in `unstable_cache`. The Accueil must
      // show the Administrateur's next upload immediately (story 28), and
      // `revalidateTag(tag, "max")` is stale-while-revalidate — a cache here
      // would serve the previous set once after each write. We still invalidate
      // the `clientLogos` tag on every create/update/delete; the read stays
      // uncached against Postgres so the tag describes downstream caches only.
      // Active marks only, in the admin's drag-and-drop order. `_order` is
      // Payload's fractional index (`orderable: true`); `createdAt` is the
      // stable fallback for a record that predates ordering. `overrideAccess`
      // is safe because the provider applies the public filter itself.
      const result = await payload.find({
        collection: "client-logos",
        where: { isActive: { equals: true } },
        depth: 0,
        limit: 0,
        pagination: false,
        sort: ["_order", "createdAt"],
        overrideAccess: true,
      })
      return result.docs.flatMap((doc) => {
        // An upload always has a URL; a half-written record must never ship a
        // broken <img>. The local-disk fallback is normalised like any media.
        const logoUrl = normalizeMediaUrl(doc.url, serverUrl)
        const name = text(doc.name)
        if (!logoUrl || !name) return []
        return [{ id: String(doc.id), name, logoUrl }]
      })
    },

    async listCaseStudies(): Promise<readonly CaseStudyDocument[]> {
      // Prototype scope: the CMS read lands with the project import
      // (docs/analysis/portfolio-homepage-spec.md §8). Until then the live CMS
      // deployment keeps the approved fallback and the fiche family stays
      // closed; the fixture provider is the corpus under review.
      //
      // Candidate documents only — the Publication decision filters the public
      // set (lib/site/projects.ts). With no readable project, the candidate
      // list is empty: no fabricated read is added by #168.
      //
      // When that read lands (#156/#162): map `doc.projectStatus` through
      // `toCaseStudyStatus` (lib/payload/project-eligibility.ts) onto the
      // public `status` (`en-cours` → `ongoing`, `livre`/absent → `completed`)
      // and carry `doc.expectedCompletion` as-is; the selection helpers own
      // the completed/ongoing split.
      return []
    },

    async getCaseStudy(): Promise<CaseStudyDocument | null> {
      // Same staging decision as `listCaseStudies`: no CMS project is readable
      // until the import script and the media mapping ship.
      return null
    },

    async getCaseStudyPublishState(): Promise<PublishState> {
      // State fact, never a verdict. No CMS project read exists yet, so the
      // source holds no project Published revision to evaluate.
      return { published: false }
    },

    async hasPublishedCaseStudy(): Promise<boolean> {
      // The family fact of the first-Réalisation rule: with no readable CMS
      // project there is no published family member.
      return false
    },
  }
}

/**
 * Entry point called by `lib/content/index.ts` for `CONTENT_SOURCE=cms`.
 * The returned source is a process-wide singleton (Payload owns the pool).
 */
export async function getCmsContentSource(): Promise<ContentSource> {
  const payload = await getPayloadClient()
  cmsSource ??= createCmsContentSource(payload)
  return cmsSource
}

let cmsSource: ContentSource | null = null
