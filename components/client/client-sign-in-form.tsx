"use client"

import { useState, type FormEvent } from "react"
import { useRouter } from "next/navigation"
import { HugeiconsIcon } from "@hugeicons/react"
import { AlertCircleIcon, LockIcon } from "@hugeicons/core-free-icons"

import { Alert, AlertDescription } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Separator } from "@/components/ui/separator"
import {
  CLIENT_AUTH_BASE_PATH,
  CLIENT_INACTIVE_ACCOUNT_MESSAGE,
  CLIENT_INVALID_CREDENTIALS_MESSAGE,
  CLIENT_INVITE_ONLY_MESSAGE,
  CLIENT_LOCKED_ACCOUNT_MESSAGE,
  CLIENT_ORGANIZATION_REQUIRED_MESSAGE,
  clientLoginMethodLabel,
  isKnownClientLoginMethod,
  type ClientSocialProviderId,
} from "@/lib/auth/client-policy"

export interface ClientSignInFormProps {
  providers: readonly ClientSocialProviderId[]
  lastMethod?: string | null
  initialError?: string | null
}

const KNOWN_SERVER_MESSAGES = new Set([
  CLIENT_INVALID_CREDENTIALS_MESSAGE,
  CLIENT_INVITE_ONLY_MESSAGE,
  CLIENT_INACTIVE_ACCOUNT_MESSAGE,
  CLIENT_LOCKED_ACCOUNT_MESSAGE,
  CLIENT_ORGANIZATION_REQUIRED_MESSAGE,
])

function frenchClientError(status: number, body: unknown): string {
  const payload =
    body && typeof body === "object"
      ? (body as { code?: string; message?: string })
      : {}
  const message = typeof payload.message === "string" ? payload.message : ""
  if (KNOWN_SERVER_MESSAGES.has(message)) return message
  if (
    payload.code === "INVALID_EMAIL_OR_PASSWORD" ||
    payload.code === "INVALID_PASSWORD" ||
    payload.code === "USER_NOT_FOUND" ||
    status === 401
  ) {
    return CLIENT_INVALID_CREDENTIALS_MESSAGE
  }
  if (status === 403) return CLIENT_INVITE_ONLY_MESSAGE
  return "La connexion a échoué. Réessayez ou contactez HAY2010."
}

const SOCIAL_ERROR_MAP: Record<string, string> = {
  access_denied: "Connexion annulée chez le fournisseur.",
  account_not_linked: CLIENT_INVITE_ONLY_MESSAGE,
  signup_disabled: CLIENT_INVITE_ONLY_MESSAGE,
  unable_to_link_account: CLIENT_INVITE_ONLY_MESSAGE,
  email_not_found:
    "Le fournisseur n’a pas partagé d’adresse e-mail. Essayez un autre fournisseur ou contactez HAY2010.",
  state_mismatch: "La session de connexion a expiré. Réessayez.",
}

function isSafeRedirectUrl(raw: string): boolean {
  if (raw.startsWith("/") && !raw.startsWith("//")) return true
  try {
    const parsed = new URL(raw)
    return parsed.protocol === "https:" || parsed.protocol === "http:"
  } catch {
    return false
  }
}

export function ClientSignInForm({
  providers,
  lastMethod,
  initialError,
}: ClientSignInFormProps) {
  const router = useRouter()
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(
    initialError
      ? (SOCIAL_ERROR_MAP[initialError] ?? CLIENT_INVITE_ONLY_MESSAGE)
      : null
  )

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    setPending(true)
    setError(null)
    try {
      const response = await fetch(`${CLIENT_AUTH_BASE_PATH}/sign-in/email`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          password,
        }),
      })
      const body = await response.json().catch(() => null)
      if (!response.ok) {
        setError(frenchClientError(response.status, body))
        setPending(false)
        return
      }
      router.push("/espace-client")
      router.refresh()
    } catch {
      setError("La connexion a échoué. Réessayez ou contactez HAY2010.")
      setPending(false)
    }
  }

  async function handleSocial(provider: ClientSocialProviderId) {
    if (pending) return
    setPending(true)
    setError(null)
    try {
      const response = await fetch(`${CLIENT_AUTH_BASE_PATH}/sign-in/social`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider,
          callbackURL: "/espace-client",
          errorCallbackURL: "/espace-client/connexion",
        }),
      })
      const body = (await response.json().catch(() => null)) as {
        url?: string
        message?: string
      } | null
      if (!response.ok || !body?.url || !isSafeRedirectUrl(body.url)) {
        setError(frenchClientError(response.status, body))
        setPending(false)
        return
      }
      window.location.assign(body.url)
    } catch {
      setError("La connexion avec le fournisseur a échoué. Contactez HAY2010.")
      setPending(false)
    }
  }

  const normalizedLastMethod =
    lastMethod && isKnownClientLoginMethod(lastMethod) ? lastMethod : null

  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center">
      <Card>
        <CardHeader>
          <div className="mb-1 flex items-center gap-2 text-subtle">
            <HugeiconsIcon icon={LockIcon} strokeWidth={1.75} className="size-4" />
            <span className="text-meta font-medium">Accès sur invitation</span>
          </div>
          <CardTitle>
            <h1 className="text-title-sm font-medium text-ink">
              Connexion à l’Espace client
            </h1>
          </CardTitle>
          <CardDescription>
            Connectez-vous avec l’adresse e-mail enregistrée par HAY2010 pour
            votre organisation.
          </CardDescription>
          {normalizedLastMethod ? (
            <div className="pt-2">
              <Badge variant="outline">
                Dernière méthode utilisée{"\u00a0"}:{" "}
                {clientLoginMethodLabel(normalizedLastMethod)}
              </Badge>
            </div>
          ) : null}
        </CardHeader>

        <CardContent>
          <div className="flex flex-col gap-5">
          {error ? (
            <Alert variant="destructive">
              <HugeiconsIcon
                icon={AlertCircleIcon}
                strokeWidth={1.75}
                className="size-4"
              />
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          ) : null}

          {providers.length > 0 ? (
            <>
              <div className="flex flex-col gap-2.5">
                {providers.map((provider) => (
                  <Button
                    key={provider}
                    type="button"
                    variant="secondary"
                    size="md"
                    disabled={pending}
                    onClick={() => void handleSocial(provider)}
                    className="w-full"
                  >
                    Continuer avec {clientLoginMethodLabel(provider)}
                    {normalizedLastMethod === provider ? (
                      <Badge variant="accent">Récent</Badge>
                    ) : null}
                  </Button>
                ))}
              </div>
              <div className="flex items-center gap-3 text-meta text-subtle">
                <Separator className="flex-1" />
                <span>ou avec vos identifiants</span>
                <Separator className="flex-1" />
              </div>
            </>
          ) : null}

          <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="client-email">Adresse e-mail</Label>
              <Input
                id="client-email"
                name="email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="contact@entreprise.ma"
                disabled={pending}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="client-password">Mot de passe</Label>
              <Input
                id="client-password"
                name="password"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={pending}
              />
            </div>

            <Button type="submit" variant="primary" size="md" disabled={pending} className="w-full">
              {pending ? "Connexion…" : "Se connecter"}
            </Button>
          </form>
          </div>
        </CardContent>

        <CardFooter>
          <div className="flex w-full flex-col items-start gap-2 border-t border-border pt-4 text-meta text-subtle">
            <p>
              Accès réservé aux contacts enregistrés par HAY2010. Aucune
              inscription publique n’est disponible.
            </p>
            <p>
              Mot de passe oublié ou accès bloqué{"\u00a0"}? Contactez HAY2010 à{" "}
              <a
                href="mailto:contact@hay2010.ma"
                className="text-ink underline underline-offset-4"
              >
                contact@hay2010.ma
              </a>
              .
            </p>
          </div>
        </CardFooter>
      </Card>
    </div>
  )
}
