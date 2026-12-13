import { existsSync, readFileSync, readdirSync, statSync } from "node:fs"
import path from "node:path"

import type { RuntimeImportIndex } from "./audit-gate"

/**
 * Static-import scan for the dependency audit gate (#123).
 *
 * The gate must know whether a vulnerable package is reachable from the code
 * the application actually runs. This scanner reads the tracked source that
 * ships in the Next.js app — the route groups, the components, the Payload
 * schema and the request/proxy configuration — and records which bare package
 * specifiers each file imports. Transitive packages are deliberately not
 * resolved: a dependency of a dependency is not evidence that any shipped code
 * loads it, and pretending otherwise is what makes audit gates noisy.
 *
 * The scan is conservative in the other direction: comments and type-only
 * imports are counted, because a false "runtime-reachable" is safer than a
 * false "build-only". The reachability classification of a package therefore
 * comes from direct imports, and the finding prints the files that justified
 * it.
 *
 * `app/(payload)` and `components/admin` are the authenticated back office.
 * Their imports are recorded (`admin`) but do not make a package
 * runtime-reachable: no unauthenticated request can load the admin bundle, and
 * the contact form that would add a public input surface is deferred.
 */

/** Directories that ship in the running application, relative to the root. */
export const RUNTIME_SOURCE_DIRS = [
  "app",
  "lib",
  "components",
  "collections",
  "globals",
] as const

/** Root files that configure or serve the application. */
export const RUNTIME_SOURCE_FILES = [
  "payload.config.ts",
  "proxy.ts",
  "next.config.ts",
] as const

const SOURCE_FILE = /\.(?:ts|tsx|mts|cts|js|jsx|mjs|cjs)$/

/**
 * Extract the npm package name from an import specifier.
 * Relative paths, Node builtins, Next/TS path aliases and URL-like specifiers
 * are not packages, so they return `null`.
 */
export function extractPackageName(specifier: string): string | null {
  const value = specifier.trim()
  if (value === "") return null
  if (
    value.startsWith(".") ||
    value.startsWith("/") ||
    value.startsWith("@/") ||
    value.startsWith("node:") ||
    value.startsWith("#") ||
    value === "@payload-config"
  ) {
    return null
  }

  const parts = value.split("/")
  if (value.startsWith("@")) {
    return parts.length >= 2 && parts[1] !== "" ? `${parts[0]}/${parts[1]}` : null
  }
  return parts[0] === "" ? null : parts[0]
}

/**
 * Every import-like specifier in one source file: static `import`/`export …
 * from`, side-effect `import "x"`, literal dynamic `import("x")` and
 * `require("x")`. Regex rather than a parser keeps the gate dependency-free;
 * the patterns are line-based so a word in prose cannot span a file.
 */
export function extractSpecifiers(source: string): string[] {
  const patterns = [
    /\bfrom\s*["']([^"'\n]+)["']/g,
    /\bimport\s*\(\s*["']([^"'\n]+)["']\s*\)/g,
    /\bimport\s+["']([^"'\n]+)["']/g,
    /\brequire\s*\(\s*["']([^"'\n]+)["']\s*\)/g,
  ]

  const specifiers = new Set<string>()
  for (const pattern of patterns) {
    for (const match of source.matchAll(pattern)) {
      specifiers.add(match[1])
    }
  }
  return [...specifiers]
}

function listSourceFiles(rootDir: string, relativeDir: string): string[] {
  const absolute = path.join(rootDir, relativeDir)
  if (!existsSync(absolute)) return []

  const files: string[] = []
  for (const entry of readdirSync(absolute)) {
    const relative = path.posix.join(relativeDir.split(path.sep).join("/"), entry)
    const child = path.join(rootDir, relative)
    const stats = statSync(child)
    if (stats.isDirectory()) {
      if (entry === "node_modules" || entry === ".next") continue
      files.push(...listSourceFiles(rootDir, relative))
    } else if (SOURCE_FILE.test(entry)) {
      files.push(relative)
    }
  }
  return files
}

/** `app/(payload)` and `components/admin` are the authenticated admin bundle. */
export function isAdminSource(relativeFile: string): boolean {
  return (
    relativeFile.startsWith("app/(payload)/") ||
    relativeFile.startsWith("components/admin/")
  )
}

/**
 * Scan the runtime source tree and return the direct package imports, split by
 * whether the importing file is public/server code or the admin bundle.
 */
export function scanRuntimeImports(rootDir: string): RuntimeImportIndex {
  const files = [
    ...RUNTIME_SOURCE_DIRS.flatMap((dir) => listSourceFiles(rootDir, dir)),
    ...RUNTIME_SOURCE_FILES.filter((file) =>
      existsSync(path.join(rootDir, file))
    ),
  ].sort()

  const runtime: Record<string, Set<string>> = {}
  const admin: Record<string, Set<string>> = {}

  for (const file of files) {
    const source = readFileSync(path.join(rootDir, file), "utf8")
    const target = isAdminSource(file) ? admin : runtime
    for (const specifier of extractSpecifiers(source)) {
      const packageName = extractPackageName(specifier)
      if (packageName === null) continue
      ;(target[packageName] ??= new Set()).add(file)
    }
  }

  const toSorted = (map: Record<string, Set<string>>) =>
    Object.fromEntries(
      Object.entries(map)
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([packageName, sources]) => [packageName, [...sources].sort()])
    )

  return {
    runtime: toSorted(runtime),
    admin: toSorted(admin),
    files,
    packages: [
      ...new Set([...Object.keys(runtime), ...Object.keys(admin)]),
    ].sort(),
  }
}
