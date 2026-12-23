# Espace client: separate identity domain and read-only Odoo boundary

Status: accepted (2026-12-20); Odoo contract settled 2026-12-23. Records the accepted architectural decisions of [#179](https://github.com/mustaphaelou/hay2010website/issues/179) (ticket [#181](https://github.com/mustaphaelou/hay2010website/issues/181)) before any runtime code. On 2026-12-23 the owner directed the remaining Odoo tickets to proceed with the contract below as the settled baseline; this was not a separate grilling session and no real Odoo staging instance has been verified (see §Verification status). Works alongside [ADR-0010](0010-better-auth-staff-sign-in.md) without changing staff authentication, staff roles, `/admin`, public content, the [Publication decision](0008-one-publication-decision-owns-public-presence.md) or Phase 1 scope and gates.

## Context

The public website has no client sign-in and no client area. The only accounts today are staff accounts in Payload's `users` collection for the `/admin` back office ([ADR-0010](0010-better-auth-staff-sign-in.md)), and the Phase 1 scope excludes a client portal.

A contact at a HAY2010 client organisation has no single private place to follow requests, quotes or projects in progress or to retrieve documents HAY2010 has shared with their organisation. Today that requires asking HAY2010 staff directly.

Odoo is the intended system of record for client companies, dossiers and shared documents. Its instance and exact data contract were not ready when this decision was first recorded (deferred to [#180](https://github.com/mustaphaelou/hay2010website/issues/180)); the contract was settled on 2026-12-23 (see §Odoo contract). Building a generic "user dashboard" without a contract would either mix staff and client access, create a competing store for dossier data, or ship placeholder metrics with no trustworthy source.

## Decision

We introduce a private, French-first, read-only **Espace client** with a strict boundary between the client identity domain, staff authentication and Odoo-owned business data.

- **Domain vocabulary and staff-account boundary.** The domain terms **Espace client**, **Contact client**, **Organisation client**, **Dossier client** and **Document partagé** are defined in [GLOSSARY.md](../../GLOSSARY.md). Technically, Payload's `users` collection and `/admin` remain **staff-only** (Administrateur, developer, Contributeur). Client contacts never reside in `users`, never carry staff roles, and never authenticate a back-office request; staff accounts never authenticate an Espace client request.
- **Separate client identity domain (standalone Better Auth).** Client authentication uses a standalone `betterAuth()` instance wired through `payloadAdapter`, completely separate from the staff plugin and `/admin` session:
  - Dedicated `basePath`: `/api/client-auth`.
  - Distinct `cookiePrefix`: `hay2010-client`, keeping client and staff cookies in disjoint namespaces.
  - Five separate manual Payload collections: `client_organizations`, `client_users`, `client_sessions`, `client_accounts` and `client_verifications`, with explicit `relationTo: "client_users"` on every foreign-key relationship.
  - Manual collections are required because `@delmaredigital/payload-better-auth` `0.15.1`'s `createBetterAuthPlugin()` is single-instance per Payload instance (it checks `'betterAuth' in payload` and defines a non-writable, non-configurable `payload.betterAuth` property), and `better-auth` `1.7.31`'s `getAuthTables` retains `references.model: "user"` even when a custom `modelName` is configured.
  - Supported sign-in methods mirror staff sign-in: Google, LinkedIn and Facebook (each enabled only when its credential pair is configured) plus operator-issued e-mail/password. The last-used sign-in method cookie may be used on the client sign-in view for display only. Magic links, self-service password reset and invitation e-mails remain out of scope until a transactional mail adapter and its own privacy decisions exist.
- **Invite-only, relationship-bound access and security parity.**
  - No public sign-up (`disableSignUp: true`) and no implicit social sign-up (`disableImplicitSignUp: true`). Uninvited e-mail addresses are refused on every password and OAuth callback path.
  - Contact e-mails are normalized lowercase and unique. Each **Contact client** belongs to exactly one valid **Organisation client** in v1 (no orphan accounts and no organisation switcher). An **Organisation client** may have multiple Contacts client, each with their own sign-in and individual revocation.
  - Staff manage `client_organizations` and `client_users` in the existing Payload back office: the Administrateur (owner) and developer roles may manage access; the Contributeur role is denied. Access-granting fields (organisation, active flag, e-mail-verified flag and credentials) are protected from unauthorized roles. Credential issuance and reset use a developer-only, write-only virtual password field (and an operator command), mirroring staff auth without storing plaintext or exposing hashes. There is no client-side administration of colleagues in v1.
  - Security parity with [ADR-0010](0010-better-auth-staff-sign-in.md): absolute eight-hour sessions (`expiresIn: 28800`, `disableSessionRefresh: true`), `Secure`, `HttpOnly`, `SameSite=Lax` cookies, server-side revocation, and a five-attempt / ten-minute per-account password lockout with a staff unlock path. Volumetric rate limiting stays at Cloudflare/WAF rather than Better Auth's in-memory per-IP limiter.
  - Deactivating or deleting a **Contact client**, or changing its **Organisation client**, immediately revokes all its live client sessions.
- **Odoo as system of record and single read-only `ClientPortalSource` seam.**
  - The portal stores only identity, membership/invitation, credential and session records (who may sign in and which **Organisation client** they belong to).
  - Odoo is the system of record for client companies, **Dossier client** records (requests, quotes and projects) and **Document partagé** files. No duplicate client-company fields and no editable dossier or document copies are maintained in Payload.
  - All dossier and document reads pass through one read-only `ClientPortalSource` interface: list the authorised organisation's dossiers, get one dossier, list shared documents for one dossier, and open one shared document for download. There are no write methods in v1.
  - Every `ClientPortalSource` call receives the authorised organisation reference derived server-side from the active **Contact client** bound to the authenticated session — never from a URL or query parameter. Foreign, malformed or no-longer-shared dossier and document identifiers answer `404` without leaking existence.
  - Document downloads pass through an authenticated portal endpoint that re-checks organisation scope and sharing status and streams bytes (or resolves a very short-lived target server-side). Odoo URLs, credentials and unshared files never reach the browser, and download responses are non-cacheable.
  - The v1 is strictly read-only: no write actions, uploads, messaging, comments, notifications, quote acceptance, e-signature, invoicing or payments.
  - The Odoo data contract is **settled in §Odoo contract (2026-12-23)** and implemented by the read-only Odoo `ClientPortalSource` adapter ([#185](https://github.com/mustaphaelou/hay2010website/issues/185)) in `lib/client-portal/providers/odoo.ts`. The portal never writes to Odoo.
- **Runtime source selection and fail-closed default.**
  - One Runtime Config setting selects the `ClientPortalSource` implementation:
    - `disabled` (default): every Espace client route answers `404`, no client cookie is set, and no public navigation link is shown.
    - `fixture`: deterministic local development and test source only (covering populated, multi-organisation, empty, unshared-document, missing-document and upstream-error scenarios). Must be refused in production deployments.
    - `odoo`: the read-only Odoo 19+/20 JSON-2 adapter ([#185](https://github.com/mustaphaelou/hay2010website/issues/185)) when its complete validated connection (`ODOO_URL`, `ODOO_DATABASE`, `ODOO_API_KEY`) is configured; allowed in staging and production.
  - Unknown or partial configuration fails closed. An unreachable or failing upstream source returns a safe "temporarily unavailable" state — never falling back to fixture data or another organisation's data.
- **Private-by-default surface and UI direction.**
  - The Espace client lives in its own Next.js route group and layout under the public site (`/espace-client`, `/espace-client/dossiers/<id>`, `/espace-client/connexion`; exact slugs may be adjusted once during implementation if the vocabulary is preserved), separate from `/admin`.
  - Responses are dynamic, `no-store`, `noindex, nofollow`, excluded from the sitemap, never statically generated, with no analytics or third-party trackers, and keep the site's existing security headers and CSP.
  - The UI reuses the repository's existing Tailwind v4 and shadcn/ui setup (`base-maia`, Hugeicons) adapted to HAY2010 tokens, with no demo data, charts or metrics without a backing source.
- **Privacy and CNDP gates.**
  - No real client personal data may be collected — and production must not move off `disabled` — until the privacy policy, cookie table (listing the client session and last-used-method cookies), retention and access rules, and CNDP review are recorded and confirmed.
  - While the source is `disabled` or `fixture`, no real client data is collected.

## Odoo contract (settled 2026-12-23)

This is the settled read-only Odoo contract for [#185](https://github.com/mustaphaelou/hay2010website/issues/185). It is the baseline for the adapter and the Odoo-side module; it is not evidence that a real staging instance has been exercised (see §Verification status).

### Transport and runtime configuration

- **Odoo 19+/20 External JSON-2 API only.** `POST {ODOO_URL}/json/2/{model}/{method}` with `Authorization: bearer {ODOO_API_KEY}`, `X-Odoo-Database: {ODOO_DATABASE}`, `Content-Type: application/json; charset=utf-8` and `User-Agent: HAY2010-Website`. JSON-RPC `/jsonrpc` is deprecated and slated for removal, so it is not used.
- One HTTP call times out after ~10 s and is never retried. v1 performs one `search_read` per organisation and has **no pagination** (expected small corpus; add later if volumes grow). There is no application-level read rate limiting — Cloudflare/WAF remains the volumetric control for sign-in.
- **Runtime configuration**, validated and read only when `CLIENT_PORTAL_SOURCE=odoo`:
  - `ODOO_URL`: an `http(s)` base URL with no userinfo, query or fragment; an optional path is allowed and trailing slashes are stripped.
  - `ODOO_DATABASE`: a non-blank, header-safe value sent as `X-Odoo-Database`.
  - `ODOO_API_KEY`: a non-blank secret sent as the bearer key; never logged, serialised into errors or health output, or exposed to the browser.
  - All three are required together. Missing, invalid or unsafe values are recorded as portal-local `clientPortalIssues` and leave `clientPortal.enabled = false` (source stays `odoo`, connection `null`): the portal answers 404 and `getClientPortalSource()` throws `ClientPortalConfigurationError`, never falling back to `fixture`. Keeping this validation portal-local leaves the rest of Runtime Config valid, so the public site and its 404 document still render (a global `ok: false` would make every public page throw). An unknown `CLIENT_PORTAL_SOURCE` value, or `fixture` in production, still invalidates Runtime Config outright.
  - `odoo` is allowed in staging and production; `fixture` remains refused in production; `disabled` remains the default.
- Validation lives in `lib/runtime-config.ts` (`clientPortal.odoo`), source selection in `lib/client-portal/index.ts`, and the provider in `lib/client-portal/providers/odoo.ts`. The `ClientPortalSource` interface is unchanged.

### Odoo-side portal projection

A dedicated read-only Odoo module, installed on the Odoo side, exposes two models:

- **`hay2010.dossier`** — `id` (int), `organisation_ref` (Char = `ClientOrganizations.externalRef`), `kind` (Selection `request|quote|project`), `reference`, `title`, `status_code`, `status_label` (French display label supplied by Odoo), `summary`, `details` (JSON list of `{label, value}` strings) and the standard `write_date` (UTC datetime).
  - List query: `search_read` with domain `[["organisation_ref", "=", orgRef]]` and `order: "write_date desc, id desc"`.
  - Detail adds `["id", "=", dossierId]` to the domain. The adapter also sorts by `updatedAt` descending.
- **`hay2010.document`** — `id`, `dossier_id` (many2one `hay2010.dossier`), `shared` (Boolean), `revoked_at` (Datetime/null), `filename`, `media_type`, `size_bytes`, `shared_at` (UTC datetime) and `attachment_id` (many2one `ir.attachment`).
  - A **Document partagé** is visible iff the dossier belongs to the authorised organisation **and** `shared = true` **and** `revoked_at` is false/null.
  - Unshared/revoked document metadata, the attachment id and any Odoo URL never reach the browser.
- **Download** — re-check dossier ownership (org + id) and the shared document (id + dossier_id + shared/revoked), then `POST /json/2/ir.attachment/read` with `{ ids: [attachmentId], fields: ["datas"] }`, base64-decode `datas`, verify the decoded byte length equals `size_bytes`, and stream the bytes via a `ReadableStream`.
  - **Identifiers** — Odoo IDs are positive integers. The adapter receives strings and rejects non-digit identifiers before any RPC (`null` → 404). After every dossier lookup it also checks the returned row's `id` exactly against the requested numeric ID (and re-checks the organisation): a missing or well-formed mismatched ID is not found (`null` → 404); a malformed returned ID/payload throws `ClientPortalUnavailableError`.
- **Timestamps** — Odoo naive UTC (`YYYY-MM-DD HH:MM:SS`) is converted to ISO-8601 `Z` (for example `2026-12-18 14:30:00` → `2026-12-18T14:30:00.000Z`).
- **Mapping** — `status_code`/`status_label` become the opaque `DossierStatus {code,label}`; `details` pass through as label/value strings; `kind` must be one of the three values. A malformed row fails closed instead of rendering.

### Service account and network

- A dedicated read-only Odoo bot user/API key with ACL **read** on `hay2010.dossier`, `hay2010.document` and `ir.attachment`; no write ACLs. The adapter only calls `search_read` (dossiers/documents) and `read` (`ir.attachment.datas`); no write method exists.
- The network path is server-side only: private network/VPN allowlist or HTTPS. Odoo URLs, credentials and the database name never reach the browser or logs.

### Failure semantics

- Missing, unshared, revoked, foreign or malformed dossier/document identifiers → `null` (HTTP 404), without leaking existence.
- Any upstream failure (non-2xx, network, timeout), malformed payload or `size_bytes` mismatch → `ClientPortalUnavailableError` with a static safe message (HTTP 503). Never fallback to fixture data or another organisation's data.

### Verification status (2026-12-23)

- **Verified here:** the shared `ClientPortalSource` contract suite runs against the Odoo provider over a loopback JSON-2 fake (`scripts/odoo-test-server.mjs`, seeded with Org A/B/empty/unavailable, all three kinds, shared/unshared/revoked documents, foreign/malformed identifiers and upstream failure); regression tests use the fake's misreported-ID hook to prove detail, document-list and download re-authorisation rejects a returned dossier ID that differs from the requested one, and malformed returned IDs fail closed as unavailable. The production-build HTTP suite runs with `CLIENT_PORTAL_SOURCE=odoo` (list/detail/download, scoping, 404/503, no Odoo URL/API key/database leak, no fixture fallback) and a boot with a missing `ODOO_API_KEY` proves 404/no cookie/no public link.
- **Outstanding — real Odoo staging verification has not been executed** (no Odoo instance or bot credentials are available in this environment). Before production enablement ([#186](https://github.com/mustaphaelou/hay2010website/issues/186)), record dated evidence that:
  - [ ] the read-only Odoo module is installed and the bot user has read ACL on the three models only (a write attempt is denied);
  - [ ] the staging `ODOO_URL`, `ODOO_DATABASE` and `ODOO_API_KEY` are set and the URL is reachable server-side only (private network/VPN allowlist or HTTPS);
  - [ ] an invited staging contact sees its organisation's dossiers in `updatedAt` order across all three kinds, with only shared and non-revoked documents;
  - [ ] downloads return the exact bytes (including the size check and the 10 s timeout/no-retry behaviour), foreign/malformed identifiers answer 404 and an upstream failure answers 503;
  - [ ] captured responses/logs contain no Odoo URL, API key, database name, attachment id or unshared file, and no real client data is committed to the repository.

## Considered options

- **Odoo JSON-RPC (`/jsonrpc`) or XML-RPC** — rejected: JSON-RPC is deprecated in Odoo 19 and slated for removal; the External JSON-2 API is the confirmed read-only transport.
- **Reusing staff auth (`users` / `/admin` Better Auth plugin)** — rejected: mixes staff and client identity domains, risks cross-surface session confusion, and collides with `@delmaredigital/payload-better-auth`'s single-instance plugin attachment and `better-auth`'s hardcoded `references.model: "user"` table references.
- **Public self-registration (or implicit social sign-up)** — rejected: Espace client access is relationship-bound to a verified **Organisation client**; open registration would admit uninvited or orphan accounts and widen privacy and abuse exposure without a transactional mail adapter.
- **An interim Payload dossier and document store** — rejected: creates a second competing source of truth while Odoo is the system of record, introduces sync drift and expands personal-data storage scope unnecessarily.
- **Generic dashboard metrics with no source** — rejected: rendering KPIs, charts or copied template figures without a verified Odoo source misleads clients and conflicts with the repository's evidence-backed content discipline.
- **Standalone Better Auth instance with manual `client_*` collections and a read-only `ClientPortalSource` seam** — accepted.

## Consequences

- This ticket ([#181](https://github.com/mustaphaelou/hay2010website/issues/181)) records the decision and vocabulary only: no runtime code, schema, dependency or migration changes land here.
- Follow-up work stays cleanly bounded: the Odoo data contract is recorded above (settled 2026-12-23); [#182](https://github.com/mustaphaelou/hay2010website/issues/182)–[#184](https://github.com/mustaphaelou/hay2010website/issues/184) build sign-in, shell, dossier views and shared-document downloads against `fixture`; [#185](https://github.com/mustaphaelou/hay2010website/issues/185) implements the read-only Odoo `ClientPortalSource` adapter; [#186](https://github.com/mustaphaelou/hay2010website/issues/186) completes privacy/CNDP docs and production enablement. Real Odoo staging verification remains outstanding (§Verification status).
- Maintaining manual `client_*` collections means every future `better-auth` dependency bump must be reviewed against both the staff generated collections ([ADR-0010](0010-better-auth-staff-sign-in.md)) and the manual client collection schema.
- Existing staff authentication (`users`, `/admin`), public content, publication decisions ([ADR-0008](0008-one-publication-decision-owns-public-presence.md)) and Phase 1 scope and gates remain unchanged.
- Privacy policy, cookie table, runbook and handover updates ship before production enablement ([#186](https://github.com/mustaphaelou/hay2010website/issues/186)).
