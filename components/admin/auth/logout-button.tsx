"use client"

/**
 * Admin sign-out button for Better Auth sessions (French label).
 *
 * Ends the Better Auth session and returns to the login page. Payload's own
 * JWT cookie is cleared by the plugin's sign-out round-trip when present.
 */
import { useState } from "react"
import { useRouter } from "next/navigation"
import { useConfig } from "@payloadcms/ui"

export function LogoutButton() {
  const router = useRouter()
  const [pending, setPending] = useState(false)
  const {
    config: {
      routes: { admin: adminRoute, api: apiRoute },
    },
  } = useConfig()

  async function handleSignOut() {
    if (pending) return
    setPending(true)
    try {
      await fetch(`${apiRoute}/auth/sign-out`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      })
    } catch {
      // Navigate anyway: the login view's session check shows the real state.
    }
    router.push(`${adminRoute}/login`)
    router.refresh()
    setPending(false)
  }

  return (
    <button
      type="button"
      className="nav__link"
      onClick={() => void handleSignOut()}
      disabled={pending}
      style={{
        background: "none",
        border: "none",
        cursor: pending ? "not-allowed" : "pointer",
        opacity: pending ? 0.7 : 1,
        width: "100%",
        textAlign: "left",
        padding: 0,
      }}
    >
      <span className="nav__link-label">
        {pending ? "Déconnexion…" : "Déconnexion"}
      </span>
    </button>
  )
}

export default LogoutButton
