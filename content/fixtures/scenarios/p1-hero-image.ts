/**
 * Test-only content variant of the P1 launch state (#23): it proves the hero
 * renders a licensed documentary image when the content carries a cleared one.
 * No licensed photograph exists at launch, so `p1` keeps the typographic
 * fallback and this scenario supplies a rights-cleared media record through
 * the content seam. The alt text is generic on purpose (no place is claimed
 * until it is verified); the media URL is a scenario fixture and is not
 * shipped on the launch page. Everything else — gates, domains, jobs, sitemap
 * — is the `p1` launch state, including the Carrières utility page open in the
 * footer (#27) and the legal utility pages published (#28).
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
  heroMedia: {
    accueil: "hero-documentaire-test",
  },
  media: [
    {
      id: "hero-documentaire-test",
      src: "/media/hero-documentaire-test.jpg",
      alt: "Rue éclairée au crépuscule par une rangée de luminaires publics.",
      width: 2400,
      height: 1350,
      rights: {
        status: "cleared",
        basis: "licensed",
        permissionReference:
          "SCÉNARIO DE TEST UNIQUEMENT — aucune photographie sous licence n’existe au lancement.",
        peoplePresent: false,
        releaseStatus: "not-required",
        clientMarks: false,
      },
    },
  ],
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
} satisfies FixtureScenario
