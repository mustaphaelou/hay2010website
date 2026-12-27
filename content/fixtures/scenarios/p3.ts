/**
 * P3 gate simulation: the scenario policy also opens the Actualités tier gate
 * (the P2 Moyens/Références and all five Domaine gates stay open). Actualités
 * has no page document in the fixture corpus, so the Publication decision
 * treats it as not public: navigation, footer and sitemap omit it and
 * /actualites answers 404. /carrières keeps the populated openings and the
 * F-113-closed channel from p2. The legal utility pages are published (#28).
 */
import type { FixtureScenario } from "@/lib/content/model"

export default {
  tier: "P3",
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
      published: true,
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
