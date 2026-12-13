#!/usr/bin/env node
/**
 * Decide whether a Dependabot pull request may auto-merge (#121).
 *
 * Only two classes are eligible:
 *   - a GitHub Actions update (every changed path is under `.github/workflows/`
 *     or `.github/actions/`);
 *   - an npm update where every changed dependency is a `devDependency`.
 *
 * Production dependencies, Payload and Next/React stay manual. A Payload or
 * Next/React change is never eligible even if the dependency also appears under
 * `devDependencies`.
 *
 * The inputs are files, not GitHub state, so the decision is unit-tested:
 *   --files          newline-separated changed paths
 *   --base-package   package.json at the merge base (optional)
 *   --head-package   package.json at the pull-request head
 *
 * Output: `eligible=true|false` plus a reason. The workflow reads the output and
 * runs `gh pr merge --auto --squash` only when eligible.
 */
import { readFileSync } from "node:fs"

const MANUAL_PACKAGES = new Set([
  "payload",
  "next",
  "react",
  "react-dom",
  "eslint-config-next",
])

const DEPENDENCY_SECTIONS = [
  "dependencies",
  "devDependencies",
  "optionalDependencies",
  "peerDependencies",
]

function readPackage(file) {
  if (!file) return null
  try {
    return JSON.parse(readFileSync(file, "utf8"))
  } catch {
    return null
  }
}

function changedDependencies(base, head) {
  const changed = new Set()
  for (const section of DEPENDENCY_SECTIONS) {
    const before = base?.[section] ?? {}
    const after = head?.[section] ?? {}
    for (const name of new Set([...Object.keys(before), ...Object.keys(after)])) {
      if (before[name] !== after[name]) changed.add(name)
    }
  }
  return [...changed].sort()
}

function isManual(name) {
  return (
    MANUAL_PACKAGES.has(name) ||
    name.startsWith("@payloadcms/") ||
    name === "payload" ||
    name.startsWith("@next/")
  )
}

function main(argv) {
  let filesPath = null
  let basePath = null
  let headPath = null
  for (let index = 0; index < argv.length; index += 1) {
    if (argv[index] === "--files") filesPath = argv[++index]
    else if (argv[index] === "--base-package") basePath = argv[++index]
    else if (argv[index] === "--head-package") headPath = argv[++index]
    else {
      console.error(`::error::unknown argument ${argv[index]}`)
      return 2
    }
  }
  if (!filesPath || !headPath) {
    console.error("::error::--files and --head-package are required")
    return 2
  }

  const files = readFileSync(filesPath, "utf8")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)

  if (files.length === 0) {
    console.log("eligible=false")
    console.log("reason=the pull request changes no file")
    return 0
  }

  const actionsOnly = files.every((file) =>
    /^\.github\/(?:workflows|actions)\//.test(file)
  )
  if (actionsOnly) {
    console.log("eligible=true")
    console.log("reason=GitHub Actions update")
    return 0
  }

  const base = readPackage(basePath)
  const head = readPackage(headPath)
  if (base === null || head === null) {
    console.log("eligible=false")
    console.log("reason=package.json could not be read for classification")
    return 0
  }

  const changed = changedDependencies(base, head)
  if (changed.length === 0) {
    console.log("eligible=false")
    console.log("reason=no package.json dependency change")
    return 0
  }

  const manual = changed.filter(isManual)
  if (manual.length > 0) {
    console.log("eligible=false")
    console.log(`reason=manual dependency: ${manual.join(", ")}`)
    return 0
  }

  const headDev = head.devDependencies ?? {}
  const headProd = head.dependencies ?? {}
  const nonDev = changed.filter(
    (name) => !(name in headDev) || name in headProd
  )
  if (nonDev.length > 0) {
    console.log("eligible=false")
    console.log(`reason=production dependency: ${nonDev.join(", ")}`)
    return 0
  }

  console.log("eligible=true")
  console.log(`reason=development dependencies: ${changed.join(", ")}`)
  return 0
}

process.exitCode = main(process.argv.slice(2))
