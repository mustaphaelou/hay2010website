import Link from "next/link"
import { HugeiconsIcon } from "@hugeicons/react"
import { ArrowLeft01Icon, Folder02Icon } from "@hugeicons/core-free-icons"

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"

export const metadata = {
  title: "Dossier introuvable",
  robots: { index: false, follow: false },
}

export default function ClientPortalNotFound() {
  return (
    <div className="mx-auto flex min-h-svh w-full max-w-xl flex-col items-center justify-center px-5 py-16">
      <Card className="w-full">
        <CardHeader>
          <div className="flex size-10 items-center justify-center rounded-[var(--radius-control)] border border-border bg-paper text-subtle">
            <HugeiconsIcon
              icon={Folder02Icon}
              strokeWidth={1.75}
              className="size-5"
            />
          </div>
          <CardTitle className="mt-2">Page ou dossier introuvable</CardTitle>
          <CardDescription>
            Cette ressource n’existe pas ou n’est pas accessible depuis votre
            Espace client.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Link
            href="/espace-client"
            className="inline-flex min-h-10 items-center gap-1.5 rounded-[var(--radius-control)] border border-ink/25 bg-surface px-4 text-sm font-medium text-ink hover:border-ink hover:bg-ink hover:text-surface focus-visible:outline-electric"
          >
            <HugeiconsIcon
              icon={ArrowLeft01Icon}
              strokeWidth={1.75}
              className="size-4"
            />
            <span>Retour aux dossiers</span>
          </Link>
        </CardContent>
      </Card>
    </div>
  )
}
