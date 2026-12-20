import { cookies } from "next/headers"
import { notFound, redirect } from "next/navigation"

import { ClientShell } from "@/components/client/client-shell"
import { ClientSignInForm } from "@/components/client/client-sign-in-form"
import {
  CLIENT_LAST_LOGIN_COOKIE,
  CLIENT_SOCIAL_PROVIDER_IDS,
  type ClientSocialProviderId,
} from "@/lib/auth/client-policy"
import { getClientSession } from "@/lib/auth/client-session"
import { inspectRuntimeConfig } from "@/lib/runtime-config"

export const metadata = {
  title: "Connexion",
}

export default async function ClientSignInPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>
}) {
  const inspection = inspectRuntimeConfig()
  if (!inspection.ok || !inspection.config.clientPortal.enabled) {
    notFound()
  }

  const session = await getClientSession()
  if (session) {
    redirect("/espace-client")
  }

  const providers = CLIENT_SOCIAL_PROVIDER_IDS.filter(
    (id): id is ClientSocialProviderId => inspection.config.oauth[id] !== null
  )
  const cookieStore = await cookies()
  const lastMethod = cookieStore.get(CLIENT_LAST_LOGIN_COOKIE)?.value ?? null
  const params = await searchParams
  const initialError =
    typeof params.error === "string" ? params.error : null

  return (
    <ClientShell>
      <ClientSignInForm
        providers={providers}
        lastMethod={lastMethod}
        initialError={initialError}
      />
    </ClientShell>
  )
}
