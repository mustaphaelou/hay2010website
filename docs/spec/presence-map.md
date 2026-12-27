# Carte de présence — product, authoring, privacy and verification rules

**Status:** accepted, 2026-12-26. Implements [ADR-0014](../adr/0014-first-party-pmtiles-presence-map.md); relies on [ADR-0002](../adr/0002-referentiel-editorial-and-admin-evidence-governance.md), [ADR-0004](../adr/0004-public-r2-media-with-delete-on-revocation.md), [ADR-0008](../adr/0008-one-publication-decision-owns-public-presence.md), [ADR-0009](../adr/0009-tesla-like-redesign.md), [ADR-0012](../adr/0012-image-led-card-system.md) and [ADR-0013](../adr/0013-required-card-browser-gate.md).
**Authority:** this specification defines the **Carte de présence**; the **Registre des faits** remains authoritative for published facts, and the Référentiel éditorial for structure and voice.

**Non-goals:** third-party map embeds, tile providers or geolocation; multiple offices; **Chantiers en cours** on the map; a site-wide map, search bar or geocoding autocomplete; phone numbers, walk-in opening hours or a headquarters photograph slot; committing the PMTiles archive to Git.

## 1. Product rules

- The map appears on **Accueil** as a full-bleed band directly before the closing **Contact** call to action, in both zero-project and published-project states, and on **Contact** inside or directly below the « Siège social » band. The postal address and specification list stay intact and readable without the map.
- It displays the single Rabat **Siège social** and the **Tracés d'intervention** of published completed **Réalisations** (`livre`) opted in by the **Administrateur**; it never displays **Chantiers en cours** (`en-cours`) or fabricated locations.
- At launch with zero mapped **Réalisations**, the map still renders the headquarters with calm wording (« Siège social à Rabat ») and no placeholder project markers.
- **Accueil** frames the headquarters and all mapped **Réalisations** (opening zoomed onto the Rabat **Siège social** when none). **Contact** opens zoomed on Hay Er-Riad, Rabat and offers « Voir nos réalisations sur la carte » as soon as at least one **Réalisation** is mapped.
- A segmented filter (**Tous · Siège social · Réalisations**) is always available; **Domaine d'activité** filter pills appear only when mapped **Réalisations** span two or more domains. Zoom `+ / −` and « Recentrer » controls are provided. There is no search input.

## 2. Map geometry and authoring

- Each **Réalisation** has an opt-in « Afficher sur la carte » flag (off by default) and one or more **Tracés d'intervention**. A trace stores an optional street or site label, geometry type (`line` or `point`), validated GeoJSON geometry (`LineString`, `MultiLineString` or `Point`), a derived centroid for bounds and clustering, an optional precision indicator (`exact` or `zone`), and optional street-specific rights-cleared photographs.
- The **Administrateur** edits traces visually in the back office by clicking to place a point, clicking along a road to trace a line, and dragging vertices; an optional GeoJSON/KML import normalises engineering exports into the same geometry model. Raw coordinates never need hand-editing.
- In **Mode anonymisé**, a non-blocking inline confidentiality reminder discourages pinpointing confidential client sites while leaving final publication control with the **Administrateur**; it never blocks publication.
- The **contact** global lets the **Administrateur** fine-tune the Rabat headquarters pin with a visual editor, seeded with the verified Hay Er-Riad, Rabat fallback from the code-owned company identity. No deployment is needed to move it.
- The verified postal address and public mailbox come from the code-owned identity; the map never invents a location, project, client, photograph or claim.

## 3. Visual and interaction rules

- MapLibre GL JS uses HAY2010's monochrome palette: `#ffffff` surface, `#f4f4f4` land and panels, `#171a20` ink labels and strokes, and `#3e6ae1` electric blue for project geometry, clusters and primary actions. The basemap styling adds no third-party brand colour and displays `© OpenStreetMap` attribution.
- The Rabat **Siège social** marker sits on its own unclustered dark ink layer, carries the HAY2010 mark, and is never swallowed by a project cluster. Zoomed out, mapped **Réalisations** render as electric-blue markers and numbered clusters; zoomed in, street corridors render as glowing electric-blue traces along the road and point sites as clean markers.
- Fine-pointer devices only may show hover previews (thickened/brightened trace plus compact title, **Domaine d'activité**, location/year and first cleared thumbnail). Touch devices never get stuck hovers.
- Clicking or tapping frames the geometry (instant under reduced motion) and locks a focus-managed card open: a left floating overlay on desktop with `×` and `Escape` dismissal, a bottom sheet below 48 rem on mobile. Card chrome matches the image-led card grammar (8 px radius, zero autoplay, paused/synchronous photo navigation).
- A **Réalisation** card uses the selected **Tracé d'intervention**'s cleared photos first, falls back to the **Réalisation**'s cleared cover and gallery, then to the original decorative **Domaine d'activité** vector when no cleared photograph exists. It shows the **Domaine d'activité** eyebrow, optional street label, title, location and year, authorised client name only in **Mode nominatif**, one-line scope, the primary « Voir la réalisation » link to the **Fiche Réalisation**, and the secondary « Nous contacter » link.
- A **Siège social** card shows the HAY2010 badge header, « Siège social — HAY2010 », the verified Rabat postal address, `contact@hay2010.ma`, a « Nous contacter » primary action (the **Contact** route on **Accueil**, `mailto:contact@hay2010.ma` on **Contact**), and a plain outbound « Itinéraire » link opening in a new tab. It never shows a phone number or walk-in opening hours.

## 4. Privacy, security and accessibility

- Zero non-essential cookies, no consent banner, no analytics or tracking marker, no browser geolocation (`Permissions-Policy: geolocation=()`), and zero requests to Google, Mapbox, external tile hosts or other third parties. `MAP_PMTILES_URL` resolves at runtime to the first-party R2 media origin; CSP allows that origin in `connect-src` and `worker-src 'self' blob:` for MapLibre workers.
- The bundled offline Morocco GeoJSON basemap lets hermetic CI gates and non-WebGL/offline visitors render with no external network. A keyboard- and screen-reader-accessible « Liste des implantations » lists the headquarters and every mapped **Réalisation** and **Tracé d'intervention**, with every **Fiche Réalisation** link reachable without the canvas.
- All map controls, filter pills, close buttons and card actions meet 44 px targets with visible focus rings. Reduced motion disables camera flight, card reveals, hover transitions and any carousel animation. Text, cards and controls survive 200 % text resize without horizontal overflow or clipped labels; axe passes with zero WCAG A/AA violations.

## 5. Data, seam and publication rules

- All map data enters through plain props resolved by the single content seam and site layer; no public component imports Payload or a content provider directly. The projection emits only published, opted-in completed **Réalisations** and only rights-cleared media; **Chantiers en cours** and un-cleared photographs never leave the seam.
- Payload `projects` carry the « Localisation sur la carte » group (`showOnMap`, `mapItems[]` with label, geometry type, GeoJSON geometry, centroid, precision and street `photos[]`); the `contact` global carries the optional `hqCoordinates` override with the verified fallback. Publish hooks enforce the same media-rights and identifiable-people release rules as the rest of the site, and matching migrations/types ship with schema changes.
- `MAP_PMTILES_URL` is part of the central runtime configuration module, defaulting to the first-party R2 media origin; changing map data never requires rebuilding the application image.

## 6. Verification

The feature is verified through the repository's existing seams, with no new test runner: HTTP acceptance for placement, zero cookies, updated CSP/Permissions-Policy, accessible fallback list, and exclusion of **Chantiers en cours**, un-opted-in **Réalisations**, un-cleared media, phone numbers and walk-in hours; the required Chromium + WebKit browser gate (ADR-0013) for offline clustering, traces, hover/click/tap cards, photo-carousel fallback, filters, initial framing, keyboard/list access, reduced motion, 200 % text, 44 px targets, axe and deterministic Linux visual baselines; CMS acceptance for schema, migration, rights hooks, `hqCoordinates` override and projection parity; and pure tests for GeoJSON/KML import, geometry validation/centroid, runtime-config parsing and CSP generation.
