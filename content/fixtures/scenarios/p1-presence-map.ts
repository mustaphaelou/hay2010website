/**
 * #228 Carte de présence scenario: P1 launch gates plus mapped completed
 * Réalisations across three Domaines d'activité, combining:
 * - street `LineString` corridors (with cleared + pending per-street photos,
 *   and a corridor without street photos falling back to project cover/gallery);
 * - `Point` single-site works (including one Mode anonymisé entry with only a
 *   pending cover so the card falls back to the DomainVisual vector);
 * - an un-opted-in completed Réalisation (`showOnMap: false`) that must stay
 *   absent from the map and Liste des implantations;
 * - a published Chantier en cours (`status: "ongoing"`) with `showOnMap: true`
 *   that the projection layer MUST still exclude.
 *
 * Test-only scenario records: `p1` remains the zero-project launch corpus.
 */
import type { FixtureScenario } from "@/lib/content/model"

export default {
  tier: "P1",
  rubriques: {
    accueil: { published: true },
    "a-propos": { published: true },
    "domaines-activite": { published: true },
    realisations: { published: true },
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
    contact: { published: true },
    carrieres: { published: true },
    "mentions-legales": { published: true },
    "politique-de-confidentialite": { published: true },
  },
  domains: {
    "eclairage-public": { published: true },
    "installations-electriques": { published: true },
    "infrastructures-reseaux-electriques": { published: true },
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
    "eclairage-public-rabat-sale-2024": { published: true },
    "postes-transformation-kenitra-2023": { published: true },
    "cfo-cfa-casablanca-2024": { published: true },
    "eclairage-public-temara-2022": { published: true },
    "renovation-eclairage-public-rabat-en-cours": { published: true },
  },
  projectMedia: {
    "eclairage-public-rabat-sale-2024": {
      cover: "map-rabat-cover-cleared",
      gallery: ["map-rabat-gallery-cleared"],
    },
    "postes-transformation-kenitra-2023": {
      cover: "map-kenitra-pending",
    },
    "cfo-cfa-casablanca-2024": {
      cover: "map-casa-cover-cleared",
      gallery: ["map-casa-gallery-cleared"],
    },
  },
  projectMap: {
    "eclairage-public-rabat-sale-2024": {
      showOnMap: true,
      mapItems: [
        {
          id: "ave-mohammed-vi",
          label: "Avenue Mohammed VI",
          type: "line",
          precision: "exact",
          geometry: {
            type: "LineString",
            coordinates: [
              [-6.862, 33.968],
              [-6.846, 33.984],
              [-6.834, 34.002],
            ],
          },
          photos: [
            {
              mediaId: "map-ave-m6-pending",
              alt: "Vue nocturne en attente de droits.",
            },
            {
              mediaId: "map-ave-m6-cleared",
              alt: "Luminaires LED installés le long de l’avenue Mohammed VI.",
            },
          ],
        },
        {
          id: "ave-hassan-ii",
          label: "Avenue Hassan II",
          type: "line",
          precision: "exact",
          geometry: {
            type: "LineString",
            coordinates: [
              [-6.854, 34.012],
              [-6.837, 34.021],
              [-6.821, 34.029],
            ],
          },
        },
      ],
    },
    "postes-transformation-kenitra-2023": {
      showOnMap: true,
      omitClientName: true,
      mapItems: [
        {
          id: "kenitra-postes",
          label: "Postes MT/BT — Secteur nord",
          type: "point",
          precision: "zone",
          geometry: {
            type: "Point",
            coordinates: [-6.589, 34.261],
          },
        },
      ],
    },
    "cfo-cfa-casablanca-2024": {
      showOnMap: true,
      mapItems: [
        {
          id: "casa-tertiaire",
          label: "Immeuble tertiaire — Casablanca",
          type: "point",
          precision: "exact",
          geometry: {
            type: "Point",
            coordinates: [-7.619, 33.588],
          },
        },
      ],
    },
    "eclairage-public-temara-2022": {
      showOnMap: false,
      mapItems: [
        {
          id: "temara-excluded",
          label: "Secteur Témara (non affiché)",
          type: "point",
          precision: "zone",
          geometry: {
            type: "Point",
            coordinates: [-6.912, 33.926],
          },
        },
      ],
    },
    "renovation-eclairage-public-rabat-en-cours": {
      showOnMap: true,
      mapItems: [
        {
          id: "ongoing-excluded",
          label: "Chantier en cours (exclu)",
          type: "point",
          precision: "exact",
          geometry: {
            type: "Point",
            coordinates: [-6.84, 34.008],
          },
        },
      ],
    },
  },
  media: [
    {
      id: "map-ave-m6-cleared",
      src: "/media/map-ave-m6-cleared.jpg",
      alt: "Luminaires LED installés le long de l’avenue Mohammed VI.",
      caption: "Avenue Mohammed VI — candélabres LED.",
      credit: "Photo : HAY2010 — scénario de test.",
      width: 1600,
      height: 1067,
      rights: {
        status: "cleared",
        basis: "licensed",
        permissionReference: "SCÉNARIO DE TEST UNIQUEMENT — carte de présence.",
        peoplePresent: false,
        releaseStatus: "not-required",
        clientMarks: false,
      },
    },
    {
      id: "map-ave-m6-pending",
      src: "/media/map-ave-m6-pending.jpg",
      alt: "Vue nocturne en attente de droits.",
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
    {
      id: "map-rabat-cover-cleared",
      src: "/media/map-rabat-cover-cleared.jpg",
      alt: "Vue générale de la rénovation d’éclairage public à Rabat.",
      caption: "Rénovation d’éclairage public — vue générale.",
      credit: "Photo : HAY2010 — scénario de test.",
      width: 1600,
      height: 1067,
      rights: {
        status: "cleared",
        basis: "licensed",
        permissionReference: "SCÉNARIO DE TEST UNIQUEMENT — carte de présence.",
        peoplePresent: false,
        releaseStatus: "not-required",
        clientMarks: false,
      },
    },
    {
      id: "map-rabat-gallery-cleared",
      src: "/media/map-rabat-gallery-cleared.jpg",
      alt: "Armoire de commande d’éclairage public modernisée.",
      caption: "Armoire de commande modernisée.",
      credit: "Photo : HAY2010 — scénario de test.",
      width: 1600,
      height: 1067,
      rights: {
        status: "cleared",
        basis: "licensed",
        permissionReference: "SCÉNARIO DE TEST UNIQUEMENT — carte de présence.",
        peoplePresent: false,
        releaseStatus: "not-required",
        clientMarks: false,
      },
    },
    {
      id: "map-kenitra-pending",
      src: "/media/map-kenitra-pending.jpg",
      alt: "Postes de transformation — droits en attente.",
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
    {
      id: "map-casa-cover-cleared",
      src: "/media/map-casa-cover-cleared.jpg",
      alt: "Distribution électrique CFO/CFA à Casablanca.",
      caption: "Armoires de distribution CFO/CFA.",
      credit: "Photo : HAY2010 — scénario de test.",
      width: 1600,
      height: 1067,
      rights: {
        status: "cleared",
        basis: "licensed",
        permissionReference: "SCÉNARIO DE TEST UNIQUEMENT — carte de présence.",
        peoplePresent: false,
        releaseStatus: "not-required",
        clientMarks: false,
      },
    },
    {
      id: "map-casa-gallery-cleared",
      src: "/media/map-casa-gallery-cleared.jpg",
      alt: "Tableaux de distribution CFO/CFA après reprise.",
      caption: "Tableaux CFO/CFA après reprise.",
      credit: "Photo : HAY2010 — scénario de test.",
      width: 1600,
      height: 1067,
      rights: {
        status: "cleared",
        basis: "licensed",
        permissionReference: "SCÉNARIO DE TEST UNIQUEMENT — carte de présence.",
        peoplePresent: false,
        releaseStatus: "not-required",
        clientMarks: false,
      },
    },
  ],
} satisfies FixtureScenario
