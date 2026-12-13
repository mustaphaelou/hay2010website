# Report-only CSP with a per-request nonce — evidence

Ticket [#108](https://github.com/mustaphaelou/hay2010website/issues/108) under
spec [#104](https://github.com/mustaphaelou/hay2010website/issues/104), branch
`ticket/108-headers-csp`. Observed on **2026-12-13** against a production build
(`next build` + `next start`, fixture scenario `p1`) on `127.0.0.1:3118`.

This note is the evidence path for acceptance criterion 4 — *a page with an
inline script that violates the policy still loads, and the violation is
reported*. It also records the header values a client receives and the
back-office decision. The automated assertions live in
`tests/http/security-headers.test.ts` and the staging boot in
`scripts/test-http.mjs`.

## What ships

- **Nonce.** One `crypto.randomUUID()` per request, base64-encoded
  (`Buffer.from(crypto.randomUUID()).toString("base64")`) — 122 random bits,
  unguessable and never reused. It is generated in `proxy.ts` before any
  response branch.
- **Header.** Every document response the proxy answers — public pages, the
  back office (`/admin`, `/admin/login`), the health endpoint, the 410 body,
  redirects and the gated 404 rewrite — carries
  `Content-Security-Policy-Report-Only` with the directives below. Static
  assets keep no document CSP.
- **Exposure.** The same nonce is set on the request as `x-nonce` (Next 16 CSP
  guide), so the enforced phase can read it with
  `headers().get("x-nonce")` without another request-pipeline change.
- **Enforced policy unchanged.** `Content-Security-Policy` stays exactly
  `frame-ancestors 'none'` (#107). Nothing is enforced by #108.

The served report-only value is exactly:

```text
default-src 'self'; script-src 'self' 'nonce-<nonce>' 'strict-dynamic'; style-src 'self' 'nonce-<nonce>'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'; img-src 'self' data: https://media.hay2010.eguidar.com; connect-src 'self'
```

## Evidence 1 — two consecutive requests carry different nonces

```text
$ curl -sI http://127.0.0.1:3118/   # request 1
content-security-policy: frame-ancestors 'none'
content-security-policy-report-only: default-src 'self'; script-src 'self' 'nonce-OGQyYTlmYTgtNDdmMy00ZmE0LWEzYTEtMTkyYTgwMTkyYmVl' 'strict-dynamic'; style-src 'self' 'nonce-OGQyYTlmYTgtNDdmMy00ZmE0LWEzYTEtMTkyYTgwMTkyYmVl'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'; img-src 'self' data: https://media.hay2010.eguidar.com; connect-src 'self'

$ curl -sI http://127.0.0.1:3118/   # request 2
content-security-policy: frame-ancestors 'none'
content-security-policy-report-only: default-src 'self'; script-src 'self' 'nonce-YWE0YWU4ODctNWRlNi00NDZmLWEyNzAtZTE1NzA1Yzk3YjY4' 'strict-dynamic'; style-src 'self' 'nonce-YWE0YWU4ODctNWRlNi00NDZmLWEyNzAtZTE1NzA1Yzk3YjY4'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'; img-src 'self' data: https://media.hay2010.eguidar.com; connect-src 'self'
```

Both nonce occurrences match inside one response (`script-src` and
`style-src`), and the second request's nonce differs.

## Evidence 2 — the back office receives the same policy

```text
$ curl -sI http://127.0.0.1:3118/admin/login
HTTP/1.1 500 Internal Server Error
X-Robots-Tag: noindex, nofollow
content-security-policy: frame-ancestors 'none'
content-security-policy-report-only: default-src 'self'; script-src 'self' 'nonce-OWY4MTI0NmItODA2NS00YjMzLTgwMmMtOTU1ZDZlYTUwMGIy' 'strict-dynamic'; style-src 'self' 'nonce-OWY4MTI0NmItODA2NS00YjMzLTgwMmMtOTU1ZDZlYTUwMGIy'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'; img-src 'self' data: https://media.hay2010.eguidar.com; connect-src 'self'
```

The `500` is pre-existing in the fixture posture: the embedded Payload admin
needs a database and the HTTP harness runs without one. The header contract is
still the observable fact, and the HTTP suite asserts it on `/admin/login` in
every scenario. The CMS acceptance suite is where the admin renders against a
real database. The `X-Robots-Tag` on that response is the framework's own
error-page directive, not the staging noindex: this server ran with
`SITE_ENV=production`, and `/` and the 404 document carry no `X-Robots-Tag`.

## Evidence 3 — an inline script violates the policy and the page still loads

No test route was added. The home page already serves inline scripts (the
JSON-LD block and the Next.js flight/bootstrap scripts); under this policy
they have no matching nonce, so Chrome reports them without blocking them.

Command (from the repository, with the production server above running):

```bash
node /tmp/hay2010-csp-observe.mjs
```

The one-off script:

```js
import { chromium } from "playwright-core"

const baseUrl = process.env.CSP_OBSERVE_URL ?? "http://127.0.0.1:3118"
const path = process.env.CSP_OBSERVE_PATH ?? "/"

const browser = await chromium.launch({ channel: "chrome", headless: true })
const context = await browser.newContext()
const page = await context.newPage()

await page.addInitScript(() => {
  window.__cspViolations = []
  document.addEventListener("securitypolicyviolation", (event) => {
    window.__cspViolations.push({
      disposition: event.disposition,
      directive: event.violatedDirective,
      effectiveDirective: event.effectiveDirective,
      blockedURI: event.blockedURI,
      sourceFile: event.sourceFile,
      sample: event.sample,
    })
  })
})

const consoleMessages = []
page.on("console", (message) => {
  const text = message.text()
  if (/content security policy|refused to|report-only/i.test(text))
    consoleMessages.push(`${message.type()}: ${text}`)
})
const pageErrors = []
page.on("pageerror", (error) => pageErrors.push(String(error)))

const response = await page.goto(`${baseUrl}${path}`, {
  waitUntil: "networkidle",
})
await page.waitForTimeout(500)

const observed = await page.evaluate(() => ({
  title: document.title,
  h1: document.querySelector("h1")?.textContent?.replace(/\s+/g, " ").trim(),
  inlineScripts: [...document.querySelectorAll("script:not([src])")].map(
    (script) => ({
      type: script.type || "text/javascript",
      nonce: script.getAttribute("nonce"),
      bytes: script.textContent.length,
    })
  ),
  violations: window.__cspViolations,
}))

await browser.close()
console.log(
  JSON.stringify(
    {
      url: `${baseUrl}${path}`,
      status: response.status(),
      reportOnlyPolicy:
        response.headers()["content-security-policy-report-only"],
      ...observed,
      consoleMessages,
      pageErrors,
    },
    null,
    2
  )
)
```

Notes on reproduction:

- `playwright-core` ships with the repository, but it is not a browser. The
  script uses `channel: "chrome"` against the installed Google Chrome; there is
  no Playwright browser download in this repository.
- A script under `/tmp` cannot resolve a bare `playwright-core` import, so the
  run used the absolute path
  `import { chromium } from "/…/node_modules/playwright-core/index.mjs"`.
  Save the file inside the repository (then delete it) to keep the bare
  import.
- `securitypolicyviolation` must be registered from `page.addInitScript` so it
  is listening before the document parses its first script.

Observed result (summarised from the JSON output):

```json
{
  "url": "http://127.0.0.1:3118/",
  "status": 200,
  "title": "HAY2010 — Éclairage public et électrification à Rabat",
  "h1": "Éclairage public et électrification à Rabat",
  "violationCount": 40,
  "violationsByKind": {
    "inline script": 27,
    "external script": 10,
    "inline style attribute": 3
  },
  "dispositions": { "report": 40 },
  "pageErrors": []
}
```

The page rendered its title and `h1`, the response was `200`, and no page
error was raised. Every event carried `disposition: "report"`, never
`"enforce"`.

A representative inline-script event:

```json
{
  "disposition": "report",
  "directive": "script-src-elem",
  "effectiveDirective": "script-src-elem",
  "blockedURI": "inline",
  "sourceFile": "http://127.0.0.1:3118/",
  "sample": ""
}
```

and the matching Chrome console message:

```text
Executing inline script violates the following Content Security Policy directive
'script-src 'self' 'nonce-Zjc2NTVhZDktZjY0My00ODBiLWEwMGUtZmE0ODQzY2NlMTQ2' 'strict-dynamic''.
Either the 'unsafe-inline' keyword, a hash ('sha256-Byzj+DKaqnc18VL/JULdsMD4di5sMYdmUN/WD5OVTIs='),
or a nonce ('nonce-...') is required to enable inline execution.
The policy is report-only, so the violation has been logged but no further action has been taken.
```

## What the observation means for enforcement

The report-only window is doing its job: the policy is stricter than the
current document. Two findings must be resolved deliberately before the
enforced phase (a later ticket, not #108):

1. **`'strict-dynamic'` disables `'self'` for script elements** (CSP3). Every
   Next.js chunk currently has no nonce, so it is reported too (10 external
   events) in addition to the 27 inline events. Next.js only stamps nonces on
   its scripts when it can parse a CSP header from the **request**; during
   enforcement the pipeline must set the policy on the request (as the Next 16
   guide does) or adopt hashes. The `x-nonce` header is already exposed for
   that phase, but the request header is what makes Next apply it
   automatically.
2. **Inline style attributes cannot carry a nonce.** The three
   `style-src-attr` events come from React `style` props in the public
   document. Before enforcement, either move those declarations to classes or
   add a documented `style-src-attr 'unsafe-inline'` exception to the enforced
   policy; the report-only value in #108 stays exact.

## Back-office exception

**The same policy is used for the back office; no looser directive is added
in #108.** Payload's admin UI is a client-rendered bundle that relies on
inline styles and runtime DOM insertion, so under this report-only policy it
would generate reports of the same kinds (and more) without being blocked —
which is precisely why the phase is report-only.

The `/admin/login` document is asserted in the HTTP suite in the fixture
posture. A browser observation of the authenticated admin needs the CMS
database and belongs to the enforcement-phase check. Before switching the
header to enforced, the back-office exception must be decided and written
down: either let Next stamp nonces on its scripts and verify Payload's bundle
under them, or record the specific looser directives it needs (most likely
`style-src-attr 'unsafe-inline'`, and possibly `'unsafe-inline'` for styles
if the admin's CSS-in-JS cannot be nonced). Nothing is loosened today.

## Automated checks backing this note

```bash
TEST_HTTP_BASE_URL=http://127.0.0.1:3118 TEST_HTTP_PORT=3118 \
  TEST_HTTP_SCENARIO=p1 npx vitest run tests/http/security-headers.test.ts
# 7 passed

TEST_HTTP_PORT=3118 npm test
# one build, then all six fixture scenarios (24 test files: 417 passed / 1
# skipped, or 399 passed / 19 skipped for the gates-closed scenario), then
# origin switching, the runtime CMS fail-closed boot and the staging header
# boot:
# [http-test] all 6 scenario group(s) passed from one build:
#   p1, p2, p3, p1-gates-closed, p1-recrutement, p1-hero-image

npx vitest run tests/architecture.test.ts
# 73 passed
```

Port note: ticket #108 is assigned `3108`, but that port was held for the
whole session by an unrelated `next start` from `.worktrees/integration`
(PID 89875). The harness only needs a free port, so the same command ran on
`3118`; no test value depends on the port.

The suite asserts: the exact directive set on `/`, a Rubrique, the Contact
Rubrique, a Page utilitaire, `/api/health` and `/admin/login`; a valid nonce
format; two requests with different nonces; the enforced header still exactly
`frame-ancestors 'none'`; and no document CSP on a static asset. The staging
boot additionally checks the report-only nonce is unique per request while the
staging `X-Robots-Tag` stays additive.
