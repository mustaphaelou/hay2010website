# HAY2010 website — domain glossary

This is the single ubiquitous-language reference for the HAY2010 institutional website. It names the domain concepts used to speak about the site, its content and its delivery phases. It contains no implementation vocabulary. The Référentiel éditorial governs structure, voice and visual identity; the Registre des faits governs what may be published.

## Authority and governance

**Référentiel éditorial**:
The single canonical baseline for the site's structure, editorial voice and visual identity. It fixes the nine Rubriques, the three Pages utilitaires, the six Domaines d'activité, the Mission, Vision and four values, the navy-blue palette, the four Actualité formats and the Phase 1 / Phase 2 / Phase 3 roadmap. Every downstream specification derives from it.
_Avoid_: cahier des charges, brief, style guide, content model

**Registre des faits**:
The record of HAY2010's verified facts and approved wording. It is the only authority on what the site may claim, name or publish, and the fail-closed starting point for every Élément conditionné.
_Avoid_: copy deck, marketing sheet, claims register

**Administrateur**:
The HAY2010 role that owns the back-office: files Preuves documentaires, confirms Éléments conditionnés, publishes validated content, and maintains Qualifications, authorizations and media rights without depending on a developer.
_Avoid_: developer, webmaster, éditeur, content manager

**Preuve documentaire**:
The internal evidence — a certificate, contract, authorization, receipt, licence or release — that an Administrateur records to justify a fact, figure, name, Qualification or image before it can be published.
_Avoid_: screenshot, placeholder, assertion

**Élément conditionné**:
A fact, figure, name, coordinate, Qualification or image that may not appear publicly until its confirmation checklist is complete and its Preuve documentaire is recorded by the Administrateur. It is eligible only when every required Preuve documentaire is recorded and unexpired; eligibility is derived from those Preuves, never stored as a state.
_Avoid_: gated claim, hidden field, draft

**Droits sur l'image**:
The rights standing of an image: where HAY2010's permission to display it comes from, the Preuve documentaire that backs that claim, and whether the image may appear publicly at all. It is either en attente, validés or retirés, and only validés lets an image illustrate a published page.
_Avoid_: licence, copyright, droits d'auteur, autorisation, clearance

## Site structure

**Rubrique**:
A top-level section of the site as the Référentiel éditorial enumerates it. There are nine: Accueil, À propos, Domaines d'activité, Nos réalisations, Nos moyens, Qualifications, Références & partenaires, Actualités and Contact. The main navigation is built from Rubriques.
_Avoid_: page, section, menu item, onglet

**Page utilitaire**:
A supporting page reached from the footer that is not a Rubrique and does not appear in the main navigation. There are three: Carrières, Mentions légales and Politique de confidentialité.
_Avoid_: rubrique, annexe, menu item

**Domaine d'activité**:
One of the six canonical business areas fixed by the Référentiel éditorial: Électricité & réseaux, Éclairage, Énergies renouvelables, Fourniture & intégration de solutions techniques, Froid & climatisation, Maintenance & rénovation. Each has its own page built on the same Trame.
_Avoid_: métier, service, pôle, expertise, activité on its own

**Prestation**:
A named service HAY2010 delivers inside a Domaine d'activité. A Prestation is described within that domain's page; it is never a Rubrique and never a Domaine d'activité.
_Avoid_: service, offre, sous-domaine

**Trame**:
The composition prescribed for a page type — the Blocs a Rubrique or Domaine d'activité page always carries. A Trame belongs to the page type, not to an individual page.
_Avoid_: template, layout, wireframe

**Bloc**:
A typed composition unit inside a Trame — the nine renderer-level Blocs are hero, section_header_group, basic_section, text_with_media, info_card_group, tab_switch, specs, gallery and tile_grid. A Bloc composes existing content kinds and is never a CMS block kind or an owner-composed page-builder module; the Trame order is code-owned. The owner accepted the Bloc vocabulary on 2026-12-14 (#156).
_Avoid_: block kind, composant, widget, module, section builder

**Carte de présence**:
The interactive geographic map on the Accueil and Contact **Rubriques** showing HAY2010's Rabat Siège social and the **Tracés d'intervention** of published completed **Réalisations**. It never displays **Chantiers en cours** or fabricated locations.
_Avoid_: Google Map, carte interactive, widget carte, plan d'accès

## Editorial objects

**Réalisation**:
A completed HAY2010 project presented as evidence of field experience, published either anonymously on the basis of an internal contract reference or nominatively with written client authorization. A project still being delivered is a Chantier en cours, never a Réalisation.
_Avoid_: référence, projet, case study

**Chantier en cours**:
A HAY2010 project being delivered, recorded with `projectStatus` = `en-cours` and publishable only when its engagement evidence — bon de commande, ordre de service or contrat, never a procès-verbal de réception — is recorded. It is not a Réalisation and never completed-work evidence; it appears only in the conditional « Chantiers en cours » band and on its own fiche, which says « En cours » and never shows a percentage, a progress bar, an unverified date, an unauthorised client name, a result or a testimonial. The owner accepted the term with #156.
_Avoid_: réalisation en cours, projet en cours, portfolio item, case study

**Tracé d'intervention**:
A street corridor or point location on the **Carte de présence** associated with a published **Réalisation**, optionally named and illustrated by site photographs with cleared **Droits sur l'image**.
_Avoid_: pin, marqueur, polyline, polygone, GeoJSON, site projet

**Qualification**:
A ministerial classification, agrément or professional credential held by HAY2010, recorded with its issuing body, sector, class, code, covered domain and validity dates, and backed by a mandatory Preuve documentaire.
_Avoid_: certification, diplôme, badge

**Référence client**:
A client or maître d'ouvrage whose engagement HAY2010 may cite publicly, subject to a recorded authorization to publish the organization's name and a separate authorization to display its logo.
_Avoid_: réalisation, témoignage, portfolio

**Logo client**:
A client organization's visual mark displayed in the Accueil trust strip, managed directly by HAY2010's Administrateur as an operational asset independently of a Phase 2 Référence client record.
_Avoid_: référence client, partenaire, badge

**Partenaire**:
An organization — supplier, manufacturer or institutional partner — whose collaboration with HAY2010 may be named publicly, subject to the same two-level name-and-logo authorizations as a Référence client.
_Avoid_: client, fournisseur on its own, sponsor

**Moyen**:
A human role or a physical asset — vehicle, lifting or earthmoving machinery, specialized tool — through which HAY2010 demonstrates operational capacity. A Moyen is shown only when it is owned or genuinely mobilized by HAY2010.
_Avoid_: prestation, équipement générique, stock photo

**Actualité**:
A structured company update published in the Actualités Rubrique in one of four formats: Chantier, Salon / Événement, Nouvel équipement or Partenariat. An Actualité is a corporate announcement, not journalism.
_Avoid_: article de presse, blog post, communiqué de presse

## Publication

**Publication decision**:
The answer to “may this content appear publicly now, and why not?” for a Rubrique (including a Page utilitaire), a Domaine d'activité, a Réalisation, an Actualité or an offre d'emploi. It is public when no condition blocks it; otherwise it is not public, with every unmet condition named as a blocker in a stable order. It is state required when the rules alone cannot decide because publication state is still needed; a failed state read is an error, not a decision.
_Avoid_: visibility flag, published boolean, gate check, publish status

**Published revision**:
The revision of a CMS document that the Administrateur explicitly published. A draft is never it: saving a newer draft does not replace the Published revision, and public presence and public content both read the Published revision.
_Avoid_: latest revision, live draft, current version

## Espace client

**Espace client**:
The private, read-only, French-first area of the HAY2010 website where invited Contacts client follow their Organisation client's Dossiers client and retrieve Documents partagés. It is strictly separate from the back office and from staff accounts.
_Avoid_: user dashboard, client portal, tableau de bord, espace membre, back office

**Contact client**:
An individual invited by HAY2010 and bound to one Organisation client, authorized to sign in to the Espace client while active. A Contact client is distinct from HAY2010 staff accounts (such as the Administrateur) and from a public Référence client record.
_Avoid_: user, utilisateur, client account, compte membre, administrateur

**Organisation client**:
A client company represented in the Espace client to scope access for its Contacts client, who share that organisation's view of its Dossiers client and Documents partagés. Company master data stays in Odoo. An Organisation client is distinct from a public Référence client or a Partenaire.
_Avoid_: tenant, compte entreprise, société, client on its own, référence client

**Dossier client**:
A request, quote or project recorded for an Organisation client in Odoo and presented read-only in the Espace client with its reference, title, status and latest update. It is distinct from a published Réalisation or a Chantier en cours on the public site.
_Avoid_: réalisation, chantier en cours, ticket, affaire, projet on its own

**Document partagé**:
A file recorded in Odoo and explicitly marked by HAY2010 as shared for a specific Dossier client so that active Contacts client of that Organisation client may retrieve it through the Espace client. Internal or unshared files are never Documents partagés, and it is distinct from an internal Preuve documentaire.
_Avoid_: pièce jointe, fichier interne, preuve documentaire, media, upload

## Delivery phases

**Phase 1**:
The first public release: five Rubriques (Accueil, À propos, Domaines d'activité, Nos réalisations, Contact), the three Pages utilitaires, French as the only public language, the verified Registre des faits baseline and fail-closed publication of every Élément conditionné.
_Avoid_: P1, MVP, lancement technique

**Phase 2**:
The enrichment release: Nos moyens, Qualifications and Références & partenaires go live under institutional navigation, the brochure becomes available, and a human-translated English version is introduced alongside the French site.
_Avoid_: P2, sprint, extension

**Phase 3**:
The later release: the Actualités Rubrique with its four guided formats, plus the study-only Odoo form-integration item.
_Avoid_: P3, roadmap item, backlog
