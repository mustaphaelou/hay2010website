/**
 * P2 gate simulation: Moyens and Références open (7-item row), the two gated
 * domains open. No page document exists for the P2 rubriques yet, so they
 * appear in navigation but not in the sitemap. The owner-published openings
 * simulate the populated /carrières state while F-113 stays closed (questions
 * to contact@, no CV invitation); the third job is past its closing date and
 * must never render. The legal utility pages are published (#28).
 */
import type { FixtureScenario } from "@/lib/content/model"

export default {
  tier: "P2",
  rubriques: {
    accueil: {
      published: true,
    },
    "a-propos": {
      published: true,
    },
    "domaines-activite": {
      published: true,
    },
    realisations: {
      published: true,
    },
    "moyens-et-competences": {
      published: true,
    },
    "references-et-partenaires": {
      published: true,
    },
    actualites: {
      published: false,
      reason: "Palier P3 — au moins une actualité approuvée requise.",
    },
    contact: {
      published: true,
    },
    carrieres: {
      published: true,
    },
    "mentions-legales": {
      published: true,
    },
    "politique-de-confidentialite": {
      published: true,
    },
  },
  domains: {
    "eclairage-public": {
      published: true,
    },
    "installations-electriques": {
      published: true,
    },
    "infrastructures-reseaux-electriques": {
      published: true,
    },
    "energies-renouvelables": {
      published: true,
    },
    "fourniture-equipements": {
      published: true,
    },
  },
  jobs: {
    "electricien-hta-bt": {
      published: true,
    },
    "chef-de-chantier-eclairage-public": {
      published: true,
    },
    "technicien-cfo-cfa": {
      published: true,
    },
  },
  careers: {
    recruitmentMailboxLive: false,
  },
} satisfies FixtureScenario
