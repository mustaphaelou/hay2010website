import { notFound, redirect } from "next/navigation"
import { HugeiconsIcon } from "@hugeicons/react"
import {
  Building01Icon,
  Mail01Icon,
  Shield01Icon,
  UserIcon,
} from "@hugeicons/core-free-icons"

import { ClientShell } from "@/components/client/client-shell"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Separator } from "@/components/ui/separator"
import { getClientSession } from "@/lib/auth/client-session"
import { inspectRuntimeConfig } from "@/lib/runtime-config"

export const metadata = {
  title: "Accueil",
}

export default async function ClientPortalHomePage() {
  const inspection = inspectRuntimeConfig()
  if (!inspection.ok || !inspection.config.clientPortal.enabled) {
    notFound()
  }

  const session = await getClientSession()
  if (!session) {
    redirect("/espace-client/connexion")
  }

  return (
    <ClientShell session={session}>
      <div className="flex flex-col gap-8">
        <div className="flex flex-col gap-2">
          <Badge variant="accent">Organisation vérifiée</Badge>
          <h1 className="text-title-sm font-medium text-ink">
            Bienvenue dans votre Espace client
          </h1>
          <p className="max-w-2xl text-copy text-body">
            Vous êtes connecté en tant que contact autorisé pour{" "}
            <strong className="font-medium text-ink">
              {session.organisationLabel}
            </strong>
            .
          </p>
        </div>

        <div className="grid gap-6 md:grid-cols-2">
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2 text-subtle">
                <HugeiconsIcon
                  icon={Building01Icon}
                  strokeWidth={1.75}
                  className="size-4"
                />
                <span className="text-meta font-medium">
                  Organisation client
                </span>
              </div>
              <CardTitle>{session.organisationLabel}</CardTitle>
              <CardDescription>
                Référence :{" "}
                <span className="font-medium text-ink">
                  {session.organisationRef}
                </span>
              </CardDescription>
            </CardHeader>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex items-center gap-2 text-subtle">
                <HugeiconsIcon
                  icon={UserIcon}
                  strokeWidth={1.75}
                  className="size-4"
                />
                <span className="text-meta font-medium">Contact connecté</span>
              </div>
              <CardTitle>{session.name}</CardTitle>
              <CardDescription>
                <span className="inline-flex items-center gap-1.5">
                  <HugeiconsIcon
                    icon={Mail01Icon}
                    strokeWidth={1.75}
                    className="size-4 shrink-0"
                  />
                  <span>{session.email}</span>
                </span>
              </CardDescription>
            </CardHeader>
          </Card>
        </div>

        <Separator />

        <Alert>
          <HugeiconsIcon
            icon={Shield01Icon}
            strokeWidth={1.75}
            className="size-4"
          />
          <AlertTitle>Accès en lecture seule en cours de déploiement</AlertTitle>
          <AlertDescription>
            Le suivi de vos dossiers et le téléchargement des documents partagés
            par HAY2010 seront disponibles prochainement dans cet espace.
          </AlertDescription>
        </Alert>

        <Card>
          <CardContent>
            <p className="text-sm leading-relaxed text-body">
              Pour toute question ou mise à jour de votre compte, contactez
              l’équipe HAY2010 à{" "}
              <a
                href="mailto:contact@hay2010.ma"
                className="font-medium text-ink underline underline-offset-4"
              >
                contact@hay2010.ma
              </a>
              .
            </p>
          </CardContent>
        </Card>
      </div>
    </ClientShell>
  )
}
