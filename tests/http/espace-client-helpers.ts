import { expect } from "vitest"
import { parse } from "node-html-parser"

import {
  baseUrl,
  elementDeclarations,
  fetchText,
  getSetCookies,
  resolveCssVars,
  withoutEnvironmentBlocks,
} from "./helpers"

/**
 * Shared Espace client HTTP helpers (#185/#186/#223): the fixture and Odoo suites
 * sign in against the same separate client identity domain with the same
 * password and expect the same hardened session cookie.
 */
export const FIXTURE_PASSWORD = "Hay2010Client!2026"

export async function signInFixture(email: string): Promise<string> {
  const res = await fetch(`${baseUrl}/api/client-auth/sign-in/email`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password: FIXTURE_PASSWORD }),
  })
  expect(res.status, `client login for ${email} failed`).toBe(200)
  const header = getSetCookies(res.headers).find((cookie) =>
    cookie.startsWith("__Secure-hay2010-client.session_token=")
  )
  expect(header, `missing session cookie for ${email}`).toBeTruthy()
  return header!.split(";")[0]!
}

/**
 * Assert that a portal page's desktop table opts in to a sticky opaque header
 * inside a vertically/horizontally scrollable `70vh` container, and that its
 * mobile stacked list (`<ul>`) remains intact outside the table container.
 */
export async function expectStickyPortalTable(
  html: string,
  options: {
    label: string
    mobileListLabel: string
    expectedMobileItems: readonly string[]
  }
): Promise<void> {
  const { label, mobileListLabel, expectedMobileItems } = options
  const document = parse(html)

  const hrefs = document
    .querySelectorAll('link[rel="stylesheet"]')
    .map((link) => link.getAttribute("href"))
    .filter((href): href is string => Boolean(href))
  expect(
    hrefs.length,
    `${label}: document must reference at least one stylesheet`
  ).toBeGreaterThan(0)

  const chunks: string[] = []
  for (const href of hrefs) {
    const res = await fetchText(href)
    expect(res.status, `${label}: stylesheet ${href} must be served`).toBe(200)
    chunks.push(res.text)
  }
  const restCss = withoutEnvironmentBlocks(chunks.join("\n"))

  const containers = document.querySelectorAll(
    '[data-slot="table-container"][data-sticky-header="true"]'
  )
  expect(
    containers,
    `${label}: expected one sticky table container`
  ).toHaveLength(1)
  const container = containers[0]!
  const containerDecls = elementDeclarations(restCss, container)

  expect(
    resolveCssVars(restCss, containerDecls.get("max-height") ?? "", containerDecls),
    `${label}: sticky table container must cap height at 70vh`
  ).toBe("70vh")
  expect(
    containerDecls.get("overflow-x"),
    `${label}: sticky table container must allow horizontal scrolling`
  ).toBe("auto")
  expect(
    containerDecls.get("overflow-y"),
    `${label}: sticky table container must allow vertical scrolling`
  ).toBe("auto")

  const headers = container.querySelectorAll(
    'thead[data-slot="table-header"][data-sticky="true"]'
  )
  expect(
    headers,
    `${label}: expected one sticky table header inside container`
  ).toHaveLength(1)
  const header = headers[0]!
  const headerDecls = elementDeclarations(restCss, header)

  expect(
    headerDecls.get("position"),
    `${label}: sticky table header must use position: sticky`
  ).toBe("sticky")

  const resolvedTop = resolveCssVars(
    restCss,
    headerDecls.get("top") ?? "",
    headerDecls
  )
  expect(
    resolvedTop,
    `${label}: sticky table header must stick at top: 0`
  ).toMatch(/^(?:0(?:px)?|calc\(.*?\*\s*0\))$/u)

  const rawBg = headerDecls.get("background-color") ?? ""
  expect(
    rawBg,
    `${label}: sticky table header background must be opaque var(--color-paper), not translucent`
  ).toBe("var(--color-paper)")
  expect(
    rawBg,
    `${label}: sticky table header background must not use color-mix or alpha tint`
  ).not.toMatch(/color-mix|transparent|rgba|hsla|\//iu)

  const shadow = resolveCssVars(
    restCss,
    headerDecls.get("box-shadow") ?? "",
    headerDecls
  )
  const twShadow = resolveCssVars(
    restCss,
    headerDecls.get("--tw-shadow") ?? "",
    headerDecls
  )
  const borderBottomWidth = resolveCssVars(
    restCss,
    headerDecls.get("border-bottom-width") ?? "",
    headerDecls
  )
  const borderBottomColor = headerDecls.get("border-bottom-color") ?? ""
  const hasShadowHairline =
    /inset\s+0(?:px)?\s+-1px\s+0(?:px)?/u.test(shadow) ||
    /inset\s+0(?:px)?\s+-1px\s+0(?:px)?/u.test(twShadow)
  const hasBorderHairline =
    borderBottomWidth === "1px" &&
    borderBottomColor !== "" &&
    !/transparent/iu.test(borderBottomColor)
  expect(
    hasShadowHairline || hasBorderHairline,
    `${label}: sticky table header must carry a bottom hairline (got box-shadow=${shadow}, --tw-shadow=${twShadow}, border-bottom=${borderBottomWidth} ${borderBottomColor})`
  ).toBe(true)

  // Mobile stacked list remains intact outside the table container
  const mobileList = document.querySelector(
    `ul[aria-label="${mobileListLabel}"]`
  )
  expect(
    mobileList,
    `${label}: expected mobile stacked list ul[aria-label="${mobileListLabel}"]`
  ).not.toBeNull()
  expect(
    container.querySelector(`ul[aria-label="${mobileListLabel}"]`),
    `${label}: mobile stacked list must stay outside the desktop table container`
  ).toBeNull()
  const mobileText = mobileList!.text
  for (const item of expectedMobileItems) {
    expect(
      mobileText,
      `${label}: mobile stacked list must still render ${item}`
    ).toContain(item)
  }
}
