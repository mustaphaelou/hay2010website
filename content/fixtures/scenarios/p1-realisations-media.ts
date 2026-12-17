/**
 * #158 media-rights state: the P1 launch gates plus two published Réalisations
 * in two Domaines. One carries a rights-cleared cover and gallery; the other
 * carries a cover whose media right is still pending. The media seam and
 * `getMedia` apply the rights gate, so only the cleared photograph may render —
 * the other card must stay text-only. The media records are test-only: no
 * photograph has been cleared for the real launch corpus (p1 stays empty).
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
      published: false,
      reason: "Périmètre réel à confirmer par écrit par l’owner (CDC §4.3).",
    },
    "fourniture-equipements": {
      published: false,
      reason:
        "Catalogue et autorisations de distribution et de marque manquants (CDC §4.5).",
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
    "postes-transformation-kenitra-2023": {
      published: true,
    },
    "cfo-cfa-casablanca-2024": {
      published: true,
    },
  },
  projectMedia: {
    "postes-transformation-kenitra-2023": {
      cover: "chantier-droits-en-attente-test",
    },
    "cfo-cfa-casablanca-2024": {
      cover: "chantier-cfo-cfa-test",
      gallery: ["chantier-cfo-cfa-test", "chantier-cfo-cfa-tableaux-test"],
    },
  },
  media: [
    {
      id: "chantier-cfo-cfa-test",
      src: "/media/chantier-cfo-cfa-test.jpg",
      alt: "Armoires de distribution électrique CFO/CFA dans un local technique.",
      caption: "Armoires de distribution électrique CFO/CFA.",
      credit: "Photo : HAY2010 — scénario de test.",
      width: 1600,
      height: 1067,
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
    {
      id: "chantier-cfo-cfa-tableaux-test",
      src: "/media/chantier-cfo-cfa-tableaux-test.jpg",
      alt: "Tableaux et câblages CFO/CFA après reprise dans un local technique.",
      caption: "Tableaux et câblages CFO/CFA après reprise.",
      credit: "Photo : HAY2010 — scénario de test.",
      width: 1600,
      height: 1067,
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
    {
      id: "chantier-droits-en-attente-test",
      src: "/media/chantier-droits-en-attente-test.jpg",
      alt: "Deux postes de transformation installés sur un chantier.",
      width: 1600,
      height: 1067,
      rights: {
        status: "pending",
        basis: "company-owned",
        peoplePresent: false,
        releaseStatus: "not-required",
        clientMarks: false,
      },
    },
  ],
} satisfies FixtureScenario
