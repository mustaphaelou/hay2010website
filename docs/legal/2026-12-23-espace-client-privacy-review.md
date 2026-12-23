# Espace client — privacy and cookie review record (2026-12-23)

**Status:** record — a repository-side privacy/legal-document review by the
implementer for ticket [#186](https://github.com/mustaphaelou/hay2010website/issues/186)
(child of spec [#179](https://github.com/mustaphaelou/hay2010website/issues/179)).
It is **not** Moroccan counsel advice, **not** a CNDP filing, receipt,
authorization, approval or confirmation. No CNDP filing reference exists for
this processing and none is written on any public page. The HAY2010 owner and
counsel/CNDP must still confirm the processing and its filing route in writing
before any real client identity or document is admitted — see
[`docs/legal/cndp-filings-launch-compliance.md`](cndp-filings-launch-compliance.md) §2.4
and [`docs/ops/external-steps.md`](../ops/external-steps.md) §7.

## What was reviewed

| Source | What was checked |
|---|---|
| [ADR-0011](../adr/0011-espace-client.md) and the privacy/CNDP paragraph of spec #179 | The accepted scope: separate client identity domain, invite-only, read-only portal, Odoo as system of record, no client data while disabled/fixture-only, cookies to disclose before real use. |
| [`lib/legal/politique-de-confidentialite.ts`](../../lib/legal/politique-de-confidentialite.ts) | The code-owned public privacy policy actually rendered at `/politique-de-confidentialite`: new §2.6 **Espace client** (including session identifier/IP address/user agent/expiry and linked-account OAuth tokens), updated retention-table row, two new rows in the §7 cookie table, the updated strictly-necessary/preference wording. |
| [`lib/legal/identity.ts`](../../lib/legal/identity.ts) | `LAST_REVIEWED` moved from 2026-11-09 to **2026-12-23** for the policy update; the mentions légales text itself is unchanged and was re-read. |
| [`docs/legal/analytics-consent-legal-pages.md`](analytics-consent-legal-pages.md) | §3.1 cookies list, §4.3 policy copy (subsection 2.6, renumbered 2.7 Cookies, §7 table and statements, §5 retention), §4.4 state 1, §5.1 processing register, §5.3 retention, §7.2 launch gates, §8 handoff, §10 change log. |
| [`docs/legal/cndp-filings-launch-compliance.md`](cndp-filings-launch-compliance.md) | New §2.4 activation gate, fallback row, retention rows, launch-gate item and change log; the filing register (§2.1) is deliberately unchanged because no Espace client filing or receipt exists. |
| [`lib/auth/client-policy.ts`](../../lib/auth/client-policy.ts), [`lib/auth/client-config.ts`](../../lib/auth/client-config.ts) | Cookie names, 8-hour lifetime, `Secure`/`HttpOnly`/`SameSite=Lax`, invite-only flags, 5-attempt / 10-minute lockout, `rateLimit: { enabled: false }`, unified French 401 message. |
| [`collections/ClientUsers.ts`](../../collections/ClientUsers.ts), [`collections/ClientOrganizations.ts`](../../collections/ClientOrganizations.ts), [`collections/ClientSessions.ts`](../../collections/ClientSessions.ts), [`collections/ClientAccounts.ts`](../../collections/ClientAccounts.ts), [`lib/auth/client-provision.ts`](../../lib/auth/client-provision.ts) | What is stored: normalised e-mail, name, one organisation, active/e-mail-verified flags, lockout counters, credential hash and linked social accounts/OAuth tokens (`accessToken`, `refreshToken`, `idToken`, expiry, scope) in `client_accounts`, sessions (identifier, `ipAddress`, `userAgent`, expiry) in `client_sessions`; revoke hooks; write-only developer-only password; CLI/operator procedure. |
| [`lib/client-portal/types.ts`](../../lib/client-portal/types.ts), [`lib/client-portal/providers/odoo.ts`](../../lib/client-portal/providers/odoo.ts), [`lib/client-portal/providers/fixture.ts`](../../lib/client-portal/providers/fixture.ts), [`lib/runtime-config.ts`](../../lib/runtime-config.ts) | The portal holds no editable dossier/document copy; Odoo is read through one read-only seam; the source defaults to `disabled`; unknown/partial/`fixture`-in-production fails closed; no analytics or tracker is part of the portal. |
| [`docs/security/evidence/2026-12-23-espace-client.md`](../security/evidence/2026-12-23-espace-client.md) | The commands that actually ran for #186 and the external checks that did not. |

## What the policy now says (repository-side finding)

**Processing — §2.6 Espace client.** Data: name, e-mail address, client
organisation, login identifier (password stored only as a hash), linked social
accounts and their OAuth access/refresh/ID tokens, active sessions (session
identifier, IP address, user agent and expiry dates) and login attempts.
Purpose: allow contacts invited by HAY2010 to sign in and consult their
organisation's dossiers and shared documents read-only, secure sessions and
prevent unauthorised access. Legal basis: performance of the contractual
relationship or pre-contractual measures at the person's request (article 4-b
of law 09-08). Retention: account data and linked-account tokens for the
duration of the access granted by HAY2010, then deleted with the account at the
end of the relationship; sessions expire after 8 hours at most and are deleted
on sign-out or revocation; security logs 6 months. Session IP address and user
agent are used only to secure the connection and prevent unauthorised access;
the OAuth tokens are kept in the linked account by Better Auth to establish and
maintain that social sign-in link and are not used by the Espace client to
access third-party services. Recipients: authorised HAY2010 staff
(Administrateur and Développeur roles) and the host. Odoo remains the system of
record for dossiers and shared documents; the portal keeps no copy of them.
Access is invite-only (no public sign-up) and no audience measurement,
advertising or tracker is used in the Espace client.

**Cookies — §7 table.** Both are first-party HAY2010 (Better Auth) cookies. The
session cookie is strictly necessary for the requested service; the last-used
method cookie is a functional preference (display only). Neither is used for
advertising or audience measurement and neither requires consent. No analytics
or advertising cookie is added.

| Cookie | Issuer | Purpose | Lifetime |
|---|---|---|---|
| `__Secure-hay2010-client.session_token` | HAY2010 (Better Auth) | Authenticated Espace client session — `HttpOnly`, `Secure`, `SameSite=Lax` | 8 hours (absolute; `CLIENT_SESSION_LIFETIME_SECONDS = 28800`, no sliding refresh) |
| `hay2010-client.last_used_login_method` | HAY2010 (Better Auth) | Remembers the client's last sign-in method (Google, LinkedIn, Facebook or e-mail) to display it on the Espace client sign-in page | 30 days (Better Auth `lastLoginMethod` plugin default; same value as the staff preference row) |

**Retention consistency.** The retention table (§5) and policy state: the client
account is kept for the duration of the granted access and deleted at the end
of the relationship; linked-account OAuth tokens are deleted with the account;
sessions (including IP address and user agent) have an 8-hour absolute ceiling
and are deleted on sign-out or revocation; the last-used preference lasts 30
days; security logs 6 months. The code enforces the 8-hour session and the
30-day cookie default; contact deletion removes sessions and linked credential
accounts. **There is no automated purge job** for an account after the
relationship ends: deletion is an operator action (deactivate first, then
delete the contact or the organisation record as appropriate). Confirm who
performs the end-of-relationship deletion and the monthly check at enablement
(external-steps §7.3). No new processor, analytics tool or third-party script is
introduced by the Espace client; Odoo as data source and the existing hosting
remain inside the scope to be confirmed.

**Scope notes.** §3.1 of the legal decision now names the staff Better Auth
session and last-used-method cookies truthfully; those cookies were already
listed in the published privacy-policy table before #186 and no staff-auth code
changed — this only aligns the decision text with the policy. The code has one
shared `LAST_REVIEWED` date for both legal pages (§4.1); because the policy was
amended on 2026-12-23, the shared date moves to that date while the mentions
légales copy is re-read unchanged.

**No analytics or trackers.** The portal carries no analytics script, tag
manager, pixel, fingerprinting or consent banner; `tests/http/legal.test.ts`
continues to assert no banner, form, analytics signal or tracking cookie on the
legal pages, and the existing portal HTTP suites assert the portal's own
surface. No change to §2.4 (audience measurement stays `désactivée`).

## What is verified and what is still manual

- **Repository-side, verified by the checks recorded in the
  [evidence note](../security/evidence/2026-12-23-espace-client.md):** the
  served privacy policy contains the new subsection (including session IP
  address/user agent and linked-account OAuth tokens), the two cookie rows with
  names, issuer, purpose and lifetimes, the retention statement and the current
  review date; the mentions légales contain no client cookie row; the policy
  sets no CNDP receipt or authorization reference; the HTTP/CMS/unit suites and
  the production-build acceptance cover the enabled Odoo-source portal (against
  the loopback JSON-2 fake), the disabled default and the fail-closed
  configuration. This review does not make those results a legal approval.
- **Manual/external, not executed and not claimed:** HAY2010 owner + counsel /
  CNDP written confirmation of the processing, its legal basis, retention and
  filing route; any CNDP filing or receipt; the real-Odoo staging checklist
  (module, read-only bot user/ACLs, server-side URL, organisation-scoped
  dossiers, shared/non-revoked documents, exact bytes, 404/503, no leak);
  the Cloudflare rate-limit rule for `/api/client-auth/*`; the deployed
  publication of this policy; the operational deletion check; the provider
  callback test against real OAuth applications.
- **Before all of the above are closed:** `CLIENT_PORTAL_SOURCE` stays
  `disabled` in production (the committed default). Every `/espace-client`
  route and `/api/client-auth/*` call answers 404 with no client cookie and no
  public link; no real client identity, credential or document is admitted.

## Conclusion

The code-owned privacy policy and cookie table now disclose the Espace client
processing and the two client cookies with names, issuer, purpose and lifetime;
the legal decision records and CNDP plan state the same. The repository-side
review is complete for this copy. The **HAY2010/counsel/CNDP confirmation, the
real-Odoo staging verification and the Cloudflare rate-limit rule remain open
manual pre-enablement gates**; the portal is not enabled in production by this
change.
