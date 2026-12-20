import type { Metadata, Viewport } from "next"
import type { ReactNode } from "react"

import { inter } from "@/lib/site/fonts"
import { cn } from "@/lib/utils"

import "../(frontend)/globals.css"

export const dynamic = "force-dynamic"

export const metadata: Metadata = {
  title: {
    template: "%s — Espace client HAY2010",
    default: "Espace client — HAY2010",
  },
  description: "Accès privé réservé aux contacts invités par HAY2010.",
  robots: {
    index: false,
    follow: false,
    googleBot: {
      index: false,
      follow: false,
    },
  },
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  colorScheme: "light",
  themeColor: "#FFFFFF",
}

/**
 * Separate root layout for the private Espace client route group (#182,
 * ADR-0011): French, noindex/nofollow, dynamic, no analytics and completely
 * separated from the public site chrome and the Payload `/admin` layout.
 */
export default function ClientPortalLayout({
  children,
}: Readonly<{
  children: ReactNode
}>) {
  return (
    <html lang="fr" className={cn(inter.variable, "font-sans")}>
      <body className="min-h-svh bg-paper text-foreground antialiased">
        {children}
      </body>
    </html>
  )
}
