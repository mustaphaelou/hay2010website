# HAY2010 — Contact, Devis and Carrières forms

> **Read this first if** you are changing the Contact form, its spam defence or the Carrières route — §3, §7 and §8.
> **Sections:** Sources of authority · 1 Decision · 2 Scope and phases · 3 Contact & Devis form
> · 4 Phase 2 — optional technical attachments · 5 Carrières — email-only
> · 6 Back-office activation (Éléments conditionnés) · 7 Backend and infrastructure
> · 8 Privacy, CNDP and retention · 9 Phase 3 — Odoo study · 10 Acceptance and verification
> · 11 Handoffs and open items · 12 Sources · 13 Change log

**Status:** re-baselined 2026-11-28 — ticket [#52](https://github.com/mustaphaelou/hay2010website/issues/52). This replaces the six-field, text-only form and the **developer-owned flag** activation model of the [#12](https://github.com/mustaphaelou/hay2010website/issues/12) decision wherever they conflict with the Référentiel éditorial; the sound legal, anti-abuse, accessibility and zero-storage detail of #12 is retained.
**Authority:** the [Référentiel éditorial](../spec/referentiel-editorial.md) (§4 Pages utilitaires, §5 six Domaines d'activité, §7.7 contact, §10 Phase 1/2/3) fixes the intake contract and the phase map; [ADR-0002](../adr/0002-referentiel-editorial-and-admin-evidence-governance.md) ratifies that evidence governance belongs to the **Administrateur** in the back-office, not to code flags or a developer release; the [Registre des faits](../company/facts-register.md) remains the sole authority for what may be published. Every term below follows the [root domain glossary](../../GLOSSARY.md).
**Scope:** the **Contact** Rubrique (`/contact`) and the **Carrières** Page utilitaire (`/carrieres`), the SMTP relay behind them and their CNDP-facing behaviour. Canonical slugs and the Rubrique inventory belong to [information architecture](../content/information-architecture.md); back-office record definitions belong to the [content model](../content/content-model.md); the filing plan belongs to [CNDP filings and launch compliance](../legal/cndp-filings-launch-compliance.md).
**Owner:** the **Administrateur** enters and verifies the CNDP receipt data in the back-office company global and activates the surfaces; the developer supplies the UI, the schema guardrails and the relay. No publication decision in this document requires a code change or a deployment.
**Not legal advice.** The notices, retention periods and CNDP scope come from the legal decision [#10](https://github.com/mustaphaelou/hay2010website/issues/10) and its research note; counsel review before public launch remains a gate.

> **One-line rule:** the Contact & Devis form collects the expanded intake and is activated by the **Administrateur** from a verified **F-211 Preuve documentaire** in the back-office, never by a deploy — until then `/contact` is the email-only route with its short notice; **Phase 2** may add stateless, capped technical attachments; **Carrières stays email-only** behind **F-113**; the **Odoo** connection is a **Phase 3** study only.

---

## Sources of authority

- The **[Référentiel éditorial](../spec/referentiel-editorial.md)** fixes the expanded Contact & Devis intake (§7.7), the six canonical **Domaines d'activité** (§5), Carrières as a footer-only **Page utilitaire** (§4) and the **Phase 1 / Phase 2 / Phase 3** roadmap (§10).
- **[ADR-0002](../adr/0002-referentiel-editorial-and-admin-evidence-governance.md)** is the decision that moves evidence governance from developer-owned code flags to **Administrateur**-owned, schema-enforced back-office workflows. It supersedes [ADR-0001](../adr/0001-cahier-des-charges-governs-structure.md), retained as history.
- The **[Registre des faits](../company/facts-register.md)** is the sole authority on what may be claimed: no CNDP receipt is published until the CNDP issues it, and no number is invented, copied or shown as a placeholder.
- The **[root domain glossary](../../GLOSSARY.md)** fixes the ubiquitous language: Référentiel éditorial, Administrateur, Preuve documentaire, Élément conditionné, Domaine d'activité, Page utilitaire, Phase 1/2/3.
- The **[legal decision](../legal/analytics-consent-legal-pages.md)** (§4.5) owns the notice wording and the retention numbers; the **[filing plan](../legal/cndp-filings-launch-compliance.md)** owns the F-211 / F-113 / F-118 / F-214 dossiers.

---

## 1. Decision

| Item | Decision |
|---|---|
| **Forms at launch** | The form UI and backend ship with the page build, but **whether the form renders is a back-office data state read at request time**. Default is email-only. The **Administrateur** activates it by recording a verified **F-211** receipt in the back-office company global — no developer deploy, no code flag to flip. |
| **Email-only fallback** | Before activation, `/contact` shows `contact@hay2010.ma`, the verified address and the **short data-protection notice** with the real F-211 receipt/date. No disabled fields, no "formulaire bientôt disponible" placeholder. Public contact collection itself waits for the F-211 receipt (law 09-08 art. 19): with no receipt at all, no number is published and collection has not started. |
| **Contact & Devis fields** | Full name, organization, function/role, e-mail, phone, subject, **Domaine d'activité** (six canonical values + one neutral escape), project location, need description, required data-protection consent. Subject and Domaine d'activité are server allowlists; no budget, deadline, VAT/ICE, sensitive data or newsletter opt-in. |
| **Phase 2 attachments** | Optional technical documents (cahier des charges, plans, technical specifications) through a **stateless, size- and MIME-restricted SMTP relay**: ≈5 MB aggregate cap, PDF/DOCX/PNG/JPEG allowlist validated by extension **and** magic bytes, **zero** database, Payload collection or object-storage persistence. Enabled by the Administrateur in the back-office, again without a deploy. |
| **Carrières** | **Email-only Page utilitaire.** No web application form, no CV upload. `recrutement@hay2010.ma` is published and CVs are invited only after the **Administrateur** records a verified **F-113** authorization; before that the page uses `contact@` for questions and does not invite CVs. |
| **Phase 3 Odoo study** | A **study-only** item on the Phase 3 roadmap: assess whether form submissions could feed Odoo for commercial tracking. Explicitly **out of scope for Phase 1 and Phase 2**; no integration, no build, no flag, no new processor authorised by this document. |
| **Backend** | Next.js 16 Server Action + Nodemailer over the existing Moroccan SMTP host. No Formspree, Resend, Postmark, Cloudflare Worker, Payload form builder, CRM or ATS. |
| **Spam / abuse** | Turnstile (managed, server-side siteverify) + honeypot + time trap + application rate limit + one Cloudflare WAF rate-limit rule. The email fallback keeps a blocked human untrapped. |
| **Auto-reply / CRM** | None. On-screen confirmation; the mailbox is the system of record; no Slack/Teams webhook, SMS, ticketing tool or spreadsheet integration. |
| **Submission storage** | **None.** No Payload collection, Postgres table, R2 object, file on disk or analytics event — including for Phase 2 attachments, which are relayed in memory only. Logs carry no name, e-mail, phone, message, file name or file content. |
| **Routing** | Contact & Devis → `contact@hay2010.ma`; rights → `donnees@hay2010.ma`; careers → `recrutement@hay2010.ma` only after F-113. Notifications are sent from `no-reply@hay2010.ma` (service mailbox, never a public contact). |
| **Consent** | One required, unticked checkbox with the [#10](https://github.com/mustaphaelou/hay2010website/issues/10) §4.5 notice and the back-office F-211 receipt. A separate, optional 12-month CVthèque line exists only in the careers e-mail template, never as a condition of applying. |
| **CNDP** | Forms and the email route are gated on **F-211**; Phase 2 attachments stay inside that same processing and require the notice/annex to be updated before activation; careers CVs are gated on **F-113**. **F-214 is not a form dependency** while Turnstile sets no cookie and pre-clearance stays off. **F-118** covers Cloudflare and any non-Moroccan host. |
| **Retention** | Contact 12 months after the last exchange (contract + accounting period if a contract follows); careers 6 months after the decision; CVthèque 12 months only with separate consent; server logs 6 months. Phase 2 attachment bytes are not retained beyond the notification e-mail in the mailbox. |
| **Accessibility** | WCAG 2.2 AA target; error summary, focus management, no time limit, French messages, persistent e-mail fallback when JavaScript or Turnstile fails. |

---

## 2. Scope and phases

### 2.1 In scope

- `/contact`: email-only fallback and activated Contact & Devis form, fields, validation, notice, notification e-mail, states, anti-abuse, accessibility.
- Phase 2 optional technical attachments and their stateless SMTP relay constraints and CNDP notice update.
- `/carrieres`: openings, spontaneous applications, F-113-gated e-mail route, mailto template, CV-by-e-mail handling and retention.
- The back-office data model that lets the **Administrateur** activate the surfaces without a deploy.
- The zero-storage backend, failure handling and verification gate.

### 2.2 Out of scope

- A web application form or CV upload (the Phase 3 study in §9 is study-only; neither is built here).
- Building an Odoo integration or adding Odoo as a processor (§9 is a study only).
- A CRM, ATS, applicant database, `submissions` collection, spreadsheet or ticketing tool.
- Job detail pages and `JobPosting` structured data; the listing page is the only careers page.
- Rewriting the privacy policy or legal page prose ([#10](https://github.com/mustaphaelou/hay2010website/issues/10) owns it; this spec consumes the notices) or filing with the CNDP ([#14](https://github.com/mustaphaelou/hay2010website/issues/14) owns the filings).
- Runtime code, schemas, routes, environment files or fixtures: this pass changes documentation only. The shipping Phase 1 application is untouched.

### 2.3 Phase map

| Phase | Back-office condition (Administrateur) | `/contact` | `/carrieres` | Deployment |
|---|---|---|---|---|
| **Phase 1 — before F-211** | No verified receipt recorded | Verified address and `contact@`; no collection and no form until the declaration exists; no placeholder | Culture copy and openings; `contact@` for questions; **no CV invitation** | Page build only |
| **Phase 1 — email-only fallback** | Verified F-211 receipt recorded, short notice active, form readiness checklist incomplete | Email card with the **short notice** showing the real receipt/date and the privacy link; form absent | Unchanged | No deploy to change state |
| **Phase 1 — form active** | Verified F-211 receipt + readiness checks complete in the back-office | Contact & Devis form, full notice, consent, visible e-mail alternative | Unchanged | No deploy to change state |
| **Phase 2** | Administrateur enables optional attachments in the back-office; notice/annex updated | Same form with optional technical attachment control | Unchanged | No deploy to change state |
| **Phase 3** | Study only | Unchanged | Unchanged | Four guided Actualités formats; Odoo study recorded, nothing integrated |

The contact form and the careers e-mail route are **independent**: the form may be inactive while careers applications are open, and vice versa. Each is gated by its own **Élément conditionné** and **Preuve documentaire** in the back-office.

---

## 3. Contact & Devis form

### 3.1 Placement and page states

`/contact` is the **Contact** Rubrique. Its blocks are: hero label/title/subtitle; intro; **form block when active, otherwise the email card in the same position**; address and access block (no phone and no map while those remain Éléments conditionnés in the Registre des faits); privacy link; the brochure link in Phase 2 when the Administrateur has uploaded it.

| State | What renders |
|---|---|
| Form inactive (`FORMS_ENABLED=false` or the back-office F-211 state not verified) | No `<form>`, no disabled fields, no "coming soon". Email card: `contact@hay2010.ma`, verified address, a line that the team replies by e-mail, and the **short data-protection notice with the real F-211 receipt** (§3.12). |
| Form active | The form, full notice, consent checkbox and submit button, plus a visible « Vous préférez écrire directement ? contact@hay2010.ma » alternative. |
| Turnstile script blocked or failed | Fields render; submit is disabled with a visible explanation and the e-mail fallback. The form never fails silently. |
| JavaScript disabled | The e-mail fallback is visible; no-JS users are routed to e-mail. |
| Rate limited | The form remains; a `429`-style message with a retry delay and the e-mail fallback. |
| Success | The form is replaced by a success panel with a reference; no redirect. |

`FORMS_ENABLED` remains a **hard operational kill switch** for incidents only (staging and emergency), not the publication gate. Routine activation is the back-office F-211 state; an emergency kill switch does not require a developer to make a publication decision.

### 3.2 Intake fields

| Field | Label (FR) | Type | Required | Constraints | Autocomplete | Notes |
|---|---|---|---|---|---|---|
| `nom` | Nom et prénom | text | Yes | 2–80 characters after trim; no CR/LF | `name` | Full name, single line. |
| `societe` | Société / organisation | text | No | 2–120 characters; no CR/LF | `organization` | B2B routing context. |
| `fonction` | Fonction / rôle | text | No | 2–120 characters; no CR/LF | `organization-title` | Asked to route the request; never a condition to submit. |
| `email` | E-mail | email | Yes | 5–254 characters; valid address; no CR/LF; lower-cased for comparison | `email` | The reply channel. |
| `telephone` | Téléphone | tel | No | 6–25 characters; digits, spaces, `+`, `(`, `)`, `.`, `-`; `+212` accepted | `tel` | Never required; no SMS. |
| `objet` | Objet | select | Yes | One allowlisted request type (§3.3) | — | Server re-validates the allowlist. |
| `domaine` | Domaine d'activité | select | Yes | One of the six canonical **Domaines d'activité** or the neutral escape (§3.3) | — | Uses the Référentiel labels; server re-validates. |
| `lieu` | Lieu du projet | text | When `objet=devis`; otherwise optional | 2–120 characters; no CR/LF | `address-level2` | City or region; « à préciser » accepted. |
| `message` | Description du besoin | textarea | Yes | 20–4 000 characters; line breaks preserved; other control characters stripped | — | Plain text, no HTML. |
| `consent` | Consentement | checkbox | Yes | Exactly `true`; unticked by default | — | Notice linked with `aria-describedby`. |
| `site_web` | — | text (honeypot) | Must be empty | Off-screen, `aria-hidden="true"`, `tabindex="-1"`, `autocomplete="off"` | — | Filled bots are dropped silently. |
| `formStartedAt` | — | hidden | Yes | ISO timestamp, 2 s–2 h old | — | Heuristic only; forgeable. |
| `submissionId` | — | hidden | Yes | UUID v4 per render | — | Idempotency key. |
| `cf-turnstile-response` | — | hidden (widget) | Yes when Turnstile is live | ≤ 2 048 characters; single use; ≤ 300 s old | — | Injected by the widget. |

The **subject** and **Domaine d'activité** are routing aids, not new content types: a Domaine d'activité is never a Rubrique or a navigation entry, and a Prestation (for example a poste de transformation or CFO/CFA) is described inside its Domaine, not offered as a subject value.

### 3.3 Allowlists

**Objet** (request type):

| Value | Label |
|---|---|
| `devis` | Demande de devis |
| `information` | Demande d'information |
| `references` | Références & partenaires |
| `autre` | Autre demande |

**Domaine d'activité** — the six canonical values fixed by the Référentiel éditorial (§5), with one neutral escape that is explicitly **not** a seventh domain:

| Value | Label |
|---|---|
| `electricite-reseaux` | Électricité & réseaux |
| `eclairage` | Éclairage |
| `energies-renouvelables` | Énergies renouvelables |
| `fourniture-integration-solutions-techniques` | Fourniture & intégration de solutions techniques |
| `froid-climatisation` | Froid & climatisation |
| `maintenance-renovation` | Maintenance & rénovation |
| `autre` | Autre / pas encore déterminé (neutral escape, not a Domaine d'activité) |

No « Candidature » value: careers applications stay on their own Page utilitaire. Unknown values fail validation server-side. Deliberately absent: budget, deadline, address beyond the project location, company size, VAT/ICE, sensitive data, newsletter opt-in and, in Phase 1, file attachments.

### 3.4 Validation and normalisation

A single Zod schema is shared between the client hint and the Server Action. **The server is the authority**; client validation only improves the experience.

- Trim every string; collapse repeated spaces in single-line fields; preserve newlines in `message`.
- Reject NUL and control characters other than `\n` and `\t`; reject CR/LF in every single-line field (header-injection defence).
- Apply maximum lengths **before** composing the e-mail; reject oversized bodies with a generic error.
- Normalise `email` for comparison (lower-case domain; compare case-insensitively) and store the trimmed value as entered. No MX lookup and no disposable-domain check (latency, false negatives, privacy).
- Accept `telephone` as entered after trim; do not force E.164 and do not reject a valid Moroccan number for its spacing.
- `objet` and `domaine` must match their allowlists exactly; `lieu` is required when `objet=devis`.
- `consent` must be `true` after parsing and is re-checked server-side even if the button was disabled.
- `submissionId` must be a UUID; reuse returns the previous success state without a second send.
- `site_web` must be empty; a filled honeypot returns generic success **without sending**.
- `formStartedAt` outside 2 s–2 h returns the generic « vérification impossible » state with the e-mail fallback.
- Reject a present `Content-Length` above 32 KB before parsing (Phase 2 attachment submissions use the separate, bounded relay path in §4).

French, non-judgmental messages:

| Condition | Message |
|---|---|
| `nom` | « Indiquez votre nom (2 caractères minimum). » |
| `email` | « Indiquez une adresse e-mail valide. » |
| `objet` / `domaine` | « Choisissez un objet. » / « Choisissez un domaine d'activité. » |
| `message` | « Votre description doit contenir au moins 20 caractères. » |
| `consent` | « Vous devez accepter le traitement de vos données pour envoyer le message. » |
| Turnstile | « La vérification anti-robot a échoué. Réessayez ou écrivez à contact@hay2010.ma. » |
| Rate limit | « Trop de tentatives. Réessayez dans quelques minutes ou écrivez à contact@hay2010.ma. » |
| SMTP / unexpected | « L'envoi a échoué. Réessayez dans un instant ou écrivez directement à contact@hay2010.ma. » |
| Success | « Message envoyé. Merci, nous vous répondrons dans les meilleurs délais. » |
| Duplicate / honeypot | Same success copy, no second send. |

### 3.5 Routing and notification e-mail

| Property | Value |
|---|---|
| **To** | `contact@hay2010.ma` |
| **From** | `HAY2010 — Site <no-reply@hay2010.ma>` (service mailbox, never published as a contact) |
| **Reply-To** | The validated submitter address |
| **Envelope / Return-Path** | `no-reply@hay2010.ma`; bounces monitored |
| **Subject** | `[Site HAY2010] {objet label} — {domaine label} — {nom} ({reference})` |
| **Body** | `text/plain; charset=utf-8`; no HTML, tracking pixel or (in Phase 1) attachment |
| **Headers** | No user input in `From`, `To`, `Cc`, `Bcc` or `Return-Path`; subject built from allowlisted labels plus a sanitised, truncated name |
| **Reference** | `HAY-YYYYMMDD-XXXXXX` (date + six random base32 characters); returned to the user and included in the subject |
| **Consent record** | Notice version and checkbox state in the body; the e-mail is the record |
| **IP address** | **Not included**; Cloudflare/VPS security logs cover six months |
| **Links** | Privacy policy URL as text only; no tracking parameters |

Body template (values escaped/trimmed; no HTML):

```text
Nouveau message depuis le formulaire Contact & Devis.
Référence : HAY-20261109-7K2M4Q
Reçu le : 2026-11-09T16:01:20+00:00

Nom : {nom}
Société / organisation : {societe ou "—"}
Fonction / rôle : {fonction ou "—"}
E-mail : {email}
Téléphone : {telephone ou "—"}
Objet : {objet label}
Domaine d'activité : {domaine label}
Lieu du projet : {lieu ou "—"}

Description du besoin :
{message}

Consentement : accepté — version de notice {version}
Source : https://hay2010.ma/contact
```

The body is composed server-side from validated values. `message` is not HTML-escaped in a text e-mail (no HTML context); if the template ever becomes HTML, escape every value with a context-aware escaper. The submitter's address is never placed in `From` (SPF/DKIM alignment, spoofing).

### 3.6 Submission flow

1. **GET `/contact`**: render the page; if the form is active, render it and load Turnstile early with a fresh `submissionId` and `formStartedAt`.
2. **Client hints**: HTML `type`, `required`, `autocomplete`, `inputmode`; `noValidate` so French messages are consistent; the server remains authoritative.
3. **POST** to the Server Action on `/contact` (action id in the rendered form; Next.js checks `Origin` against the host).
4. **Cheap checks first**: `Content-Length`, honeypot, timestamp, `submissionId` replay, then schema validation.
5. **Turnstile**: when enabled, siteverify with token, `remoteip` and `idempotency_key`; require `success`, `action === "contact"` and an allowed `hostname`; 5 s timeout; fail closed with the e-mail fallback.
6. **Send limit**: per-IP and per-e-mail buckets **after** validation and Turnstile, so typos and expired tokens do not consume the send budget.
7. **Compose and send** the plain-text e-mail over SMTP with an 8 s timeout; one retry on a transient 4xx/network failure, never on auth/5xx.
8. **Return** the success state with the reference or the mapped error. No database write, no file, no analytics event.

The action does not redirect: a redirect would create a second URL, risk refresh resubmission and add an indexable success page.

### 3.7 Success, error and pending states

| State | UI | Focus / announcement |
|---|---|---|
| **Pending** | Button disabled, label « Envoi… », small status line | `aria-live="polite"`; do not steal focus |
| **Success** | Form replaced by a panel: title, reference, « Nous vous répondrons dans les meilleurs délais. », e-mail link | Move focus to the success heading (`tabindex="-1"`), `role="status"` |
| **Validation error** | Error summary above the form + inline messages; values preserved; Turnstile reset | Focus the summary; items link to fields; `role="alert"` |
| **Turnstile failure / expiry** | Message above the widget; widget reset; e-mail fallback | Focus the message; `aria-live="assertive"` |
| **Rate limited** | Message with retry hint and e-mail link | Focus the message; `Retry-After` where an HTTP response exists |
| **SMTP failure / 5xx** | Generic failure, reference if available, e-mail fallback | Focus the message; log the SMTP code and a correlation id, never the provider error or a stack trace |
| **Honeypot / duplicate** | Same success panel | Focus success; silent drop, no e-mail |

Success copy promises no response time the owner has not agreed to; any service-level line belongs to page copy, not to the action.

### 3.8 Spam and abuse protection

| Layer | Configuration | On failure |
|---|---|---|
| **Cloudflare WAF rate-limit** | One rule (Free plan limit): `POST /contact`, 5 requests / 10 s per IP, block 10 s. Pro+ may use a managed challenge and a longer window. | Cloudflare blocks; the origin never sees the request. |
| **Origin lockdown** | VPS accepts traffic only from Cloudflare (Tunnel or IP allowlist), so `CF-Connecting-IP` is trustworthy. | If the origin is directly reachable, do not trust the header; fix the lockdown. |
| **Turnstile** | Managed widget, action `contact`, hostname `hay2010.ma`, server-side siteverify. | Reject with the Turnstile message and e-mail fallback; log the error code, never the token. |
| **Honeypot** | Hidden `site_web` field, off-screen (not `display:none`), `aria-hidden`, `tabindex="-1"`. | Silent success; no e-mail; increment a counter. |
| **Time trap** | `formStartedAt` 2 s–2 h against the server clock. | Generic « vérification impossible » + e-mail fallback; do not reveal the rule. |
| **Application send limit** | Per IP 5/min, 15/hour, 40/day; per e-mail 3/hour; per `submissionId` once. In-memory token bucket, cleaned every 5 min, single instance. | 429-style state; `Retry-After`; e-mail fallback. |
| **Content heuristics** | Optional: excessive links or known spam phrases **flag** the message as `[à vérifier]` in the subject, never block it. | Human review; no false-positive rejection. |
| **E-mail validation** | Syntax and length only; no MX or disposable lookup. | Field error. |

The combination is the point: a CAPTCHA is not accessible to everyone, rate limits can be distributed, and the e-mail fallback means a blocked human is never trapped. There is no Redis in the stack ([hosting decision](../hosting/deployment-decision.md)); the in-memory limiter is defence in depth behind Cloudflare, resets on deploy and is per instance. Scale horizontally only after moving the counter to a shared service. Phase 2 attachment submissions use a stricter send budget (§4.5).

### 3.9 Turnstile

| Item | Decision |
|---|---|
| **Widget** | Managed mode, visible, theme `auto`, size `flexible`, `action="contact"`, no `cData`. |
| **Hostnames** | Production `hay2010.ma` (apex; `www` 301s before the form); staging uses separate test keys, never the production secret. |
| **Keys** | `NEXT_PUBLIC_TURNSTILE_SITE_KEY` (public) and `TURNSTILE_SECRET_KEY` (server only), in Coolify; the secret never reaches the client bundle. |
| **Server validation** | `POST https://challenges.cloudflare.com/turnstile/v0/siteverify`, form-encoded, 5 s timeout; require `success === true`, `action === "contact"`, allowed `hostname`, token age ≤ 300 s; send `remoteip` and `idempotency_key`. |
| **Token lifecycle** | Single use, 300 s; call `turnstile.reset(widgetId)` on any failure before retry. |
| **Failure mode** | **Fail closed** for the form: no e-mail without a valid token; the e-mail fallback is always available. Never "send anyway" when Cloudflare is down. |
| **Privacy** | Default Turnstile issues a token, not a `cf_clearance` cookie. **Do not enable pre-clearance.** If a first-party cookie appears, update the cookie section and assess F-214 before enabling the form. |
| **CSP** | `script-src` and `frame-src https://challenges.cloudflare.com`; `connect-src` includes the same origin; nonce-based with `strict-dynamic`. |
| **Accessibility** | WCAG 2.2 AA per Cloudflare; surrounding instructions, error message and e-mail fallback are part of the accessible flow; no invisible mode as the only gate. |
| **No-JS** | Turnstile requires JavaScript; the e-mail fallback is the no-JS path. |
| **Testing** | Test keys in local/CI: always-pass, always-fail, duplicate-token. Test keys return `example.com` and no `action`; skip hostname/action assertions only outside production. |

Error mapping: `missing-input-response` → « La vérification anti-robot a échoué. Réessayez. » (reset, focus); `invalid-input-response` / `timeout-or-duplicate` → « La vérification a expiré. Merci de la refaire. » (reset, retry); `internal-error` / network / hostname-action mismatch → « La vérification est momentanément indisponible. Écrivez à contact@hay2010.ma. » (keep fallback, log and alert; do not reveal expected values).

### 3.10 Rate limits

| Scope | Limit | Window | Enforcement |
|---|---|---|---|
| Cloudflare, per IP | 5 POSTs | 10 s, block 10 s | WAF rate-limit rule (verify plan limits at deploy) |
| App, per IP | 5 / 15 / 40 sends | 1 min / 1 h / 24 h | In-memory token bucket after validation + Turnstile |
| App, per e-mail | 3 sends | 1 h | Keyed by normalised e-mail |
| App, per `submissionId` | 1 send | 10 min replay | Idempotency map; duplicate returns success |

The limiter counts **sends**, not page views or validation errors; a user correcting a typo is not punished. The 429 response carries `Retry-After: 60` where an HTTP response is available; the Server Action state carries a human-readable delay.

### 3.11 Accessibility

Acceptance criteria (WCAG 2.2 AA target):

- One `<h1>`; the form has a visible heading and intro; the `form` element has an accessible name.
- Persistent `<label for>` for every field; no placeholder-only labels; required fields marked `*` **and** `aria-required="true"`, explained once.
- Help text and errors linked with `aria-describedby`; invalid fields get `aria-invalid="true"`.
- Error summary at the top, `role="alert"`, focusable, with links to each field; focus moves to it on failure. Inline errors follow the field.
- Success announced with `role="status"`; focus moves to the success heading; no focus trap, no auto-dismiss.
- Pending state uses `aria-live="polite"` and a disabled button with an accessible label.
- Keyboard: all controls reachable in order, including the Turnstile iframe; no trap; Escape does not close anything unexpectedly.
- Contrast 4.5:1 (text) / 3:1 (UI); errors not conveyed by colour alone.
- Targets ≥ 44 × 44 CSS px; 16 px minimum input font; single column; no horizontal scroll at 320 px; usable at 200 % zoom.
- Motion: no shake or flashing; respect `prefers-reduced-motion`; pending is not spinner-only.
- `<html lang="fr">`; French messages; `lang` on any foreign text.
- Autocomplete `name`, `organization`, `organization-title`, `email`, `tel`; `inputmode` for e-mail/tel; `enterkeyhint="send"` on the last field.
- The consent checkbox is a real checkbox; the long notice is linked, not stuffed into the label; the submit button stays disabled until it is checked, with a visible explanation and server-side re-validation.
- The e-mail fallback is a real link and selectable text. Screen-reader test: NVDA/Firefox, VoiceOver/Safari (macOS/iOS), TalkBack; keyboard-only; 200 % zoom; `axe`/Lighthouse with no critical issues.

### 3.12 Consent and notices

The notice wording is governed by [#10](https://github.com/mustaphaelou/hay2010website/issues/10) §4.5 and stays a fixed template; the **receipt number and date are back-office data** entered by the **Administrateur** as a verified **F-211 Preuve documentaire** (§6.2), substituted at render time. The Administrateur cannot rewrite the legal prose, and no deploy is needed to change the number.

Full form notice (bracketed values are runtime substitutions; never render `[●]`):

```text
Les champs marqués d'un * sont obligatoires. Vos données sont traitées par SOCIETE HAY 2010 pour répondre à votre demande et, le cas échéant, préparer un devis. Elles sont destinées aux services concernés et à nos prestataires techniques (hébergement, messagerie). Elles sont conservées 12 mois après le dernier échange, ou pendant la durée de la relation contractuelle et les délais légaux de conservation comptable si un contrat en découle. Vous disposez d'un droit d'accès, de rectification, d'opposition et de retrait de votre consentement, à exercer à donnees@hay2010.ma. Ce traitement a fait l'objet d'une déclaration auprès de la CNDP sous le n° {numéro} du {date}. Pour en savoir plus : /politique-de-confidentialite.
```

Checkbox label:

```text
J'accepte que SOCIETE HAY 2010 traite mes données pour répondre à ma demande.
```

Rules: unticked by default, no bundled terms, no newsletter; submit disabled until checked with a visible hint and server re-validation; the CNDP sentence renders **only** from the verified back-office F-211 field — never a blank number, "en cours" or a placeholder; the notice version is recorded in the e-mail body and bumped on any wording change; the privacy link `/politique-de-confidentialite` is reachable before submission; the notice sits above the submit button, referenced by `aria-describedby`.

**Email-only fallback notice.** While the form is inactive, the page still describes its collection operation with the same back-office F-211 field. The short notice is:

```text
Vos données sont traitées par SOCIETE HAY 2010 pour répondre à votre demande. Elles sont destinées aux services concernés et à nos prestataires techniques, et conservées 12 mois après le dernier échange. Vous pouvez exercer vos droits à donnees@hay2010.ma. Ce traitement a fait l'objet d'une déclaration auprès de la CNDP sous le n° {numéro} du {date}. Politique de confidentialité : /politique-de-confidentialite.
```

It uses the same verified receipt; the full form notice replaces it when the form is active — never show both. With no receipt recorded at all, no number is published and public contact collection has not begun, per the [Registre des faits](../company/facts-register.md) §8 and the [filing plan](../legal/cndp-filings-launch-compliance.md). The form must never render with a missing receipt.

### 3.13 Security and zero storage

**Status: target design, not implemented.** The contact form is deferred to a
later release; the controls below are the requirements the form must meet when
it ships, not a description of the current site. The baseline intended for
every page is tracked in the [security program](../security/security-program.md)
and its [ASVS checklist](../security/asvs-checklist.md). The form itself is
not active in Phase 1.

| Control | Target implementation (form deferred) |
|---|---|
| **CSRF** | Server Actions compare `Origin` with `Host`/`X-Forwarded-Host`; `allowedOrigins` includes only public hosts when the proxy does not forward the public host. |
| **Body size** | Server Action default 1 MB; the action rejects a present `Content-Length` > 32 KB and enforces field maxima; Phase 1 form has no file input (§4 governs Phase 2). |
| **Header injection** | Single-line fields reject CR/LF; the subject is built from allowlists; Nodemailer receives structured fields, never raw header strings. |
| **XSS** | E-mail is text/plain; page values render as React text; no `dangerouslySetInnerHTML`; escape values if an HTML e-mail is ever added. |
| **CSP** | `default-src 'self'`; nonce-based `script-src` with `https://challenges.cloudflare.com` and `strict-dynamic`; `frame-src`/`connect-src` for the same origin; `form-action 'self'`; `frame-ancestors 'none'`; `base-uri 'self'`; `object-src 'none'`; `upgrade-insecure-requests`. |
| **Transport** | HTTPS only; HSTS `max-age=31536000; includeSubDomains`; SMTPS/STARTTLS with certificate validation; never `rejectUnauthorized: false`. |
| **Headers** | `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` denying camera/microphone/geolocation, `X-Frame-Options: DENY`. |
| **Secrets** | SMTP and Turnstile secrets in Coolify, scoped to the app; never in the repo, image, build arg or `NEXT_PUBLIC_*`; rotate on handoff. |
| **Origin trust** | Lock the VPS to Cloudflare before trusting `CF-Connecting-IP`. |
| **Logging** | Structured `event`, `reference`, `outcome`, `durationMs`, `smtpCode`; **no** name, e-mail, phone, message, token, IP, file name or file content; 6-month retention; restricted access. |
| **Dependencies** | Keep Nodemailer and Next.js current; no abandoned form package. CI currently runs `npm ci --no-audit`; the runtime-reachability audit gate and gitleaks are tracked in [#123](https://github.com/mustaphaelou/hay2010website/issues/123), and the dated waiver rule in [#122](https://github.com/mustaphaelou/hay2010website/issues/122). |
| **Admin** | No admin screen for messages (the mailbox is the UI); `/admin` stays behind Cloudflare Access + Payload auth. |

The Contact & Devis surface has **no database and no file-system write**. That removes SQL injection, stored XSS, object-store ACLs, malware scanning and applicant-data retention from the surface; there is no admin screen and no backup containing messages. Phase 2 attachments must not reintroduce any of these (§4).

### 3.14 No-JavaScript and failed-script behaviour

- Always include a `<noscript>` block with the address and a short explanation.
- If an extension blocks Turnstile, the widget error callback shows the e-mail fallback; the submit button is not left spinning.
- Server Actions progressively enhance, but Turnstile requires JavaScript; this is disclosed, not hidden.
- The e-mail address is plain text and a `mailto:` link, without obfuscation that breaks copy/paste or screen readers.

### 3.15 Page copy

The page build owns final prose; these behaviour strings are fixed:

- **Form title:** « Écrivez-nous » — **Intro:** « Un projet d'éclairage public, de réseaux HTA/BT ou de CFO/CFA ? Décrivez votre besoin ; nous vous répondrons par e-mail. »
- **Submit:** « Envoyer le message » — **Pending:** « Envoi… »
- **Alternative:** « Vous préférez écrire directement ? contact@hay2010.ma »
- **Required note:** « Les champs marqués d'un * sont obligatoires. »
- **Success:** « Message envoyé » / « Merci. Votre message a bien été transmis. Référence : {reference}. Nous vous répondrons dans les meilleurs délais. »
- **No-JS:** « Le formulaire nécessite JavaScript. Écrivez-nous à contact@hay2010.ma. »

The form must not promise a response time, a quote or an intervention: it is a contact channel, not a booking system.

---

## 4. Phase 2 — optional technical attachments

### 4.1 Scope and activation

In **Phase 2** the Administrateur may enable optional technical attachments on the Contact & Devis form: cahier des charges, plans and technical documents supporting a devis. This is a **stateless relay**, not a document store. Activation is a back-office setting beside the F-211 field — no developer deploy — and remains off while the CNDP notice/annex has not been updated (§4.4). Attachments never apply to careers (§5).

### 4.2 Stateless relay constraints

| Constraint | Rule |
|---|---|
| **Aggregate cap** | ≈5 MB total per submission, enforced on the decoded byte count before composition; a hard cap is set below the SMTP server's message limit and confirmed with the mail host. |
| **Count** | Maximum three files per submission; exactly one file part per input; no nested archives. |
| **MIME allowlist** | PDF (`application/pdf`), DOCX (`application/vnd.openxmlformats-officedocument.wordprocessingml.document`), PNG (`image/png`), JPEG (`image/jpeg`). Validate extension **and** magic bytes (`%PDF-`, ZIP with `[Content_Types].xml`, PNG/JPEG signatures). Reject archives, executables, macros (`vbaProject.bin`), encrypted PDFs and any other type. |
| **No persistence** | Bytes are held in memory only for the request, streamed into the outgoing MIME message and discarded. **No** Postgres/Payload collection, **no** R2 or other object storage, **no** temp file on the application filesystem, **no** cache, **no** analytics event. The notification e-mail in the mailbox is the sole copy. |
| **Composition** | Nodemailer attaches the validated buffers with the matching `Content-Type` and a generated safe filename (no user-controlled path); the body stays `text/plain`; no user input in headers. |
| **Failure** | Over-size, wrong type, scanner-level doubt or relay failure is rejected with a French message and the e-mail fallback — never queued, never stored for retry. |

### 4.3 Submission pipeline

1. Apply the ordinary cheap checks, schema, Turnstile and send limit (§3.6, §4.5).
2. Reject a present `Content-Length` above the relay cap before parsing; parse the multipart body with a bounded stream.
3. Validate count, extension **and** magic bytes; reject on any mismatch with a generic « fichier refusé » message.
4. Compose the plain-text notification e-mail with the attachment buffers in memory; send over the same authenticated SMTP transport with a timeout.
5. Return the success state with the reference; drop the buffers. Logs record only `event`, `reference`, counts, sizes and outcome — never names or content.

### 4.4 Updated CNDP notice guidance

Before enabling Phase 2, the Administrateur and counsel update the notice and the F-211 processing description so the declared processing matches the real one: the technical documents travel **only** as attachments to the same notification e-mail to `contact@hay2010.ma`, are used solely to answer and quote, and are retained with that e-mail under the existing 12-month rule — HAY2010 keeps no separate file store and no longer. The notice's recipients, purposes, retention and transfers must be identical in the form notice, the policy and the F-211 annex (the [filing plan](../legal/cndp-filings-launch-compliance.md) §2.2 reproduces the fields marked `*` on the receipt). No new filing is claimed by this document: whether the attachment relay stays within F-211 or needs a revised declaration is a counsel decision recorded before activation. The no-blank-number rule still applies.

A short line is added to the full notice when attachments are enabled, for example:

```text
Les pièces jointes techniques que vous joignez sont transmises uniquement par courriel au service concerné, sans conservation dans un stockage de fichiers, et sont supprimées avec le message selon la même durée de 12 mois.
```

### 4.5 Security and abuse

- Turnstile, honeypot, time trap, WAF and application limits still apply; attachment-bearing submissions use a **stricter** send budget (e.g. 3/hour per IP in addition to the ordinary bucket) because of the relay cost.
- Size and MIME checks happen before composition; a rejected file produces no e-mail and no stored copy.
- Rate limits and the idempotency key bound replay; there is no queue, so no file can be stranded in a retry.
- Logs and alerts never contain file contents or names; alert on repeated rejection spikes (probing).
- The relay must not be reused for careers CVs: the careers surface stays e-mail-only under F-113 (§5).

---

## 5. Carrières — email-only

### 5.1 Page model

`/carrieres` is the **Carrières** Page utilitaire, reachable from the footer only ([information architecture](../content/information-architecture.md) §Pages utilitaires). Blocks: hero; intro/culture copy (no unverified claims); **openings** inline; **spontaneous application** guidance; the conditional careers e-mail notice. No form, no upload, no "Postuler" button that opens a form. The page is indexable; there is no `JobPosting` structured data.

### 5.2 Openings

The **Administrateur** creates, publishes and closes openings in the back-office. Only open records render, ordered by featured then posting date. A card shows title, contract type (`CDI`, `CDD`, `Stage`, `Alternance`), location (default Rabat), optional department/level, a 2–3 line summary and real dates — not a countdown. The application CTA appears **only** when F-113 is verified (§5.4); otherwise a « Nous contacter » link to `contact@` for questions, or the owner's existing LinkedIn post. Empty state: « Aucune offre n'est ouverte pour le moment. »

Content rules from the [Registre des faits](../company/facts-register.md) and the [brand direction](../brand/brand-direction.md): no unverified "créée en 2004", "depuis 2011", "entreprise agréée" outside the ONEE scope or unconfirmed solar line; no employee photo/testimonial without a signed release; no client name or logo in culture copy; no salary figure unless accurate and published; no discriminatory criterion (Code du travail art. 9); no invented urgency or evergreen "talent pipeline".

### 5.3 No application form, no CV upload

The site does **not** ship a web application form or a CV upload. Applications go to `recrutement@hay2010.ma` by e-mail, and only after F-113.

1. **F-113 is not a formality.** Recruitment processing needs a CNDP authorization with a candidate consent document; adding a second collection surface before the authorization is a compliance failure, not a UX detail.
2. **No storage, scanning or deletion job.** An upload needs private object storage, access control, magic-byte validation, malware scanning, a deletion job, an applicant record and a processor/transfer review; the mailbox already supplies the workflow the owner can operate.
3. **Volume does not justify it.** The company hires a few roles at a time and existing channels already invite CVs by e-mail; a form would duplicate that channel.
4. **Data minimisation.** Fewer systems hold CVs, so fewer systems must be secured, declared and purged (law 09-08).
5. **No operational headroom.** The minimum 4 GB VPS has no room for ClamAV alongside the app, Postgres and Coolify; 8 GB would be a new operational surface.

Reopening this decision is a new ticket with the Phase 3 gates in §9 — not a fallback to be silently flipped.

### 5.4 F-113 gating and e-mail flow

The **Administrateur** records the verified F-113 authorization (number, date and candidate consent document as Preuve documentaire) in the back-office company global (§6.3). Until then the page shows openings and culture copy, `contact@` for questions and **no CV invitation, no `recrutement@`, no "Postuler"**. Once verified, `recrutement@` is published with the notice and the mailto CTA; the state is read at request time, so no deploy is needed. If the authorization lapses, the Administrateur withdraws it and the page reverts to the pending state.

1. The candidate clicks « Postuler par e-mail » or copies the address.
2. The mail client opens with a pre-filled subject and short body, no candidate data in the URL.
3. The candidate attaches the CV and cover letter and sends.
4. The owner receives the message in `recrutement@`, files it by date and records the decision date.
5. The owner replies from the same mailbox; no auto-reply.
6. Retention runs from the decision (6 months; 12 only with the separate CVthèque consent).
7. Deletion is logged (date, count, folder, operator) without candidate names.

The page states what to send and what not to send, links the policy, and promises no interview or response time.

### 5.5 Mailto template

Subject: `Candidature – {intitulé du poste} – {Prénom Nom}` or `Candidature spontanée – {Prénom Nom}`.

```text
Bonjour,

Je souhaite candidater au poste de {intitulé du poste} publié sur hay2010.ma.
[Pour une candidature spontanée : « Je souhaite vous adresser une candidature spontanée. »]

Nom et prénom :
Téléphone :
E-mail :
Disponibilité :
Lettre de motivation : ci-jointe
CV : ci-joint

J'accepte que SOCIETE HAY 2010 traite mes données pour gérer ma candidature.
[Facultatif — ajoutez cette phrase uniquement si vous acceptez] Je consens à la conservation de ma candidature 12 mois dans la CVthèque de HAY2010.

Cordialement,
{Prénom Nom}
```

Encode the subject and body with `encodeURIComponent` and keep the URL under ~1 800 characters. Render the address as selectable text and a "Copier l'adresse" button with an `aria-live` confirmation. The template is guidance, not a contract; the optional CVthèque line must be chosen by the candidate — a missing line means no pool consent.

### 5.6 CV handling by e-mail

The site never receives the file; the mailbox does. Controls therefore sit on the mailbox and the owner's device.

| Control | Requirement |
|---|---|
| **Mail-host antivirus** | HeberjaHiz must confirm inbound attachment scanning **before the site invites CVs**; otherwise the page stays in the F-113-pending state. Record the confirmation in the [filing plan](../legal/cndp-filings-launch-compliance.md). |
| **File types** | Ask for PDF (preferred) or DOCX; no archives, executables, macros or images. The owner rejects anything else. |
| **Size** | Recommend ≤ 5 MB total; the mail host's message limit is the hard limit, confirmed at provisioning. |
| **Opening** | Open only on a patched, access-controlled device with endpoint protection; no phone preview, no macros; delete and request a PDF if a file looks wrong. |
| **Storage** | Mailbox only — no shared drive, personal Gmail, desktop folder or USB stick. A necessary local copy is encrypted, access-controlled and deleted on the same schedule. |
| **Access** | `recrutement@` limited to owner and named recruiter; unique password, 2FA where supported, no shared credentials, no forwarding to Gmail. |
| **Transmission** | TLS on the mail host (SMTPS/STARTTLS); the candidate's own provider is outside company control. |
| **Retention / deletion** | 6 months after decision (12 with separate consent); immediate deletion on request; remove from Inbox, Sent, Trash, local copies and provider-addressable backups; confirm to the candidate. |
| **Breach** | Follow the counsel incident procedure in the filing plan; do not improvise notification. |

The notice asks candidates **not** to send an ID card, photo, date of birth, marital status, health information, religion, union membership, ethnic/national origin or political opinion; the owner must not use such data in a decision (§8.8).

### 5.7 Retention and deletion

| Record | Clock | Action |
|---|---|---|
| Contact message | 12 months after last exchange | Delete from `contact@`; contract folder if a contract followed |
| Application, rejected/hired | 6 months after decision | Delete e-mail and attachments from `recrutement@`; log the deletion |
| No-decision application | 6 months after last exchange | Delete; no indefinite "maybe" pile |
| CVthèque | 12 months from explicit consent | Delete unless renewed in writing; no auto-renewal |
| Rights request | 10 days rectification; legal deadlines for access/opposition | Handle from `donnees@`; log date, subject, action, closure; no fee |
| Server logs / mail backups | 6 months / provider rotation | Cloudflare/VPS retention; confirm or exclude mailbox backups |

There is no application deletion job because there is no application database: a monthly owner checklist lists old folders, deletes them and logs date/count/operator; a quarterly review checks that no CV sits in `contact@`, a personal inbox or a shared drive; a candidate request is honoured immediately.

### 5.8 Careers copy and notice

- **F-113 pending, CTA:** « Une question sur nos offres ? Écrivez-nous à contact@hay2010.ma. »; no CNDP authorization line, no blank `n°`, no "Postuler".
- **F-113 verified, CTA:** « Postuler par e-mail »; notice with the real authorization number and date.
- **Empty state:** « Aucune offre n'est ouverte pour le moment. » — **Spontaneous title:** « Candidature spontanée » — **Spontaneous body:** « Vous ne trouvez pas le poste qui correspond à votre profil ? Envoyez-nous votre CV et une courte présentation ; nous l'examinerons avec attention. »

Careers e-mail notice (runtime substitutions):

```text
Les candidatures sont reçues à l'adresse indiquée sur cette page. Vos données (CV, lettre de motivation, coordonnées) sont utilisées uniquement pour gérer votre candidature et conservées 6 mois après la décision, puis supprimées, sauf accord séparé pour 12 mois. Vous pouvez demander leur suppression à tout moment à donnees@hay2010.ma. Ce traitement est soumis à l'autorisation CNDP n° {numéro} du {date}. Pour en savoir plus : /politique-de-confidentialite.
```

It renders **only** from the verified back-office F-113 field; without it, no CV invitation and no notice with a blank number.

---

## 6. Back-office activation (Éléments conditionnés)

### 6.1 Company global

The [Référentiel éditorial](../spec/referentiel-editorial.md) §7.1–7.2 and [ADR-0002](../adr/0002-referentiel-editorial-and-admin-evidence-governance.md) reserve a guarded back-office global for company identity, key figures, coordinates and CNDP receipts. The F-211 and F-113 receipt fields are **Éléments conditionnés** in that global. Each carries:

1. a confirmation checklist (declaration filed, number and date verified against the CNDP register, mailboxes tested, notice reviewed);
2. a source/**Preuve documentaire** field holding the CNDP receipt or authorization;
3. a contextual legal warning (no invented, copied or placeholder number; declared purposes/recipients/retention must match the policy and notice).

The developer provides the schema, the fields, the guardrails and the render logic; the **Administrateur** decides when a checklist is complete and records the evidence. No code edit and no deploy are involved in any publication decision.

### 6.2 F-211 activation

- While the F-211 Élément conditionné is incomplete, the form is absent: `/contact` is the email-only route with the short notice (§3.1, §3.12). Collection itself waits for the receipt; no number is invented.
- When the Administrateur records the verified number and date and completes the checklist, the site reads that state at request time and **the Contact & Devis form activates without a developer deploy**. The notice's `{numéro}` and `{date}` are substituted from the same field.
- Withdrawing or correcting the receipt returns the page to the email-only fallback. Missing data always resolves to the safer state — never a broken form, a blank notice or a hidden field.
- `FORMS_ENABLED=false` remains an emergency kill switch that overrides activation for incidents and staging; it is not the publication control.

### 6.3 F-113 activation

The same pattern governs careers: the **Administrateur** records the verified F-113 authorization and candidate consent document, completes the checklist, and `recrutement@` plus the CV invitation appear on `/carrieres` at request time. No deploy. Withdrawal reverts to `contact@` with no CV invitation (§5.4).

### 6.4 Compliance dashboard and failure handling

The back-office opens on an actionable compliance dashboard showing missing Phase 1 validations, approaching qualification expiries and pending image clearances, with direct links to each item — including the F-211 and F-113 receipts. Runtime failures degrade to the safer surface:

| Failure | Behaviour |
|---|---|
| Turnstile siteverify timeout / 5xx | Fail closed; « vérification indisponible » + e-mail fallback; log, alert if sustained |
| SMTP auth failure | Fail; generic message + e-mail fallback; alert immediately; no retry |
| SMTP transient 4xx / network | One retry, then generic message + e-mail fallback |
| SMTP accepted but mailbox full | Monitor `no-reply@` bounces and mailbox quota; alert |
| Server Action id after a deploy | « La page a été mise à jour, rechargez-la » + e-mail fallback; keep encryption key stable |
| Rate limiter unavailable | Fail open for availability (Turnstile still protects); log and alert |
| Back-office receipt missing / invalid | Treat the surface as inactive: email card for `/contact`, no CV invitation for `/carrieres`; log a configuration error; never render a blank number |

---

## 7. Backend and infrastructure

### 7.1 Why a custom Next.js backend

- **No new processor, no new transfer.** Mail goes through the existing Moroccan host; Cloudflare is already in the stack and F-118 scope. A form SaaS would add a US processor, a contract and a transfer review.
- **Full control of the notice.** The CNDP line must match the actual processing; a form vendor injects its own branding, retention and sub-processors.
- **The stack already has Next.js, Node and SMTP.** Nodemailer is small and mature; Payload already needs SMTP for password resets.
- **No Redis, no queue, no second service.** The form is synchronous; a failure is shown with the e-mail fallback.

Rejected: Formspree/SaaS and Resend/Postmark/SendGrid (new processor/transfer, less control), Cloudflare Worker + Email Routing (changes MX and breaks the mailbox), a Payload `submissions` collection (stores personal data in the CMS), `mailto:`-only for contact (no structured consent, poor mobile UX — but retained for careers), Google/Microsoft Forms (third-party processor, no control of the notice), a separate API service (not justified for one form).

### 7.2 Email transport

Nodemailer on Node 22, one pooled SMTP transport: host `mail.hay2010.ma` (confirm with HeberjaHiz); port `465` with `secure: true` **or** `587` with `requireTLS: true` (test both); auth `no-reply@hay2010.ma` or a dedicated SMTP user, password in Coolify; `minVersion: TLSv1.2`, `rejectUnauthorized: true`; `pool: true`, `maxConnections: 1`; connection/greeting/socket timeouts 8/5/10 s; one retry on transient 4xx/network failure only. `transporter.verify()` is **not** run per request or per health check — a daily smoke test is enough.

### 7.3 Data flow

```text
Browser /contact
   │  POST (Server Action, same-origin)
   ▼
Next.js app (Coolify, Node 22)
   ├─ Content-Length / honeypot / timestamp / schema
   ├─ Turnstile siteverify ──► challenges.cloudflare.com
   ├─ back-office F-211 state (render-time read; no deploy)
   ├─ rate limit (in-memory)
   └─ Nodemailer ──► mail.hay2010.ma:465/587
                         │
                         ▼
                  contact@hay2010.ma  (12-month retention)
   Phase 2: attachment buffers in memory → MIME message → SMTP; dropped after send.

No database write. No R2 object. No file on disk. No analytics event.
```

### 7.4 Configuration and secrets

| Source | Items | Owner |
|---|---|---|
| **Back-office global** (data, not code) | F-211 receipt number/date + checklist/Preuve; F-113 authorization number/date + consent document; Phase 2 attachment enablement | **Administrateur** — no deploy |
| **Coolify env** (secrets) | `TURNSTILE_SECRET_KEY`, `SMTP_PASSWORD`, `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` | Developer/ops |
| **Coolify env** (non-secret) | `FORMS_ENABLED`, `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `MAIL_FROM`, `MAIL_TO_CONTACT`, `NEXT_PUBLIC_SERVER_URL` | Developer/ops |

Startup behaviour: if the form is active but Turnstile keys, SMTP credentials or the back-office receipt are missing, log a configuration error and **render the e-mail fallback**, not a broken form. The build must not fail because a secret is absent in a preview.

### 7.5 Deliverability, staging and monitoring

- SPF/DKIM preserved; DMARC at `p=none` after cutover; `From` domain aligned; submitter only in `Reply-To`; plain text, no tracking pixel or shortened links.
- Test to Gmail, Outlook, Proton and a Moroccan ISP mailbox; monitor bounces on `no-reply@`; no forwarding to Gmail; keep volume below the cPanel hourly limit.
- Staging: `FORMS_ENABLED=false`, form absent, Turnstile test keys, Mailpit sink, no real recipients or data, no fake CNDP number on a shared host.
- Metrics: submissions/day, success rate, SMTP/Turnstile failures, rate-limit hits, p95 action duration. Logs carry no PII, token, message or file data. Alerts: SMTP auth failure, > 3 SMTP failures/15 min, Turnstile failure rate > 50 %/15 min, mailbox quota > 80 %, 429 spike.

### 7.6 Origin IP trust

Cloudflare adds `CF-Connecting-IP`; Traefik forwards it. It is trustworthy **only** if the origin cannot be reached directly: prefer Cloudflare Tunnel, otherwise firewall the origin to Cloudflare's IP ranges with 80/443 closed. If the origin is exposed, do not use the header for rate limiting or siteverify `remoteip`; use the direct socket and fix the lockdown before enabling the form. Read the IP in one helper, not per action.

### 7.7 Headers and CSP

**Implemented 2026-12-13.** The baseline header contract is live in
`lib/security/headers.ts` (applied by `proxy.ts` to document responses and by
`next.config.ts` to static assets). The CSP below ships **report-only** with a
per-request nonce ([#108](https://github.com/mustaphaelou/hay2010website/issues/108));
the enforced phase waits for the observation window. HSTS starts at
`max-age=300` and ramps to one year.

```text
Content-Security-Policy:
  default-src 'self';
  script-src 'self' 'nonce-{nonce}' 'strict-dynamic' https://challenges.cloudflare.com;
  style-src 'self' 'nonce-{nonce}';
  img-src 'self' data: https://media.hay2010.eguidar.com;
  font-src 'self';
  connect-src 'self' https://challenges.cloudflare.com;
  frame-src https://challenges.cloudflare.com;
  form-action 'self';
  frame-ancestors 'none';
  base-uri 'self';
  object-src 'none';
  upgrade-insecure-requests
Strict-Transport-Security: max-age=31536000; includeSubDomains
X-Content-Type-Options: nosniff
Referrer-Policy: strict-origin-when-cross-origin
Permissions-Policy: camera=(), microphone=(), geolocation=()
X-Frame-Options: DENY
```

The baseline header contract is tracked in [#107](https://github.com/mustaphaelou/hay2010website/issues/107)
and the report-only, per-request-nonce CSP in [#108](https://github.com/mustaphaelou/hay2010website/issues/108).
When they land, `proxy.ts` owns document responses and `next.config.ts` covers
the static-asset subset; the CSP ships with `Content-Security-Policy-Report-Only`
before it is enforced. The block above is the target, not a description of the
deployed headers.

---

## 8. Privacy, CNDP and retention

### 8.1 Processing register

| # | Processing | Data | Purpose | Basis | Recipients | Retention | CNDP |
|---|---|---|---|---|---|---|---|
| 1 | Contact / devis by form or e-mail | Name, organization, function, e-mail, phone, subject, Domaine d'activité, project location, need description, consent | Answer, qualify, quote | Art. 4-b pre-contract + consent | Internal services; HeberjaHiz (mail); VPS host; Cloudflare (Turnstile/CDN) | 12 months after last exchange; contract + accounting if a contract follows | **F-211** |
| 2 | Phase 2 technical attachments | Files named in §4, relayed in memory | Support the quote | Same as #1 | Same as #1 | With the notification e-mail (12 months); no separate store | **F-211** (notice/annex updated before activation) |
| 3 | Careers by e-mail | Name, contact, CV, cover letter, experience | Recruitment | Art. 4-b + consent | Owner/recruiter; HeberjaHiz; VPS host (no CV storage) | 6 months after decision; 12-month CVthèque with separate consent | **F-113** |
| 4 | Server logs / security | IP, timestamp, URL, user agent, response code | Security, availability | Art. 4-e legitimate interest | Cloudflare; VPS host | 6 months | Covered with hosting/contact filing |
| 5 | Turnstile | Browser/security signals, IP | Bot detection | Art. 4-e security | Cloudflare | Per Cloudflare terms; no form content | Covered by F-118 |

There is no applicant database, no `submissions` table, no R2 object and no analytics event.

### 8.2 Notices

- **Contact form active:** [#10](https://github.com/mustaphaelou/hay2010website/issues/10) §4.5 text with the verified back-office F-211 receipt, plus the Phase 2 attachment line when enabled (§4.4).
- **Email-only fallback:** the short notice in §3.12 with the same receipt; the e-mail route is a collection operation even without a form.
- **Careers:** the [#10](https://github.com/mustaphaelou/hay2010website/issues/10) §4.5 "Careers email notice" with the verified F-113 authorization; it never renders with a blank number.
- The policy, not the short notice, names every processor and transfer. No blank `n°`, no "en cours", no invented number, no copied receipt.

### 8.3 Consent mechanics

One required unticked checkbox per form; specific purpose; no bundling with terms, newsletter or analytics; submit disabled until checked, with a visible explanation and server re-validation. The CVthèque consent is separate and optional; in the mailto template it is a line the candidate must choose to keep. The e-mail body records the notice version and choices — the e-mail is the record; no consent cookie or profile exists. Withdrawal goes to `donnees@` with no fee. The notice links to `/politique-de-confidentialite`, reachable before submission.

### 8.4 CNDP filings

| Filing | Scope | Gate |
|---|---|---|
| **F-211** | Contact/devis by form and e-mail, `contact@`, `no-reply@` sender, mail host, Phase 2 attachment relay, security logs | Back-office form activation and the email-only page both wait for a verified receipt; the form can stay off while the e-mail route is declared |
| **F-113** (D-298-AU-2014) | Careers, `recrutement@`, CVs by e-mail, 6/12-month retention, candidate consent document, existing LinkedIn use | `recrutement@` is not published and no CV is invited before verification |
| **F-214** (D-939-2025) | Cookies and audience measurement | **Not a form dependency:** Turnstile default issues a token, not a cookie; no pre-clearance. Revisit if a cookie appears or analytics is enabled |
| **F-118** | Cloudflare/Turnstile (US), VPS if outside Morocco | Before public data collection; the SMTP relay adds no new processor |

Validate the no-cookie position in the browser on `/contact` with the form live (DevTools → Application → Cookies/Storage) and record it in the launch checklist. Re-check CNDP texts before launch ([filing plan](../legal/cndp-filings-launch-compliance.md)).

### 8.5 Transfers

SMTP is Morocco (no transfer). Cloudflare/CDN/Turnstile is the US, covered by F-118 and the Cloudflare DPA. Record the VPS country at provisioning (Morocco/EU preferred). No form SaaS; no forwarding to Gmail — forwarding would make Google a recipient and grow F-118 scope.

### 8.6 Retention

| Record | Retention | Enforcement |
|---|---|---|
| Contact / devis | 12 months after last exchange | Mailbox cleanup; contract folder if applicable |
| Phase 2 attachments | With the notification e-mail | No separate store; deleted with the message |
| Careers | 6 months after decision | Mailbox cleanup; deletion log |
| CVthèque | 12 months from explicit consent | No auto-renewal |
| No-decision application | 6 months after last exchange | Mailbox cleanup |
| Logs | 6 months | Cloudflare/VPS retention |

Over-retention offends law 09-08 art. 55; the operational checklist is the control. Policy, declaration and table must match.

### 8.7 Rights

`donnees@hay2010.ma` is the contact, monitored by the direction with the developer as technical backup. Rectification within 10 days; access/opposition within legal deadlines; log date, subject, action, closure; no fee. Identity check only on reasonable doubt — no CNI copy by default. Delete from `contact@`/`recrutement@`, Sent, Trash, local copies and addressable backups; confirm by e-mail. The person may complain to the CNDP (www.cndp.ma). No automated decision: applications are reviewed by a human.

### 8.8 Prohibited data

Do not request or use in a decision: CNI/passport number or ID copy; photo or portrait; date of birth, age, marital or family status; health, disability or genetic data; religion, political opinion, union membership, ethnic/national origin, race, colour or sex; bank details, social security number or salary history; anything unrelated to objective role requirements. The careers page asks candidates not to include these; delete unnecessary data if a copy is kept. Code du travail art. 9 is the practical reference.

### 8.9 Policy updates

Update `/politique-de-confidentialite` in the release that activates each surface: contact processing (including the expanded fields and Phase 2 attachments), careers processing (F-113, CVthèque), Turnstile/Cloudflare as a security processor, `no-reply@` as a technical sender, the rights procedure and the CNDP complaint route, and `lastReviewed`. Bump the notice version on any wording change and record it in the e-mail body. Never publish a policy describing a form, attachment relay or analytics tool that is not live.

---

## 9. Phase 3 — Odoo study (study-only)

The Référentiel éditorial (§10, Phase 3) restores an **Odoo form-connection study** to the roadmap. It is a **study-only** item: a written assessment of whether Contact & Devis submissions could eventually feed Odoo for commercial tracking.

- **Out of scope for Phase 1 and Phase 2.** Nothing in this document adds an Odoo integration, a connector, a new processor, a data flow, a flag or a build task to those phases. The study does not authorise storing submissions.
- **Questions the study must answer:** legal basis and CNDP scope for passing enquiry data to Odoo; where Odoo is hosted and whether it creates a transfer under F-118; the processor contract and DPA; the minimum field set (data minimisation); retention and deletion in both systems; whether the zero-storage SMTP relay can remain stateless; the operational cost and who owns it.
- **Deliverable:** a recommendation with the decision and its gates, owned by the **Administrateur** with counsel review. Building anything requires a separate, later decision with its own specification — not a flag flip in this release.
- The study does not change §3–§5: the form stays stateless, careers stays e-mail-only and no submission is stored while the study is open.

---

## 10. Acceptance and verification

**Specification-level acceptance:**

- Intake fields match §3.2, with the six canonical Domaines d'activité and their allowlists from §3.3.
- With no verified back-office F-211 receipt, no form renders and no CNDP number is published; with a verified receipt, the form activates at request time **without a deploy** and the email-only fallback is replaced cleanly.
- Phase 2 attachments are bounded (≈5 MB, count, MIME/magic bytes), in-memory only, with no database/object-store/file persistence, and the notice/annex is updated before activation.
- Carrières has no web form and no CV upload; `recrutement@` and CV invitations appear only from the verified back-office F-113 field.
- The Odoo item is recorded as a Phase 3 study and explicitly excluded from Phase 1/2 scope.
- Spam, accessibility, validation, notice and zero-storage rules cover the expanded fields; relative links resolve; root-glossary terms and ADR-0002/Référentiel citations are used.

**Verification seam:** this is a documentation-only change. The agreed seam is the **existing** repository verification gate — no new prose-regex test is added, because one would be brittle against French editorial copy. Run from the worktree:

```bash
mkdir -p node_modules/.vite-temp
npm run typecheck
npm run lint
npx vitest run tests/architecture.test.ts
```

`typecheck` and `lint` prove no runtime regression; `tests/architecture.test.ts` is the existing static guard seam (content seam, single-source registry, legal boundaries) and, once the documentation-integrity block lands in ticket [#55](https://github.com/mustaphaelou/hay2010website/issues/55), also checks glossary/authority artifacts and relative links. The full HTTP/merge gate in [verification](../build/verification.md) remains green because no runtime code, schema, route or fixture changes here. French tone and semantic fidelity are left to human review, as specified in [#46](https://github.com/mustaphaelou/hay2010website/issues/46).

---

## 11. Handoffs and open items

| Consumer | What it receives |
|---|---|
| [Content model](../content/content-model.md) | Back-office F-211/F-113 receipt fields as Éléments conditionnés with checklist, source/Preuve and legal warning; expanded intake field names; Phase 2 attachment enablement; no applicant data in Payload; no `submissions` collection |
| [Legal decision](../legal/analytics-consent-legal-pages.md) / [#10](https://github.com/mustaphaelou/hay2010website/issues/10) | Notices used verbatim with runtime receipt substitution; Phase 2 attachment line; F-214 not a dependency without a cookie; `no-reply@` is a service sender |
| [Filing plan](../legal/cndp-filings-launch-compliance.md) / [#14](https://github.com/mustaphaelou/hay2010website/issues/14) | F-211 covers form, e-mail and attachment relay; F-113 covers `recrutement@` and the existing LinkedIn use; confirm mail-host AV and backup rotation; counsel decides whether attachments change the filing |
| [Information architecture](../content/information-architecture.md) / [#2](https://github.com/mustaphaelou/hay2010website/issues/2) | `/contact` email-first then form; `/carrieres` footer-only and email-only; no job detail pages |
| [Registre des faits](../company/facts-register.md) | No phone/map/social until verified; `no-reply@` internal; `recrutement@` public only after F-113; no invented receipt |
| [Hosting](../hosting/deployment-decision.md) / [#8](https://github.com/mustaphaelou/hay2010website/issues/8) | SMTP/TLS, Turnstile keys, `FORMS_ENABLED` emergency switch, origin lockdown, Mailpit on staging, no Redis |
| [Handover guides](../handover/guide-editeur.md) / [#54](https://github.com/mustaphaelou/hay2010website/issues/54) | Administrateur self-service activation from the compliance dashboard; no developer deploy to publish a surface |

Owner decisions that remain open (none block this specification): supply the verified F-211 receipt and confirm mailbox tests/counsel review; supply the F-113 authorization and candidate consent document; confirm the mail host scans inbound attachments; confirm the SMTP hourly limit and VPS origin lockdown; decide, with counsel, whether Phase 2 attachments change the F-211 filing; confirm openings and response-time copy; decide whether the Phase 3 Odoo study is ever commissioned.

---

## 12. Sources

- **[Référentiel éditorial](../spec/referentiel-editorial.md)** §4, §5, §7.7, §10 and **[ADR-0002](../adr/0002-referentiel-editorial-and-admin-evidence-governance.md)** — authority for this re-baseline (2026-11-28).
- **[Root domain glossary](../../GLOSSARY.md)** — ubiquitous language; **[Registre des faits](../company/facts-register.md)** §8–§9 — verified baseline and owner actions.
- **Legal decision [#10](https://github.com/mustaphaelou/hay2010website/issues/10)** ([notices](../legal/analytics-consent-legal-pages.md) §4.5) and **[CNDP filing plan](../legal/cndp-filings-launch-compliance.md)** — notices, retention, filings.
- The [#12](https://github.com/mustaphaelou/hay2010website/issues/12) decision (2026-11-09) — retained legal, anti-abuse, accessibility, transport and zero-storage detail; superseded only on activation governance, field set, attachments and phase scope.
- **Cloudflare Turnstile** (WCAG 2.2 AA; siteverify, 300 s single-use tokens, `remoteip`, `idempotency_key`, action/hostname checks; CSP; test keys) and **WAF rate limiting** — https://developers.cloudflare.com/turnstile/ , https://developers.cloudflare.com/waf/rate-limiting-rules/ (retrieved 2026-11-09).
- **Nodemailer SMTP** — https://nodemailer.com/smtp/ ; **law 09-08** — https://www.cndp.ma/wp-content/uploads/2023/11/Loi-09-08-Fr.pdf ; **CNDP procedures** — https://www.cndp.ma/procedures-de-notification-process/ .
- **WCAG 2.2** — https://www.w3.org/TR/WCAG22/ ; **Next.js 16.4.3 bundled docs** (forms, Server Actions, data security, CSP) read from `node_modules/next/dist/docs/` on 2026-11-09.
- [Careers research](../research/hay2010-company-activity-and-careers.md), [SEO and `JobPosting`](../seo/seo-metadata.md) §5.9, [hosting decision](../hosting/deployment-decision.md), [ADR-0002](../adr/0002-referentiel-editorial-and-admin-evidence-governance.md) (gouvernance de la preuve).

Re-check CNDP texts, Cloudflare plan limits and the mail-host SMTP/AV setup before activating any surface.

---

## 13. Change log

| Date | Change |
|---|---|
| 2026-11-09 | Initial #12 decision: no application form, contact form gated on F-211, careers email-only, no CV upload, custom Next.js + SMTP, Turnstile/honeypot/rate limits, F-214 clarified, phase-3 upload design recorded. |
| 2026-11-09 | CNDP plan (#14): filing sequence, owners, annexes, fallbacks and launch gates. |
| 2026-11-28 | Re-baseline (#52) under the Référentiel éditorial and ADR-0002: expanded Contact & Devis intake with six canonical Domaines d'activité; back-office F-211 activation without a deploy and clean email-only fallback; Phase 2 stateless, capped technical attachments with updated CNDP notice; Carrières confirmed email-only behind F-113; Phase 3 Odoo study restored as study-only; glossary terminology and verification seam aligned. |
