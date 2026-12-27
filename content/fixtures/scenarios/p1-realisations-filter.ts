/**
 * Browser filter-reset state (#158 + the card browser gate): the P1 launch
 * gates plus three published sample Réalisations in two Domaines. The
 * `eclairage-public` filter leaves two cards, so a browser check can scroll
 * to a later slide, switch tabs through the real server-side `?domaine=`
 * links, and prove the remounted rail starts at card 1 again.
 *
 * The records are the existing synthetic portfolio samples; no new public
 * copy, route or photograph enters the corpus, and the launch corpus (`p1`)
 * still publishes zero projects.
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
    "eclairage-public-temara-2022": {
      published: true,
    },
    "cfo-cfa-casablanca-2024": {
      published: true,
    },
  },
} satisfies FixtureScenario
