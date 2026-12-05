#!/usr/bin/env node
/**
 * A tiny, in-memory S3 server for the CMS verification suite (`npm run test:cms`).
 *
 * Why this exists: the production media path is *object storage*, and the
 * behaviour the ticket must prove — every uploaded object (the original and
 * each generated size) lands in the bucket, and withdrawing an image deletes
 * every one of them — is invisible under the local-disk fallback. Mocking the
 * purge function would prove only that our code called itself. This server
 * speaks enough of the S3 wire protocol for the real `@payloadcms/storage-s3`
 * adapter, so the CMS suite exercises put/head/get/delete/list against bytes
 * that really leave and really disappear.
 *
 * Scope, deliberately narrow:
 * - it implements only what the adapter and the assertions use: PutObject,
 *   HeadObject, GetObject, DeleteObject and ListObjectsV2;
 * - signatures are ignored (the bucket is ephemeral and bound to loopback);
 * - it is started by `scripts/test-cms.mjs` on 127.0.0.1 only and is never part
 *   of the application or any deployed artifact.
 *
 * The `/__test/*` routes are the assertions' window into the store. They are
 * not S3: no client in the application can call them by accident because the
 * application only ever receives the S3 endpoint and object keys.
 */
import { createHash } from "node:crypto"
import { fileURLToPath } from "node:url"
import { createServer } from "node:http"
import path from "node:path"

const XML_HEADERS = { "Content-Type": "application/xml" }

/** S3 escapes the five XML entities in keys, prefixes and messages. */
function xml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;")
}

/** An S3-style XML error, the shape the AWS SDK turns into a named exception. */
function sendS3Error(res, status, code, message, extraHeaders = {}) {
  const body = `<?xml version="1.0" encoding="UTF-8"?>
<Error><Code>${xml(code)}</Code><Message>${xml(message)}</Message></Error>`
  res.writeHead(status, { ...XML_HEADERS, "Content-Length": Buffer.byteLength(body), ...extraHeaders })
  res.end(body)
}

/** Read a request body to a Buffer. */
function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    req.on("data", (chunk) => chunks.push(chunk))
    req.on("end", () => resolve(Buffer.concat(chunks)))
    req.on("error", reject)
  })
}

/**
 * Node's HTTP parser removes the outer chunked framing, but an AWS SDK signing
 * middleware can add a second, S3-specific `aws-chunked` framing with a
 * signature per chunk. Undo it when the header says so; otherwise the bytes
 * are returned untouched.
 */
function decodeAwsChunked(buffer) {
  const chunks = []
  let offset = 0
  while (offset < buffer.length) {
    const lineEnd = buffer.indexOf("\r\n", offset)
    if (lineEnd === -1) break
    const header = buffer.subarray(offset, lineEnd).toString("ascii")
    const size = Number.parseInt(header.split(";")[0], 16)
    if (!Number.isFinite(size)) break
    offset = lineEnd + 2
    if (size === 0) break
    chunks.push(buffer.subarray(offset, offset + size))
    offset += size + 2
  }
  return Buffer.concat(chunks)
}

function bodyBytes(req, raw) {
  const encoding = String(req.headers["content-encoding"] ?? "")
  return encoding.includes("aws-chunked") ? decodeAwsChunked(raw) : raw
}

function etagFor(body) {
  return `"${createHash("md5").update(body).digest("hex")}"`
}

function listXml(bucket, prefix, objects) {
  const contents = [...objects.entries()]
    .filter(([key]) => key.startsWith(prefix))
    .sort(([left], [right]) => left.localeCompare(right))
    .map(
      ([key, object]) => `<Contents>
<Key>${xml(key)}</Key>
<LastModified>${new Date(object.lastModified).toISOString()}</LastModified>
<ETag>${xml(object.etag)}</ETag>
<Size>${object.body.length}</Size>
<StorageClass>STANDARD</StorageClass>
</Contents>`
    )
    .join("\n")

  return `<?xml version="1.0" encoding="UTF-8"?>
<ListBucketResult xmlns="http://s3.amazonaws.com/doc/2006-03-01/">
<Name>${xml(bucket)}</Name>
<Prefix>${xml(prefix)}</Prefix>
<KeyCount>${contents ? contents.split("<Contents>").length - 1 : 0}</KeyCount>
<MaxKeys>1000</MaxKeys>
<IsTruncated>false</IsTruncated>
${contents}
</ListBucketResult>`
}

/**
 * Start the server.
 *
 * @param {{ host?: string, port?: number }} [options]
 * @returns {Promise<{ url: string, port: number, close: () => Promise<void>, reset: () => void }>}
 */
export async function startS3TestServer(options = {}) {
  const host = options.host ?? "127.0.0.1"
  const port = options.port ?? 0

  /** @type {Map<string, Map<string, { body: Buffer, contentType: string, etag: string, lastModified: number }>>} */
  const buckets = new Map()

  /** The next operation of a given kind should fail, to prove failure reporting. */
  /** @type {Map<string, number>} */
  const failNext = new Map()

  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? "/", `http://${host}`)
      const pathname = decodeURIComponent(url.pathname)
      const parts = pathname.split("/").filter(Boolean)
      const bucket = parts[0]

      // ── Test control surface ───────────────────────────────────────────
      if (pathname === "/__test/health") {
        res.writeHead(200, { "Content-Type": "application/json" })
        res.end(JSON.stringify({ ok: true }))
        return
      }

      if (pathname === "/__test/objects" && req.method === "GET") {
        const requestedBucket = url.searchParams.get("bucket") ?? ""
        const prefix = url.searchParams.get("prefix") ?? ""
        const objects = buckets.get(requestedBucket) ?? new Map()
        const list = [...objects.entries()]
          .filter(([key]) => key.startsWith(prefix))
          .sort(([left], [right]) => left.localeCompare(right))
          .map(([key, object]) => ({
            key,
            size: object.body.length,
            contentType: object.contentType,
            etag: object.etag,
          }))
        res.writeHead(200, { "Content-Type": "application/json" })
        res.end(JSON.stringify({ bucket: requestedBucket, prefix, objects: list }))
        return
      }

      if (pathname === "/__test/reset" && req.method === "POST") {
        buckets.clear()
        failNext.clear()
        res.writeHead(204)
        res.end()
        return
      }

      // Drop pending injected failures without touching the stored objects. The
      // AWS SDK's retry budget is timing-dependent, so a test that injects more
      // failures than the client happens to consume must be able to clear the
      // remainder before asserting on the next (real) operation.
      if (pathname === "/__test/fail-clear" && req.method === "POST") {
        failNext.clear()
        res.writeHead(204)
        res.end()
        return
      }

      if (pathname === "/__test/fail-next" && req.method === "POST") {
        const operation = url.searchParams.get("operation") ?? ""
        if (!operation) {
          res.writeHead(400, { "Content-Type": "application/json" })
          res.end(JSON.stringify({ error: "operation is required" }))
          return
        }
        // The AWS SDK retries a 5xx a few times, so a single injected failure
        // would be consumed by the retry and the save would succeed. Callers
        // ask for enough failures to exhaust the client's retry budget.
        const count = Math.max(1, Number(url.searchParams.get("count") ?? "1"))
        failNext.set(operation, (failNext.get(operation) ?? 0) + count)
        res.writeHead(204)
        res.end()
        return
      }

      // ── S3 surface ─────────────────────────────────────────────────────
      if (!bucket) {
        sendS3Error(res, 400, "InvalidRequest", "a bucket is required")
        return
      }

      const operation =
        req.method === "PUT"
          ? "put"
          : req.method === "DELETE"
            ? "delete"
            : req.method === "GET"
              ? "get"
              : req.method === "HEAD"
                ? "head"
                : "unknown"

      if (process.env.S3_TEST_DEBUG === "1") {
        console.error(
          `[s3-test] ${req.method} ${url.pathname}${url.search} op=${operation} pending=${failNext.get(operation) ?? 0}`
        )
      }

      if ((failNext.get(operation) ?? 0) > 0) {
        failNext.set(operation, (failNext.get(operation) ?? 1) - 1)
        sendS3Error(res, 500, "InternalError", `injected ${operation} failure`)
        return
      }

      // Bucket-level requests: listing and multi-delete.
      if (parts.length === 1) {
        if (req.method === "GET") {
          const prefix = url.searchParams.get("prefix") ?? ""
          const body = listXml(bucket, prefix, buckets.get(bucket) ?? new Map())
          res.writeHead(200, { ...XML_HEADERS, "Content-Length": Buffer.byteLength(body) })
          res.end(body)
          return
        }

        if (req.method === "POST" && url.searchParams.has("delete")) {
          const raw = await readBody(req)
          const objects = buckets.get(bucket) ?? new Map()
          const keys = [...raw.toString("utf8").matchAll(/<Key>([\s\S]*?)<\/Key>/g)].map(
            (match) =>
              match[1]
                .replaceAll("&lt;", "<")
                .replaceAll("&gt;", ">")
                .replaceAll("&quot;", '"')
                .replaceAll("&apos;", "'")
                .replaceAll("&amp;", "&")
          )
          for (const key of keys) objects.delete(key)
          const body = `<?xml version="1.0" encoding="UTF-8"?>
<DeleteResult xmlns="http://s3.amazonaws.com/doc/2006-03-01/">${keys
            .map((key) => `<Deleted><Key>${xml(key)}</Key></Deleted>`)
            .join("")}</DeleteResult>`
          res.writeHead(200, { ...XML_HEADERS, "Content-Length": Buffer.byteLength(body) })
          res.end(body)
          return
        }

        sendS3Error(res, 405, "MethodNotAllowed", `${req.method} is not supported here`)
        return
      }

      const key = parts.slice(1).join("/")
      if (!key) {
        sendS3Error(res, 400, "InvalidRequest", "an object key is required")
        return
      }

      if (req.method === "PUT") {
        const objects = buckets.get(bucket) ?? new Map()
        buckets.set(bucket, objects)
        const body = bodyBytes(req, await readBody(req))
        const etag = etagFor(body)
        objects.set(key, {
          body,
          contentType: String(req.headers["content-type"] ?? "application/octet-stream"),
          etag,
          lastModified: Date.now(),
        })
        res.writeHead(200, { ETag: etag, "x-amz-request-id": "s3-test-server" })
        res.end()
        return
      }

      if (req.method === "DELETE") {
        buckets.get(bucket)?.delete(key)
        // S3 DeleteObject is idempotent: deleting a missing key succeeds.
        res.writeHead(204, { "x-amz-request-id": "s3-test-server" })
        res.end()
        return
      }

      const object = buckets.get(bucket)?.get(key)

      if (req.method === "HEAD") {
        if (!object) {
          res.writeHead(404, { "x-amz-request-id": "s3-test-server" })
          res.end()
          return
        }
        res.writeHead(200, {
          "Content-Length": object.body.length,
          "Content-Type": object.contentType,
          ETag: object.etag,
          "x-amz-request-id": "s3-test-server",
        })
        res.end()
        return
      }

      if (req.method === "GET") {
        if (!object) {
          sendS3Error(res, 404, "NoSuchKey", `The specified key does not exist: ${key}`)
          return
        }
        res.writeHead(200, {
          "Content-Length": object.body.length,
          "Content-Type": object.contentType,
          ETag: object.etag,
          "x-amz-request-id": "s3-test-server",
        })
        res.end(object.body)
        return
      }

      sendS3Error(res, 405, "MethodNotAllowed", `${req.method} is not supported`)
    } catch (error) {
      sendS3Error(res, 500, "InternalError", error instanceof Error ? error.message : String(error))
    }
  })

  await new Promise((resolve, reject) => {
    server.once("error", reject)
    server.listen(port, host, resolve)
  })

  const address = server.address()
  const actualPort = typeof address === "object" && address ? address.port : port

  return {
    url: `http://${host}:${actualPort}`,
    port: actualPort,
    reset: () => {
      buckets.clear()
      failNext.clear()
    },
    close: () =>
      new Promise((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()))
      }),
  }
}

/**
 * Standalone mode: `node scripts/s3-test-server.mjs`.
 *
 * `scripts/test-cms.mjs` must run this as a **separate process**: its own
 * orchestration uses `spawnSync` for migrations and the seed, which blocks the
 * parent's event loop. An in-process server would stop answering S3 requests
 * exactly while the seed is uploading.
 */
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const host = process.env.S3_TEST_HOST ?? "127.0.0.1"
  const port = Number(process.env.S3_TEST_PORT ?? "0")
  const server = await startS3TestServer({ host, port })
  console.log(`[s3-test] listening on ${server.url}`)

  const shutdown = async () => {
    await server.close()
    process.exit(0)
  }
  process.on("SIGTERM", shutdown)
  process.on("SIGINT", shutdown)
}
