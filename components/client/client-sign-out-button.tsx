"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { HugeiconsIcon } from "@hugeicons/react"
import { Logout01Icon } from "@hugeicons/core-free-icons"

import { Button } from "@/components/ui/button"
import { CLIENT_AUTH_BASE_PATH } from "@/lib/auth/client-policy"

export function ClientSignOutButton() {
  const router = useRouter()
  const [pending, setPending] = useState(false)

  async function handleSignOut() {
    if (pending) return
    setPending(true)
    try {
      await fetch(`${CLIENT_AUTH_BASE_PATH}/sign-out`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      })
    } catch {
      // Navigate back to sign-in regardless; server check is authoritative.
    }
    router.push("/espace-client/connexion")
    router.refresh()
    setPending(false)
  }

  return (
    <Button
      type="button"
      variant="secondary"
      size="sm"
      disabled={pending}
      onClick={() => void handleSignOut()}
    >
      <HugeiconsIcon icon={Logout01Icon} strokeWidth={1.75} className="size-4" />
      {pending ? "Déconnexion…" : "Se déconnecter"}
    </Button>
  )
}
