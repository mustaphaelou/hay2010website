/**
 * Server wrapper for the HAY2010 admin sign-in view.
 *
 * Payload renders this component for `/admin/login` (wired through
 * `loginViewComponent` in `payload.config.ts`). It resolves the runtime
 * configuration on the server — only the *names* of the configured social
 * providers reach the browser, never a client secret — and the login options
 * the auth plugin stored on the Payload config.
 */
import type { AdminViewServerProps } from "payload"

import { readRuntimeConfig } from "@/lib/runtime-config"
import { SOCIAL_PROVIDER_IDS, type SocialProviderId } from "@/lib/auth/policy"

import { AdminLoginForm } from "./login-view-client"

interface BetterAuthLoginConfig {
  title?: string
  afterLoginPath?: string
}

/** The admin sign-in page. */
export async function AdminLoginView({ initPageResult }: AdminViewServerProps) {
  const runtime = readRuntimeConfig()
  const providers = SOCIAL_PROVIDER_IDS.filter(
    (id): id is SocialProviderId => runtime.oauth[id] !== null
  )
  const custom = initPageResult?.req?.payload?.config?.custom as
    | { betterAuth?: { login?: BetterAuthLoginConfig } }
    | undefined
  const login = custom?.betterAuth?.login ?? {}
  return (
    <AdminLoginForm
      title={login.title ?? "Se connecter"}
      afterLoginPath={login.afterLoginPath ?? "/admin"}
      providers={providers}
    />
  )
}

export default AdminLoginView
