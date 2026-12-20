"use client"

/**
 * HAY2010 staff sign-in screen (Better Auth).
 *
 * Replaces the default Better Auth/Payload login views so the back office is
 * French, matches HAY2010, offers the configured social providers (Google,
 * LinkedIn, Facebook) plus e-mail/password, and shows the last successful
 * method remembered by Better Auth's `lastLoginMethod()` plugin.
 *
 * Security notes:
 * - The view only decides what to render: it never grants access. The role
 *   check here mirrors the server gate (`requiredRole` in `lib/auth/config.ts`
 *   and `access/roles.ts`); Better Auth and Payload enforce it server-side.
 * - No sign-up, no self-service password reset (no mail adapter at P1): staff
 *   accounts are provisioned by the developer.
 * - Social buttons only call Better Auth's `/sign-in/social`; an unknown
 *   person is refused server-side because sign-up and implicit sign-up are
 *   disabled.
 */
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react"
import { useRouter } from "next/navigation"
import { createAuthClient } from "better-auth/react"
import { lastLoginMethodClient } from "better-auth/client/plugins"

import {
  ACCESS_DENIED_MESSAGE,
  INACTIVE_ACCOUNT_MESSAGE,
  LAST_LOGIN_COOKIE,
  LOCKED_ACCOUNT_MESSAGE,
  STAFF_ONLY_MESSAGE,
  STAFF_ROLES,
  loginMethodLabel,
  type SocialProviderId,
} from "@/lib/auth/policy"

/** Props resolved on the server by `AdminLoginView`. */
export interface AdminLoginFormProps {
  title: string
  afterLoginPath: string
  providers: readonly SocialProviderId[]
}

function createStaffAuthClient() {
  return createAuthClient({
    baseURL:
      typeof window === "undefined"
        ? undefined
        : `${window.location.origin}/api/auth`,
    plugins: [lastLoginMethodClient({ cookieName: LAST_LOGIN_COOKIE })],
  })
}

type StaffAuthClient = ReturnType<typeof createStaffAuthClient>

interface AuthErrorShape {
  code?: string
  message?: string
  status?: number
}

const KNOWN_MESSAGES = new Set([
  INACTIVE_ACCOUNT_MESSAGE,
  LOCKED_ACCOUNT_MESSAGE,
  STAFF_ONLY_MESSAGE,
])

/** A French message for any Better Auth failure, never a raw English default. */
function frenchAuthError(error: AuthErrorShape | undefined): string {
  const code = error?.code ?? ""
  const message = error?.message ?? ""
  if (KNOWN_MESSAGES.has(message)) return message
  if (/verrouill|désactivé|personnel HAY2010/iu.test(message)) return message
  if (
    code === "INVALID_EMAIL_OR_PASSWORD" ||
    code === "INVALID_PASSWORD" ||
    code === "USER_NOT_FOUND" ||
    error?.status === 401
  ) {
    return "E-mail ou mot de passe incorrect."
  }
  if (error?.status === 429) {
    return "Trop de tentatives. Réessayez dans quelques minutes."
  }
  if (error?.status === 403) return STAFF_ONLY_MESSAGE
  return "La connexion a échoué. Réessayez ou contactez le développeur."
}

const SOCIAL_ERROR_MESSAGES: Record<string, string> = {
  access_denied: "Connexion annulée chez le fournisseur.",
  "account not linked": STAFF_ONLY_MESSAGE,
  account_not_linked: STAFF_ONLY_MESSAGE,
  "signup disabled": STAFF_ONLY_MESSAGE,
  signup_disabled: STAFF_ONLY_MESSAGE,
  unable_to_link_account: STAFF_ONLY_MESSAGE,
  email_not_found:
    "Le fournisseur n’a pas partagé d’adresse e-mail. Essayez un autre fournisseur ou contactez le développeur.",
  no_code: "La connexion avec le fournisseur a été interrompue. Réessayez.",
  invalid_code:
    "La connexion avec le fournisseur a échoué. Réessayez ou contactez le développeur.",
  unable_to_get_user_info:
    "Impossible de lire le profil du fournisseur. Réessayez ou contactez le développeur.",
  oauth_provider_not_found:
    "Ce fournisseur de connexion n’est pas configuré sur le serveur.",
  state_mismatch: "La session de connexion a expiré. Réessayez.",
}

function socialError(code: string): string {
  return (
    SOCIAL_ERROR_MESSAGES[code] ??
    "La connexion avec le fournisseur a échoué. Réessayez ou contactez le développeur."
  )
}

const PROVIDER_LABELS: Record<SocialProviderId, string> = {
  google: "Google",
  linkedin: "LinkedIn",
  facebook: "Facebook",
}

const PROVIDER_MARKS: Record<SocialProviderId, string> = {
  google: "G",
  linkedin: "in",
  facebook: "f",
}

const PROVIDER_NAMES_FOR_MESSAGE: Record<SocialProviderId, string> = {
  google: "Google",
  linkedin: "LinkedIn",
  facebook: "Facebook",
}

function isAllowedSessionUser(user: {
  role?: unknown
  active?: unknown
}): boolean {
  return (
    user.active !== false &&
    typeof user.role === "string" &&
    (STAFF_ROLES as readonly string[]).includes(user.role)
  )
}

/** Read the last-used cookie directly; the client plugin is the first choice. */
function lastMethodFromCookie(): string | null {
  if (typeof document === "undefined") return null
  const prefix = `${LAST_LOGIN_COOKIE}=`
  for (const part of document.cookie.split(";")) {
    const entry = part.trim()
    if (!entry.startsWith(prefix)) continue
    const value = decodeURIComponent(entry.slice(prefix.length))
    return value || null
  }
  return null
}

function readLastMethod(client: StaffAuthClient): string | null {
  try {
    const actions = client as StaffAuthClient & {
      getLastUsedLoginMethod?: () => string | null
    }
    const value = actions.getLastUsedLoginMethod?.()
    if (typeof value === "string" && value.length > 0) return value
  } catch {
    // Fall through to the cookie.
  }
  return lastMethodFromCookie()
}

const cardStyle: React.CSSProperties = {
  width: "100%",
  maxWidth: "440px",
  background: "var(--theme-elevation-0, #ffffff)",
  color: "var(--theme-elevation-900, #171717)",
  border: "1px solid var(--theme-elevation-150, #e2e2e2)",
  borderRadius: "10px",
  padding: "32px",
  boxShadow: "0 12px 32px rgba(0, 0, 0, 0.08)",
}

const brandStyle: React.CSSProperties = {
  margin: "0 0 6px",
  fontSize: "12px",
  fontWeight: 600,
  letterSpacing: "0.08em",
  textTransform: "uppercase",
  color: "var(--theme-elevation-500, #666666)",
}

const headingStyle: React.CSSProperties = {
  margin: "0 0 8px",
  fontSize: "24px",
  lineHeight: 1.2,
  fontWeight: 700,
}

const lastMethodStyle: React.CSSProperties = {
  margin: "0 0 18px",
  fontSize: "13px",
  color: "var(--theme-elevation-600, #555555)",
}

const leadStyle: React.CSSProperties = {
  margin: "0 0 20px",
  fontSize: "14px",
  lineHeight: 1.5,
  color: "var(--theme-elevation-600, #555555)",
}

const fieldStyle: React.CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: "6px",
  marginBottom: "14px",
  fontSize: "13px",
  fontWeight: 500,
}

const inputStyle: React.CSSProperties = {
  width: "100%",
  boxSizing: "border-box",
  padding: "10px 12px",
  fontSize: "15px",
  lineHeight: 1.3,
  color: "var(--theme-elevation-900, #171717)",
  background: "var(--theme-elevation-0, #ffffff)",
  border: "1px solid var(--theme-elevation-200, #cfcfcf)",
  borderRadius: "6px",
}

const primaryButtonStyle: React.CSSProperties = {
  width: "100%",
  padding: "11px 14px",
  fontSize: "15px",
  fontWeight: 600,
  color: "var(--theme-elevation-0, #ffffff)",
  background: "var(--theme-elevation-900, #171717)",
  border: "1px solid var(--theme-elevation-900, #171717)",
  borderRadius: "6px",
  cursor: "pointer",
}

const socialButtonStyle: React.CSSProperties = {
  display: "flex",
  alignItems: "center",
  gap: "12px",
  width: "100%",
  padding: "10px 12px",
  marginBottom: "10px",
  fontSize: "14px",
  fontWeight: 600,
  textAlign: "left",
  color: "var(--theme-elevation-900, #171717)",
  background: "var(--theme-elevation-0, #ffffff)",
  border: "1px solid var(--theme-elevation-200, #cfcfcf)",
  borderRadius: "6px",
  cursor: "pointer",
}

const providerMarkStyle: React.CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  width: "26px",
  height: "26px",
  flex: "0 0 26px",
  borderRadius: "50%",
  background: "var(--theme-elevation-100, #f0f0f0)",
  fontSize: "12px",
  fontWeight: 700,
}

const badgeStyle: React.CSSProperties = {
  marginLeft: "auto",
  fontSize: "11px",
  fontWeight: 600,
  color: "var(--theme-elevation-600, #555555)",
  border: "1px solid var(--theme-elevation-150, #e2e2e2)",
  borderRadius: "999px",
  padding: "2px 8px",
  whiteSpace: "nowrap",
}

const dividerStyle: React.CSSProperties = {
  display: "flex",
  alignItems: "center",
  gap: "12px",
  margin: "20px 0 16px",
  fontSize: "12px",
  color: "var(--theme-elevation-500, #666666)",
}

const ruleStyle: React.CSSProperties = {
  flex: 1,
  height: "1px",
  background: "var(--theme-elevation-150, #e2e2e2)",
}

const errorStyle: React.CSSProperties = {
  margin: "0 0 14px",
  padding: "10px 12px",
  fontSize: "13px",
  lineHeight: 1.45,
  color: "var(--theme-error-750, #8a1c1c)",
  background: "var(--theme-error-50, #fdf0f0)",
  border: "1px solid var(--theme-error-300, #e7a3a3)",
  borderRadius: "6px",
}

const hintStyle: React.CSSProperties = {
  margin: "16px 0 0",
  fontSize: "12px",
  lineHeight: 1.5,
  color: "var(--theme-elevation-500, #666666)",
}

export function AdminLoginForm({
  title,
  afterLoginPath,
  providers,
}: AdminLoginFormProps) {
  const router = useRouter()
  const clientRef = useRef<StaffAuthClient | null>(null)
  const [checkingSession, setCheckingSession] = useState(true)
  const [lastMethod, setLastMethod] = useState<string | null>(null)
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [pending, setPending] = useState<
    "password" | SocialProviderId | null
  >(null)
  // A social-OAuth callback error arrives as `?error=<code>` on this page.
  // Read it lazily so the error banner can render immediately without a
  // synchronous state update in an effect; the effect only cleans the URL.
  const [error, setError] = useState<string | null>(() => {
    if (typeof window === "undefined") return null
    const code = new URLSearchParams(window.location.search).get("error")
    return code ? socialError(code) : null
  })
  const [accessDenied, setAccessDenied] = useState(false)

  const getClient = useCallback((): StaffAuthClient => {
    if (!clientRef.current) clientRef.current = createStaffAuthClient()
    return clientRef.current
  }, [])

  const enterAdmin = useCallback(() => {
    router.replace(afterLoginPath)
    router.refresh()
  }, [afterLoginPath, router])

  // Existing session → admin (with the same role check as the server gate).
  useEffect(() => {
    let cancelled = false
    const client = getClient()

    // Strip a provider callback error from the URL once it has been read.
    const url = new URL(window.location.href)
    if (url.searchParams.has("error")) {
      url.searchParams.delete("error")
      window.history.replaceState(null, "", url.toString())
    }

    const resume = async () => {
      try {
        const session = await client.getSession()
        if (cancelled) return
        const user = session.data?.user as
          | { role?: unknown; active?: unknown }
          | undefined
        if (user) {
          if (isAllowedSessionUser(user)) {
            enterAdmin()
            return
          }
          setAccessDenied(true)
        }
        setLastMethod(readLastMethod(client))
      } catch {
        if (!cancelled) setLastMethod(readLastMethod(client))
      } finally {
        if (!cancelled) setCheckingSession(false)
      }
    }
    void resume()
    return () => {
      cancelled = true
    }
  }, [enterAdmin, getClient])

  // Complete a password sign-in only after the server session proves the role.
  const completeSignIn = useCallback(async () => {
    const client = getClient()
    const session = await client.getSession()
    const user = session.data?.user as
      | { role?: unknown; active?: unknown }
      | undefined
    if (!user) {
      setError("Connexion acceptée, mais la session est introuvable. Rechargez la page et réessayez.")
      setPending(null)
      return
    }
    if (!isAllowedSessionUser(user)) {
      setAccessDenied(true)
      setPending(null)
      return
    }
    enterAdmin()
  }, [enterAdmin, getClient])

  async function handlePasswordSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    const normalizedEmail = email.trim().toLowerCase()
    if (!normalizedEmail || !password) {
      setError("Saisissez votre adresse e-mail et votre mot de passe.")
      return
    }
    setPending("password")
    setError(null)
    try {
      const client = getClient()
      const result = await client.signIn.email({
        email: normalizedEmail,
        password,
        rememberMe: true,
      })
      if (result.error) {
        setError(frenchAuthError(result.error))
        setPending(null)
        return
      }
      await completeSignIn()
    } catch {
      setError("La connexion a échoué. Réessayez ou contactez le développeur.")
      setPending(null)
    }
  }

  async function handleSocialSignIn(provider: SocialProviderId) {
    if (pending) return
    setPending(provider)
    setError(null)
    try {
      const client = getClient()
      const returnUrl = `${window.location.origin}${window.location.pathname}`
      const result = await client.signIn.social({
        provider,
        callbackURL: returnUrl,
        errorCallbackURL: returnUrl,
      })
      if (result?.error) {
        setError(frenchAuthError(result.error))
        setPending(null)
        return
      }
      const redirectUrl = result?.data?.url
      if (redirectUrl) {
        window.location.assign(redirectUrl)
        return
      }
      // Some client versions navigate on their own; stay disabled until then.
    } catch {
      setError("La connexion avec le fournisseur a échoué. Réessayez.")
      setPending(null)
    }
  }

  async function handleSignOut() {
    try {
      await getClient().signOut()
    } catch {
      // Even if sign-out fails, reloading shows the real server state.
    }
    window.location.assign(window.location.pathname)
  }

  if (checkingSession) {
    return (
      <main
        style={{
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "24px",
        }}
      >
        <p role="status" style={{ fontSize: "14px" }}>
          Vérification de la session…
        </p>
      </main>
    )
  }

  if (accessDenied) {
    return (
      <main
        style={{
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "24px",
        }}
      >
        <section style={cardStyle} aria-labelledby="admin-login-denied">
          <p style={brandStyle}>HAY2010 · Back-office</p>
          <h1 id="admin-login-denied" style={headingStyle}>
            Accès refusé
          </h1>
          <p role="alert" style={leadStyle}>
            {ACCESS_DENIED_MESSAGE}
          </p>
          <button
            type="button"
            style={primaryButtonStyle}
            onClick={() => void handleSignOut()}
          >
            Se déconnecter
          </button>
        </section>
      </main>
    )
  }

  const lastLabel = lastMethod ? loginMethodLabel(lastMethod) : null

  return (
    <main
      style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "24px",
      }}
    >
      <section style={cardStyle} aria-labelledby="admin-login-title">
        <p style={brandStyle}>HAY2010 · Back-office</p>
        <h1 id="admin-login-title" style={headingStyle}>
          {title}
        </h1>
        {lastLabel ? (
          <p style={lastMethodStyle}>
            Dernière connexion : <strong>{lastLabel}</strong>
          </p>
        ) : (
          <p style={leadStyle}>
            Accès réservé aux comptes du personnel HAY2010.
          </p>
        )}

        {error ? (
          <p role="alert" style={errorStyle}>
            {error}
          </p>
        ) : null}

        {providers.length > 0 ? (
          <div>
            {providers.map((provider) => {
              const inFlight = pending === provider
              return (
                <button
                  key={provider}
                  type="button"
                  disabled={pending !== null}
                  onClick={() => void handleSocialSignIn(provider)}
                  style={{
                    ...socialButtonStyle,
                    opacity: pending !== null && !inFlight ? 0.6 : 1,
                    cursor: pending !== null ? "wait" : "pointer",
                  }}
                >
                  <span aria-hidden="true" style={providerMarkStyle}>
                    {PROVIDER_MARKS[provider]}
                  </span>
                  <span>
                    {inFlight
                      ? `Redirection vers ${PROVIDER_NAMES_FOR_MESSAGE[provider]}…`
                      : `Continuer avec ${PROVIDER_LABELS[provider]}`}
                  </span>
                  {lastMethod === provider ? (
                    <span style={badgeStyle}>Dernière</span>
                  ) : null}
                </button>
              )
            })}
            <div style={dividerStyle} aria-hidden="true">
              <span style={ruleStyle} />
              <span>ou avec votre e-mail</span>
              <span style={ruleStyle} />
            </div>
          </div>
        ) : null}

        <form onSubmit={handlePasswordSubmit} noValidate>
          <label style={fieldStyle} htmlFor="admin-login-email">
            <span>Adresse e-mail</span>
            <input
              id="admin-login-email"
              name="email"
              type="email"
              inputMode="email"
              autoComplete="username"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              style={inputStyle}
              disabled={pending !== null}
            />
          </label>
          <label style={fieldStyle} htmlFor="admin-login-password">
            <span>Mot de passe</span>
            <input
              id="admin-login-password"
              name="password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              style={inputStyle}
              disabled={pending !== null}
            />
          </label>
          <button
            type="submit"
            disabled={pending !== null}
            style={{
              ...primaryButtonStyle,
              opacity: pending !== null ? 0.65 : 1,
              cursor: pending !== null ? "wait" : "pointer",
            }}
          >
            {pending === "password" ? "Connexion…" : "Se connecter"}
          </button>
        </form>

        <p style={hintStyle}>
          Mot de passe oublié ou premier accès ? Contactez le développeur : les
          comptes du personnel sont créés par lui, sans inscription publique.
        </p>
      </section>
    </main>
  )
}

export default AdminLoginForm
