/**
 * P2 gate simulation: the scenario policy opens the P2 tier gates (Moyens,
 * Références) and all five Domaine gates. No page document exists for the P2
 * rubriques in the fixture corpus, so the Publication decision treats them as
 * not public: navigation, footer and sitemap omit them and their routes answer
 * 404. The owner-published openings simulate the populated /carrières state
 * while F-113 stays closed (questions to contact@, no CV invitation); the third
 * job is past its closing date and must never render. The legal utility pages
 * are published (#28).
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
    "electricite-reseaux": {
      published: true,
    },
    "eclairage": {
      published: true,
    },
    "energies-renouvelables": {
      published: true,
    },
    "fourniture-integration-solutions-techniques": {
      published: true,
    },
    "froid-climatisation": {
      published: true,
    },
    "maintenance-renovation": {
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
