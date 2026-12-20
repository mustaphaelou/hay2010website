# Espace client: separate identity domain and read-only Odoo boundary

Status: accepted (2026-12-20). Records the accepted architectural decisions of [#179](https://github.com/mustaphaelou/hay2010website/issues/179) (ticket [#181](https://github.com/mustaphaelou/hay2010website/issues/181)) before any runtime code. The Odoo data contract itself is explicitly deferred to [#180](https://github.com/mustaphaelou/hay2010website/issues/180) and the `ClientPortalSource` seam. Works alongside [ADR-0010](0010-better-auth-staff-sign-in.md) without changing staff authentication, staff roles, `/admin`, public content, the [Publication decision](0008-one-publication-decision-owns-public-presence.md) or Phase 1 scope and gates.

## Context

The public website has no client sign-in and no client area. The only accounts today are staff accounts in Payload's `users` collection for the `/admin` back office ([ADR-0010](0010-better-auth-staff-sign-in.md)), and the Phase 1 scope excludes a client portal.

A contact at a HAY2010 client organisation has no single private place to follow requests, quotes or projects in progress or to retrieve documents HAY2010 has shared with their organisation. Today that requires asking HAY2010 staff directly.

Odoo is the intended system of record for client companies, dossiers and shared documents, but the Odoo instance and its exact data contract are not ready yet (deferred to [#180](https://github.com/mustaphaelou/hay2010website/issues/180)). Building a generic "user dashboard" before that contract exists would either mix staff and client access, create a competing store for dossier data, or ship placeholder metrics with no trustworthy source.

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
  - The Odoo data contract is **deferred to [#180](https://github.com/mustaphaelou/hay2010website/issues/180)**: Odoo version and edition, API protocol, models and identifiers, the exact meaning of "shared with the client", status vocabularies, file download mechanics, pagination and rate limits, the read-only service account and the network path must be confirmed before implementing the Odoo adapter ([#185](https://github.com/mustaphaelou/hay2010website/issues/185)).
- **Runtime source selection and fail-closed default.**
  - One Runtime Config setting selects the `ClientPortalSource` implementation:
    - `disabled` (default): every Espace client route answers `404`, no client cookie is set, and no public navigation link is shown.
    - `fixture`: deterministic local development and test source only (covering populated, multi-organisation, empty, unshared-document, missing-document and upstream-error scenarios). Must be refused in production deployments.
    - `odoo`: reserved until [#180](https://github.com/mustaphaelou/hay2010website/issues/180) is confirmed and the adapter ([#185](https://github.com/mustaphaelou/hay2010website/issues/185)) lands; requires its complete connection configuration.
  - Unknown or partial configuration fails closed. An unreachable or failing upstream source returns a safe "temporarily unavailable" state — never falling back to fixture data or another organisation's data.
- **Private-by-default surface and UI direction.**
  - The Espace client lives in its own Next.js route group and layout under the public site (`/espace-client`, `/espace-client/dossiers/<id>`, `/espace-client/connexion`; exact slugs may be adjusted once during implementation if the vocabulary is preserved), separate from `/admin`.
  - Responses are dynamic, `no-store`, `noindex, nofollow`, excluded from the sitemap, never statically generated, with no analytics or third-party trackers, and keep the site's existing security headers and CSP.
  - The UI reuses the repository's existing Tailwind v4 and shadcn/ui setup (`base-maia`, Hugeicons) adapted to HAY2010 tokens, with no demo data, charts or metrics without a backing source.
- **Privacy and CNDP gates.**
  - No real client personal data may be collected — and production must not move off `disabled` — until the privacy policy, cookie table (listing the client session and last-used-method cookies), retention and access rules, and CNDP review are recorded and confirmed.
  - While the source is `disabled` or `fixture`, no real client data is collected.

## Considered options

- **Reusing staff auth (`users` / `/admin` Better Auth plugin)** — rejected: mixes staff and client identity domains, risks cross-surface session confusion, and collides with `@delmaredigital/payload-better-auth`'s single-instance plugin attachment and `better-auth`'s hardcoded `references.model: "user"` table references.
- **Public self-registration (or implicit social sign-up)** — rejected: Espace client access is relationship-bound to a verified **Organisation client**; open registration would admit uninvited or orphan accounts and widen privacy and abuse exposure without a transactional mail adapter.
- **An interim Payload dossier and document store** — rejected: creates a second competing source of truth while Odoo is the system of record, introduces sync drift and expands personal-data storage scope unnecessarily.
- **Generic dashboard metrics with no source** — rejected: rendering KPIs, charts or copied template figures without a verified Odoo source misleads clients and conflicts with the repository's evidence-backed content discipline.
- **Standalone Better Auth instance with manual `client_*` collections and a read-only `ClientPortalSource` seam** — accepted.

## Consequences

- This ticket ([#181](https://github.com/mustaphaelou/hay2010website/issues/181)) records the decision and vocabulary only: no runtime code, schema, dependency or migration changes land here.
- Follow-up work stays cleanly bounded: [#180](https://github.com/mustaphaelou/hay2010website/issues/180) confirms the Odoo data contract; [#182](https://github.com/mustaphaelou/hay2010website/issues/182)–[#184](https://github.com/mustaphaelou/hay2010website/issues/184) build sign-in, shell, dossier views and shared-document downloads against `fixture`; [#185](https://github.com/mustaphaelou/hay2010website/issues/185) implements the Odoo `ClientPortalSource` adapter; [#186](https://github.com/mustaphaelou/hay2010website/issues/186) completes privacy/CNDP docs and production enablement.
- Maintaining manual `client_*` collections means every future `better-auth` dependency bump must be reviewed against both the staff generated collections ([ADR-0010](0010-better-auth-staff-sign-in.md)) and the manual client collection schema.
- Existing staff authentication (`users`, `/admin`), public content, publication decisions ([ADR-0008](0008-one-publication-decision-owns-public-presence.md)) and Phase 1 scope and gates remain unchanged.
- Privacy policy, cookie table, runbook and handover updates ship before production enablement ([#186](https://github.com/mustaphaelou/hay2010website/issues/186)).
