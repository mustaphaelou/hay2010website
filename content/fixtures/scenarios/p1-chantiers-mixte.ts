import type { FixtureScenario } from "@/lib/content/model"

/**
 * #162 completed plus ongoing state: the P1 launch gates plus two completed
 * Réalisations (two Domaines, so the tab switch renders) and three synthetic
 * ongoing Chantiers en cours in three Domaines. The homepage stays in state B
 * and caps its newest-first ongoing band at two; the index shows all three
 * above the completed grid; tabs and `?domaine=` key on the completed set only.
 */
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
    "cfo-cfa-casablanca-2024": {
      published: true,
    },
    "renovation-eclairage-public-rabat-en-cours": {
      published: true,
    },
    "distribution-electrique-batiment-en-cours": {
      published: true,
    },
    "renforcement-reseau-hta-kenitra-en-cours": {
      published: true,
    },
  },
} satisfies FixtureScenario
