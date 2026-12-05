# Public R2 media, withdrawn by deletion

Status: accepted (2026-12-01).

Media lives in a **public** Cloudflare R2 bucket served through a Cloudflare
custom domain, not behind an authenticating route. Every image nonetheless
carries a rights state, and [ADR-0002](0002-referentiel-editorial-and-admin-evidence-governance.md)
makes that state the gate on publication: only an image whose rights are cleared
may illustrate a published page.

The two mechanisms did not line up. `disablePayloadAccessControl: true` hands
Payload's file route to the bucket and generates public URLs, so Payload's `read`
filter — which hides non-cleared records from anonymous callers — reaches the
**record** and never the **bytes**. Withdrawing an image (`rightsStatus: revoked`)
therefore hid it from every page while leaving the photograph readable at its CDN
URL to anyone who had the link. A comment in `collections/Media.ts` asserted the
opposite; it was true only on the local-disk fallback.

**Decision.** Keep the public bucket, and make withdrawal delete the objects. A
`beforeChange` hook purges the original and every generated size when
`rightsStatus` becomes `revoked`, and fails the save if the purge fails, so the
record can never claim to be withdrawn while its bytes are still served. Deleting
the record purges through the plugin's own `afterDelete`. Removing an image from a
page deletes nothing: the record and its file stay in the library.

## Considered options

- **Private bucket with expiring signed URLs.** Genuinely revocable by
  construction, and rejected on cost: every rendered page would need a signature,
  the objects become uncacheable at the edge, and `next/image` could no longer
  optimise them. For marketing photographs of a construction contractor, that is
  a large permanent tax against a threat the rights workflow already bounds.
- **Serve media through the Payload file route.** Would let the existing `read`
  filter gate the bytes, at the price of pushing every photograph through the
  application container and losing the CDN entirely.
- **A Worker in front of the bucket, resolving permissions per request.** Correct
  and more complex than the problem; it reintroduces a second runtime that the
  hosting decision explicitly avoided.

## Consequences

- **Withdrawal is irreversible.** The record survives with its evidence fields as
  the audit artefact, but re-clearing the image requires re-uploading the file.
  That is the intended meaning of withdrawing a rights claim.
- **Removing an image from a page is not a withdrawal.** The file stays, because
  the same upload may serve another page.
- **Object versioning would defeat the delete.** R2 exposes no versioning control
  surface (no API endpoint, no `wrangler r2` command) and none is used here. If it
  is ever enabled outside this codebase, prior versions would survive a
  withdrawal and this decision's guarantee would need revisiting. For the same
  reason no age-based lifecycle rule may be set on the media bucket: it would
  delete live photographs.
- **Caching is a Cloudflare rule, not a header.** Neither Payload nor
  `@payloadcms/storage-s3` sets `Cache-Control`, so edge caching is configured
  as a Cache Rule on the custom domain. A stable filename (Payload never
  overwrites one; a collision gets a `-1` suffix) keeps a URL's bytes unchanged
  while the object exists — but it does not make a later **deletion** visible.
  The rule therefore only becomes safe with a purge path; until then the media
  host must bypass the edge cache rather than receive a long TTL.
- **The site's image optimizer must not hold media either.** Next's image
  optimizer persists derived bytes under `.next/cache/images` and, when the
  upstream later 404s, still serves the stale entry and re-persists it
  (`server/response-cache` in 16.4.6). No application hook can evict that copy,
  so routing a photograph through `/_next/image` would leave it retrievable from
  this origin after its objects were deleted. Media is therefore rendered with
  `unoptimized` and the media host is not an allow-listed remote pattern: the
  optimizer refuses those URLs before it fetches, and the hero serves the stored
  1920 px derivative directly. The cost is deliberate — one full-bleed image
  loses per-viewport re-encoding in exchange for a withdrawal that reaches every
  copy this application controls. Re-enabling optimization for media requires a
  purge path that covers that derivative cache too.
- **The edge is not the bucket.** A Cache Rule can keep serving a photograph
  that was fetched before its object was deleted, until the edge entry expires
  or is purged. The origin deletion this ADR mandates is necessary but not
  sufficient for immediate global unreachability: the operator must purge the
  withdrawn URL (or the media host) when a withdrawal is processed, and the
  operations steps carry that as a dated observation. A future automatic purge
  would need a zone-scoped cache-purge token, which is deliberately not part of
  the application's storage credential.
  Observed on 2026-12-02: after revocation removed all four objects, the URL
  still answered `200` with `cf-cache-status: HIT` and the default
  `cache-control: max-age=14400`; the edge entry, not the bucket, held the
  bytes. The proposed 1-year Cache Rule is therefore withheld until a purge
  path exists, and `scripts/setup-r2.sh` now instructs a Bypass-cache rule.
