# Contenu attendu — Preuves documentaires à enregistrer par l’Administrateur

**Pour qui :** l’**Administrateur**, qui dépose les preuves et déverrouille les **Éléments conditionnés** dans le back-office. **À quoi sert ce document :** une seule liste, par **Phase 1 / Phase 2 / Phase 3**, de chaque élément encore masqué, avec la **Preuve documentaire** exacte à fournir, le champ du back-office où l’enregistrer, la surface qu’elle déverrouille et le statut constaté.

**Version :** ré-baselé le 2026-11-28 sous le [Référentiel éditorial](../spec/referentiel-editorial.md) et l’[ADR-0002](../adr/0002-referentiel-editorial-and-admin-evidence-governance.md). Le [glossaire domaine racine](../../GLOSSARY.md) fixe le vocabulaire ; le [Registre des faits](../company/facts-register.md) est la seule autorité sur ce qui peut être affirmé. Les règles de champs sont détaillées dans le [modèle de contenu et l’UX du back-office](../content/content-model.md).

> **Règle d’or : rien n’est « fait » tant que la Preuve documentaire n’est pas enregistrée dans le back-office et que l’Administrateur n’a pas déverrouillé l’Élément conditionné** — jamais par une modification de code ni un déploiement. Une preuve manquante ne se remplace pas par un texte approximatif : le repli honnête reste en place.

**Règles de lecture :**

- Chaque **Élément conditionné** porte une check-list de confirmation, un champ de source et de **Preuve documentaire**, et un avertissement juridique contextualisé. La publication est refusée tant que l’un des trois manque.
- Les états sont ceux constatés le 2026-11-28. Mettez à jour le **statut** et la **date** au fur et à mesure ; les décisions, elles, restent dans les documents de référence cités.
- Le repli d’un élément encore masqué est « Références sur demande. », sans nom de client, sans logo et sans personne identifiable.
- **Photographie :** seules des images documentaires **en couleurs naturelles** de vrais sites, installations, équipements solaires et actifs de HAY2010 sont acceptées. Aucune image de banque n’est présentée comme un ouvrage de l’entreprise. Avant publication, enregistrez licence ou cession, autorisation écrite du site, libération signée de toute personne identifiable (loi 09-08) et permission du titulaire de marque pour tout logo ou marque visible (loi 17-97). Tant qu’aucune photographie vérifiée n’est téléversée, le héros reste typographique bleu marine ([direction de marque](../brand/brand-direction.md) §2.5).

---

## 1. Phase 1 — socle public, bloquant avant ouverture publique

| Élément conditionné | Preuve documentaire exacte | Où l’Administrateur l’enregistre dans le back-office | Surface déverrouillée | Statut |
|---|---|---|---|---|
| **Identité légale : adresse et gérant** | Extrait RC (modèle 7) ou fiche OMPIC détaillée établissant l’adresse et le mandat ; vérifier **RC 87305** — jamais le **RC 517** d’une entité *radiée* ; une seule adresse vérifiée | `companyIdentity.identiteLegale` (champ source / preuve) | **Mentions légales**, ligne légale du pied de page, JSON-LD ; nom et titre du gérant seulement dans le bloc **Organisation & Direction** | `[ ]` En attente |
| **Agréments ONEE** | Les **deux** certificats : **EE HTA-BT** (02/10/2023 – 30/09/2028) et **HTA-BT3** (25/03/2026 – 31/03/2029), avec le libellé exact du Registre des faits ; **aucune ligne HTA-BT0**, qui appartient à une autre société | Deux fiches `qualifications.internalProof`, puis `aPropos.agrementsBlock` | Bloc d’agréments de **À propos** et de **Nos réalisations** ; Rubrique **Qualifications** en Phase 2 | `[ ]` Approuvés, certificats non versés |
| **Propriété du logo HAY2010** | Confirmation écrite de propriété ou licence du designer, fichiers sources, licence de prise de vue | `companyIdentity` (preuve de marque) et champs de droits du média (`rightsReference`) | En-tête, pied de page, métadonnées ; aucune image de démonstration | `[ ]` En attente |
| **Boîtes `contact@` et `donnees@`** | Création en cPanel **et test d’envoi et de réception** pour chacune | `companyIdentity.coordonnees` (référence du test) | Pied de page, **Contact**, Pages utilitaires légales, JSON-LD | `[ ]` Approuvées, non créées ni testées |
| **Boîte `no-reply@`** | Création et test d’envoi ; surveillance des rebonds ; jamais publiée | `companyIdentity.cndpReceipts.f211` (référence de la boîte) | Boîte technique d’envoi du formulaire et des courriels transactionnels | `[ ]` À faire |
| **Déclaration CNDP F-211** (contact et devis par formulaire et courriel) | Numéro et date vérifiés au registre public, référence de déclaration, check-list complétée, avis relu | `companyIdentity.cndpReceipts.f211` | Active **Contact & Devis** ; avant saisie, **Contact** reste en courriel seul avec l’avis court | `[ ]` Non déposée |
| **Autorisation CNDP F-113** et consentement candidat | Autorisation RH vérifiée et document de consentement du candidat | `companyIdentity.cndpReceipts.f113` | Publie `recrutement@` et l’invitation à envoyer un CV sur **Carrières** ; aucun formulaire ni dépôt de CV | `[ ]` À faire |
| **Déclaration CNDP F-118** (transferts Cloudflare, R2, hébergeur) | Référence de dépôt ou d’autorisation | `companyIdentity.cndpReceipts.f118` | Lancement public ; ce n’est **pas** une dépendance du formulaire | `[ ]` Non déposée |
| **Déclaration CNDP F-214** (cookies et mesure d’audience) | Référence de dépôt, seulement si une analytique est activée | `companyIdentity.cndpReceipts.f214` | Cloudflare Web Analytics ; aucune analytique au lancement | `—` Non applicable au lancement |
| **Relecture juridique des Pages utilitaires légales et des avis** | Référence de relecture du conseil | `legalPages.legalReviewed` + `legalReviewRef` | **Mentions légales**, **Politique de confidentialité**, avis de formulaire | `[ ]` À planifier |
| **Téléphone, horaires, carte et réseaux sociaux** | Pièces de vérification, ou décision explicite d’omission définitive | `companyIdentity.coordonnees` | Pied de page, **Contact**, JSON-LD ; masqués tant que la décision n’est pas enregistrée | `[ ]` Omis pour l’instant |
| **Chiffres clés non vérifiés** : 2004, 2011, « +20 ans », « ≈100 collaborateurs », couverture nationale, états financiers | Chiffres audités ou pièces internes vérifiables, **et** décision explicite de l’**Administrateur** ; le conflit OMPIC **2004 / 2011** reste affiché dans l’avertissement | `companyIdentity.chiffresCles` | **Accueil**, **À propos** ; libellé approuvé : « Plus de 10 ans d’expérience » | `[ ]` Interdits sans preuve |
| **IF et CNSS** | Document DGI ou source vérifiée **et** décision explicite de l’**Administrateur** | `companyIdentity.mentionsLegalesScope` | **Mentions légales** uniquement ; omis par défaut | `[ ]` Omis par défaut |
| **Domaines d’activité confirmés comme réels** | Preuve de capacité réelle par contrats, marchés ou attestations ; Prestations confirmées | `domaines.readiness` + `domaines.capacityProof` | Index **Domaines d’activité** et pages dédiées ; les Domaines non confirmés restent en brouillon | `[ ]` À confirmer |
| **Inventaire des projets** | Référence interne de contrat ou de dossier avec pièce : objet, acheteur interne, lieu, année, montant interne, contrat ou réception | `realisations.internalReference` (les deux Modes) | Cartes et **Fiches Réalisation** en **Mode anonymisé** ; le nom du client exige l’autorisation du Mode nominatif | `[ ]` En attente |
| **Photographies de chantier et de moyens** | Licence ou cession, autorisation écrite du site, libérations signées des personnes, permission client / marque ; texte alternatif en français | Workflow média : `rightsReference`, `releaseReference`, `siteAuthorizationRef` | Galeries des Domaines et des Réalisations, héros ; sinon cartes typographiques et héros bleu marine | `[ ]` Manquant |
| **Relecture du contenu initial** (français, faits) | Décision de l’**Administrateur** consignée après comparaison au Registre des faits | Champs des globals et des six Domaines dans le back-office | Toutes les surfaces de Phase 1 | `[ ]` À faire |

### Rappel des 12 actions du Registre des faits (§9)

| # | Action de l’Administrateur | Renvoi dans ce document |
|---|---|---|
| 1 | Extrait RC / fiche OMPIC détaillée | Phase 1, ligne 1 |
| 2 | Deux certificats ONEE | Phase 1, ligne 2 |
| 3 | Téléphone, horaires, carte, réseaux sociaux : confirmer ou omettre | Phase 1, ligne 11 ; Phase 2, lignes 11–12 |
| 4 | Créer et tester les boîtes, puis enregistrer les reçus CNDP | Phase 1, lignes 4–9 |
| 5 | Autorisations écrites clients, logos, personnes, témoignages | Phase 1, ligne 16 ; Phase 2, lignes 3–5 |
| 6 | Confirmer « Énergies renouvelables » comme activité réelle | Phase 2, ligne 6 |
| 7 | Confirmer la propriété du logo et fournir les éléments de marque | Phase 1, ligne 3 |
| 8 | Inventaire des projets | Phase 1, ligne 15 ; Phase 3, ligne 3 |
| 9 | Vérifier le renouvellement MHVP après le 03/03/2026 | Phase 2, ligne 2 |
| 10 | Offres d’emploi en cours ou absence confirmée | Phase 2, ligne 13 |
| 11 | Décider explicitement de l’IF et du CNSS | Phase 1, ligne 13 |
| 12 | Documenter une couverture nationale confirmée | Phase 1, ligne 12 |

---

## 2. Phase 2 — enrichissement institutionnel

| Élément conditionné | Preuve documentaire exacte | Où l’Administrateur l’enregistre dans le back-office | Surface déverrouillée | Statut |
|---|---|---|---|---|
| **Moyens humains et matériels** | Inventaire RH et inventaire des engins, véhicules et outils ; pièce de propriété ou de mobilisation réelle ; photographies libérées de l’équipement réel | `moyens.ownership` + `proofRef`, galerie du Moyen | Rubrique **Nos moyens** ; aucun actif de démonstration ni image générée | `[ ]` Manquant |
| **Qualifications ministérielles** (dont MHVP renouvelé) | Certificat de l’organisme émetteur : organisme, secteur, classe, code, domaine couvert, date d’effet et date de validité ; attestation publique facultative | `qualifications.internalProof` | Rubrique **Qualifications** ; masquage automatique à l’expiration, avertissement à 60 jours et statut « expirée » dans le back-office | `[ ]` À vérifier |
| **Noms de Références client** | Autorisation écrite du nom, une par organisation ; une mention de marché public ne vaut pas autorisation | `referencesClients.nameAuthorization` + `nameAuthorizationRef` | Nom affiché dans **Références & partenaires** ; la fiche ne publie pas sans cette autorisation | `[ ]` Aucune |
| **Logos de Références client et de Partenaires** | Autorisation du client **et** du titulaire de la marque (loi 17-97, art. 154/201) ; aucun logo emprunté à une source publique | `logoAuthorizationRef` + `trademarkPermissionRef` | Logo affiché ; **sinon affichage en texte seul**, sans emplacement vide | `[ ]` Aucune |
| **Noms de Partenaires** | Autorisation écrite du nom, distincte de celle de la Référence client | `partenaires.nameAuthorization` + référence | Bloc **Partenaires** de la Rubrique **Références & partenaires** | `[ ]` Aucune |
| **Domaine Énergies renouvelables** | Périmètre écrit et preuves de capacité réelle (contrats, attestations) | `domaines.readiness` + `capacityProof` du Domaine | Page du Domaine et carte d’**Accueil** ; sinon le Domaine reste en brouillon | `[ ]` Conditionné |
| **Domaine Fourniture & intégration de solutions techniques** | Catalogue réel et autorisations de distribution / de marque | `domaines.readiness` + `capacityProof` du Domaine | Page du Domaine ; aucune Prestation présentée comme Rubrique | `[ ]` Conditionné |
| **Adresse comme point d’accueil** (carte et horaires) | Confirmation écrite que l’adresse est un point d’accueil et autorisation d’affichage | `companyIdentity.coordonnees` | Page **Contact** | `[ ]` Omis |
| **Décision définitive : téléphone et réseaux sociaux** | Pièces de vérification, ou décision d’omission définitive | `companyIdentity.coordonnees` | Pied de page, **Contact**, JSON-LD | `[ ]` Omis provisoirement |
| **Offres d’emploi en cours** | Liste des postes (intitulé, contrat, lieu, résumé, description, clôture) ou confirmation qu’il n’y en a pas ; décision « courriel uniquement » | Collection `jobs` et `companyIdentity.cndpReceipts.f113` | Page utilitaire **Carrières** ; aucun formulaire ni CV en ligne | `[ ]` À fournir |
| **Brochure PDF institutionnelle** | PDF de la brochure, avec titre, version et date de téléversement | `companyIdentity.brochure.pdf` | Apparaît automatiquement sur **À propos**, **Contact** et dans le pied de page ; **aucun lien ni emplacement vide quand elle est absente** | `[ ]` À fournir |
| **Pièces jointes techniques au devis** | Reçu F-211 enregistré, décision d’activation, analyse anti-virus et limites de taille et de type | `companyIdentity.cndpReceipts.f211` (check-list) et dossier CNDP | Pièces transmises par relais SMTP **sans conservation** en base ni en stockage d’objets | `[ ]` Non activé |
| **Traduction anglaise humaine** | Traduction livrée par une personne, validation écrite du propriétaire et décision de Phase 2 — ce n’est pas un **Élément conditionné**, mais une décision de phase | Dossier de décision hors back-office ; l’**Administrateur** publie les pages depuis le back-office | Pages traduites sous le préfixe anglais réservé, sans modifier les slugs français | `[ ]` Aucune traduction, aucun budget |

---

## 3. Phase 3 — Actualités et étude exploratoire

| Élément conditionné | Preuve documentaire exacte | Où l’Administrateur l’enregistre dans le back-office | Surface déverrouillée | Statut |
|---|---|---|---|---|
| **Première Actualité** et suivantes | Référence de relecture juridique (`legalReviewed` + `legalReviewRef`) ; image autorisée si présente | Collection `actualites` | Rubrique **Actualités** avec les quatre formats guidés : **Chantier**, **Salon / Événement**, **Nouvel équipement**, **Partenariat** | `[ ]` Aucune Actualité |
| **Volume annuel des Actualités** | Décision enregistrée : six **Actualités** par an maximum, avertissement à cinq ; aucun auteur, commentaire, flux RSS ni ton journalistique (loi 88-13) | Règle de la collection `actualites` | Rubrique **Actualités**, sans fonctionnalité de journal | `[ ]` Règle en place, contenu à venir |
| **Réalisations suivantes** | Pour chaque fiche : référence interne de contrat ou de dossier, Mode choisi, autorisation client écrite en **Mode nominatif**, droits d’image ; **aucun seuil sur le nombre d’études de cas** | Collection `realisations` : `internalReference`, `mode`, `clientAuthorizationRef`, galerie | Cartes et **Fiches Réalisation** dès la première ; onglets de filtre à partir de deux **Domaines d’activité** publiés | `[ ]` En attente |
| **Étude Odoo** | Aucune étude engagée, aucune connexion : élément à visée exploratoire uniquement | Dossier de décision hors back-office | **Phase 3**, étude seulement ; aucun périmètre ajouté aux Phase 1 et Phase 2 | `—` Étude seulement |

---

## 4. Traduction : la règle d’approbation

- Le site est **français à la racine**, sans préfixe, et le demeure en Phase 1. L’anglais est réservé à la **Phase 2** et suppose une **traduction humaine professionnelle** — jamais une traduction automatique.
- Preuve attendue : traduction livrée, **validation écrite du propriétaire** et décision de phase. Tant qu’elles manquent, les pages traduites ne sont pas publiées.
- Le préfixe anglais est distinct et ne modifie aucun slug français ; aucun `/fr/` n’est introduit. Les règles de mise en page compatibles avec une écriture de droite à gauche sont conservées, sans traduction arabe dans cette phase.

---

## 5. Ce que le dépôt ne peut pas fournir seul

Ces éléments sont des **actions humaines ou externes**, pas des **Preuves documentaires** du back-office. Ils restent donc ouverts même quand le tableau de bord de conformité est vert :

- [ ] séance de formation de 2 h enregistrée et sign-off ([formation](formation.md)) ;
- [ ] fiche de propriété signée et accès réellement transférés ([ownership](ownership.md)) ;
- [ ] déploiement et vérifications sur le staging réel, restauration testée ([étapes externes](../ops/external-steps.md), [runbook](../ops/runbook.md)) ;
- [ ] dépôts CNDP F-211, F-113, F-214 et F-118 avec récépissés ([déclarations et conformité](../legal/cndp-filings-launch-compliance.md)) ;
- [ ] relecture juridique des Pages utilitaires légales et des avis ([pages légales](../legal/analytics-consent-legal-pages.md)) ;
- [ ] audit de la Phase 1 (ticket #33, `docs/build/p1-audit.md`), à lire avant toute ouverture publique.

Les documents historiques du cahier des charges ont été retirés du dépôt le 2026-12-05 ; l’[ADR-0001](../adr/0001-cahier-des-charges-governs-structure.md) conserve la décision supplantée et l’[ADR-0002](../adr/0002-referentiel-editorial-and-admin-evidence-governance.md) fait autorité : aucune décision nouvelle ne doit s’appuyer sur le cahier des charges.

---

## 6. Références

- [Référentiel éditorial](../spec/referentiel-editorial.md) · [ADR-0002](../adr/0002-referentiel-editorial-and-admin-evidence-governance.md) · [glossaire domaine racine](../../GLOSSARY.md).
- [Registre des faits](../company/facts-register.md) §9 (actions de l’Administrateur) · [guide de l’Administrateur](guide-editeur.md).
- [Architecture de l’information](../content/information-architecture.md) · [modèle de contenu et UX du back-office](../content/content-model.md) · [stratégie des réalisations](../content/realisations-strategy.md).
- [Direction de marque](../brand/brand-direction.md) · [formulaires contact et carrières](../forms/contact-careers-forms.md).
