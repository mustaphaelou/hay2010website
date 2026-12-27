/**
 * Portfolio prototype corpus: the P1 launch state plus three sample
 * Réalisations published so the homepage cards, the index grid and the fiche
 * route can be reviewed before the owner project document is imported. The
 * sample records carry no real client name and no photography; the launch
 * corpus (p1) still publishes zero projects.
 */
import type { FixtureScenario } from "@/lib/content/model"

export default {
  tier: "P1",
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
      published: false,
      reason:
        "Palier P2 — inventaire matériel, photographique et RH de l’owner requis (CDC §11).",
    },
    "references-et-partenaires": {
      published: false,
      reason:
        "Palier P2 — autorisations clients, partenaires et certifications requises (CDC §11).",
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
      published: false,
      reason:
        "Aucune offre confirmée par l’owner au lancement (registre des faits §8).",
    },
    "chef-de-chantier-eclairage-public": {
      published: false,
      reason:
        "Aucune offre confirmée par l’owner au lancement (registre des faits §8).",
    },
    "technicien-cfo-cfa": {
      published: false,
      reason:
        "Aucune offre confirmée par l’owner au lancement (registre des faits §8).",
    },
  },
  careers: {
    recruitmentMailboxLive: false,
  },
  projects: {
    "eclairage-public-rabat-sale-2024": {
      published: true,
    },
    "postes-transformation-kenitra-2023": {
      published: true,
    },
    "cfo-cfa-casablanca-2024": {
      published: true,
    },
  },
} satisfies FixtureScenario
