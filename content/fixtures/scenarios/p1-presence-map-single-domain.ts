/**
 * #229 Carte de présence single-domain scenario: P1 launch gates plus two
 * mapped completed Réalisations strictly inside ONE Domaine d'activité
 * (`eclairage-public`), totaling three traces (line + point).
 *
 * Proves that:
 * - Domaine d'activité filter pills stay completely hidden when only 1 domain
 *   is mapped (keying on distinct domains, never project or trace count);
 * - Accueil auto-fits HQ + mapped Réalisations (`data-framing-mode="auto-fit"`);
 * - Contact opens focused on HQ and exposes « Voir nos réalisations sur la
 *   carte » as soon as ≥ 1 Réalisation is mapped.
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
    "eclairage-public-temara-2022": { published: true },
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
            ],
          },
        },
      ],
    },
    "eclairage-public-temara-2022": {
      showOnMap: true,
      mapItems: [
        {
          id: "temara-zone",
          label: "Quartier Massira — Témara",
          type: "point",
          precision: "zone",
          geometry: {
            type: "Point",
            coordinates: [-6.912, 33.926],
          },
        },
      ],
    },
  },
} satisfies FixtureScenario
