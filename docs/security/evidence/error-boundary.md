# Error boundary and structured logging — observed behaviour (#110)

Date: 2026-12-13
Ticket: #110 — Give server errors a page and a log line
Parent spec: #104 — Security and code health

This note records the one deliberate forced-error observation the spec requires
for the error boundary and the structured log line. The HTTP suite keeps the 404
path automatic; forcing a server error is a manual, staging-style check because
the repository must not ship a public route that throws on purpose.

## What was observed

A temporary `throw` was added to the existing `/a-propos` page (no new route and
no API surface), the production build was served locally, the page was requested
and the served response and server stderr were captured. The temporary throw was
then reverted; **it is not part of the branch**.

The thrown error carried marked sensitive values, so the observation can prove
they do not reach the document or the structured line:

```
password=s3cr3t-database-password email=victime@example.com
authorization=Bearer eyJhbGciOiJIUzI1NiJ9.c2VjcmV0LXRva2Vu
```

The class name was `ForcedServerError`, so the reported error class is
distinguishable from a generic `Error`.

## Commands

The local worktree's `node_modules` is a symlink to the main checkout. Next 16's
default Turbopack refuses to resolve packages outside the inferred project root
in that layout, so the local build selected webpack explicitly (`--webpack`);
this is a worktree-only constraint, not an application change. CI and the
integration checkout, which have a real `node_modules`, use the default
bundler.

```bash
# 1. Production build with the temporary throw in place.
NEXT_TELEMETRY_DISABLED=1 IS_WEBPACK_TEST=1 CONTENT_SOURCE=fixture \
CONTENT_SCENARIO=p1 DATABASE_URL= PAYLOAD_SECRET= \
NEXT_PUBLIC_SERVER_URL=https://hay2010.ma \
node node_modules/next/dist/bin/next build --webpack

# 2. Serve that build and capture stderr separately.
NEXT_TELEMETRY_DISABLED=1 IS_WEBPACK_TEST=1 CONTENT_SOURCE=fixture \
CONTENT_SCENARIO=p1 DATABASE_URL= PAYLOAD_SECRET= \
NEXT_PUBLIC_SERVER_URL=https://hay2010.ma \
node node_modules/next/dist/bin/next start -p 3110 -H 127.0.0.1 \
  > /tmp/t110-server.out 2> /tmp/t110-server.log

# 3. Request the forced-error page.
curl -sS -D /tmp/t110-error-headers.txt -o /tmp/t110-error-body.html \
  -w 'STATUS:%{http_code}\n' http://127.0.0.1:3110/a-propos
```

The page was also loaded in headless Google Chrome at 1280 × 900 so the client
error boundary was allowed to hydrate and render.

## Result — error page

- Response status: **500** (`HTTP/1.1 500 Internal Server Error`).
- Content type: `text/html; charset=utf-8`.
- Cache-Control: `private, no-cache, no-store, max-age=0, must-revalidate`.
- The response body is the framework's error document
  (`<html id="__next_error__">`): error boundaries are Client Components, so the
  French error body is rendered after hydration, not in the first HTML bytes.
- Sensitive strings in the served body: **0** occurrences of the secret, email,
  token, `ForcedServerError` or the thrown message.
- No stack trace appears in the served document.
- Rendered in Chrome:

  - title: `Une erreur est survenue — HAY2010`
  - `h1`: `Une erreur est survenue`
  - copy: `Le site n’a pas pu afficher cette page. Réessayez dans un instant ou
    revenez à l’accueil.`
  - controls: `Réessayer` (`<button>`) and `Retour à l’accueil` (link rendered as
    a button, same `Button` primitive as the 404 recovery links)
  - header and footer remain: the page error was caught by
    `app/(frontend)/error.tsx`, so the site layout is preserved
  - sensitive strings in the rendered DOM: **none**

`app/global-error.tsx` owns the document-level fallback when a root layout
itself fails (the app has no `app/layout.tsx`). It is built as the
`_global-error` route; it deliberately does not reuse the CMS-reading header
and footer, because the page must render when that read is what failed. It
reuses the static `SkipLink`, `SiteLogo` and shared `ErrorContent` instead.

## Result — structured log line

The server stderr contains one line per handled failure, for example:

```json
{"route":"/a-propos","status":500,"errorClass":"ForcedServerError"}
```

- `jq -e .` parses the line as JSON.
- The line contains `route`, `status` (500) and `errorClass` only.
- The line contains **no** secret, email address, token, thrown message or
  `message` field (`0` occurrences of each in the JSON extraction).
- One forced request produced one line; repeated requests produced one line
  each, never a multi-line or partial record.

Next's own server diagnostic also writes the thrown value to stderr in a local
`next start` process (the `⨯ Error [ForcedServerError] …` block). That is the
framework's default error logger, not this ticket's structured logger; the
application logger never reads `error.message`, the stack, request headers,
query, cookies or body. Suppressing the framework's diagnostic is out of scope
for #110 and would hide framework-level diagnostics.

## 404 is unchanged

On the same build and server:

```bash
curl -sS -o /tmp/t110-404-body.html -w 'STATUS:%{http_code}\n' \
  http://127.0.0.1:3110/route-inconnue
```

- Status: **404**
- Title: `Page introuvable — HAY2010`
- `Page introuvable` copy present; the `tests/http/not-found.test.ts` suite is
  unchanged.

## Automated gate on the merged tree

The full HTTP acceptance suite ran from one production build on the merged
tree:

```bash
IS_WEBPACK_TEST=1 TEST_HTTP_PORT=3110 npm test
```

Result: 24 test files, **398 passed, 1 skipped**, across all six fixture
scenarios, the two runtime-origin boots and the CMS fail-closed boot.
`tests/error-logging.test.ts` passed in every scenario; the seven
`tests/http/not-found.test.ts` assertions also passed in every scenario.

## Limits

- This is the local one-off the spec asks for, not a staging deployment. The
  same request should be repeated once on staging, because the staging proxy,
  Cloudflare and the reverse proxy are not reproduced locally.
- The structured line is the application's record. It is emitted by
  `instrumentation.ts` → `lib/observability/request-error-log.ts`; the unit seam
  is `tests/error-logging.test.ts`, which captures stderr and asserts the line
  parses as JSON and carries no sensitive string.
- No public test route, API surface or CMS change was added.
