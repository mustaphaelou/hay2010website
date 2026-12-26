# Référentiel éditorial — HAY2010

**Statut :** référence canonique, arrêtée le 2026-11-28. Ce document est la source unique de la structure, de la voix éditoriale et de l'identité visuelle du site HAY2010. Toutes les spécifications et toutes les décisions d'implémentation ultérieures en découlent.

**Origine :** rédigé dans le dépôt à partir de la spécification [#46](https://github.com/mustaphaelou/hay2010website/issues/46) et de ses récits utilisateur. Aucun document source externe n'est joint : le présent fichier est l'artefact de référence, pas la copie d'un cahier des charges.

**Note visuelle (2026-12-19) :** l’identité visuelle du site web (palette, typographie, composants, imagerie) est révisée par l’[ADR-0009](../adr/0009-tesla-like-redesign.md) et sa [spécification de trame](../spec/tesla-like-trame.md). Le badge fourni, la structure éditoriale, le vocabulaire et les obligations de preuve ci-dessous restent en vigueur.

**Vocabulaire :** les termes employés ici sont ceux du [glossaire domaine racine](../../GLOSSARY.md). La gouvernance de la preuve est ratifiée par l'[ADR-0002](../adr/0002-referentiel-editorial-and-admin-evidence-governance.md). Les documents historiques du cahier des charges (comparaison et registre des écarts) ont été retirés du dépôt le 2026-12-05 ; l'[ADR-0001](../adr/0001-cahier-des-charges-governs-structure.md) conserve la trace de la décision supplantée.

---

## 1. Autorité et périmètre

Le Référentiel éditorial remplace le cahier des charges de novembre 2026 comme base structurante, éditoriale et visuelle. Il fixe :

- neuf **Rubriques** et leur répartition en **Phase 1 / Phase 2 / Phase 3** ;
- trois **Pages utilitaires** accessibles uniquement depuis le pied de page ;
- six **Domaines d'activité** canoniques et leurs slugs français figés ;
- la **Mission**, la **Vision** et quatre valeurs, ainsi que le ton institutionnel ;
- la palette bleu marine et le traitement photographique ;
- la gouvernance de la **Preuve documentaire** par l'**Administrateur** dans le back-office ;
- les quatre formats d'**Actualité** et la feuille de route en trois phases.

Le **Registre des faits** reste la seule autorité sur ce qui peut être affirmé, nommé ou publié. Le Référentiel éditorial décrit la forme et la structure ; il n'autorise aucune affirmation non vérifiée. Lorsque les deux sources se contredisent, le Registre des faits l'emporte sur la publication, et le Référentiel éditorial l'emporte sur la structure.

---

## 2. Mission, Vision, valeurs et voix

### Mission

HAY2010 étudie, installe, raccorde, met en service, entretient et rénove des installations électriques, d'éclairage, d'énergies renouvelables et de froid & climatisation pour des clients publics et privés. La Mission s'énonce avec des verbes techniques précis — étudier, installer, raccorder, mettre en service, maintenir, rénover — jamais avec des promesses générales.

### Vision

Devenir un partenaire technique de référence pour les infrastructures au Maroc, reconnu pour la fiabilité des ouvrages livrés, la sécurité des interventions et la durabilité des solutions mises en œuvre.

### Quatre valeurs

| Valeur | Portée éditoriale |
|---|---|
| **Fiabilité** | Engagements tenus, ouvrages vérifiés, données exactes ; aucune affirmation non prouvée. |
| **Qualité** | Conformité aux normes, préparation des dossiers, contrôle à la réception. |
| **Engagement** | Présence sur le terrain, suivi dans la durée, réponse aux besoins du client. |
| **Sécurité** | Consignation, protection du personnel, autorisation d'accès aux sites sensibles. |

### Voix éditoriale

La voix est institutionnelle, sobre et concrète, adaptée à un lecteur B2B (acheteur public, maître d'ouvrage, partenaire). Règles :

- phrases courtes, verbes techniques, chiffres uniquement lorsqu'ils sont vérifiés ;
- zéro superlatif invérifiable (« leader », « meilleur », « expert reconnu ») ;
- pas de ton promotionnel, pas de jargon inutile, pas de portrait journalistique ;
- les prestations se décrivent par ce qui est réellement réalisé, jamais par ce qui pourrait l'être ;
- les mentions légales (RC, ICE, forme juridique, capital social) restent confinées à la Page utilitaire **Mentions légales** ; le champ d'activité et les valeurs restent dans le corps de page.

Le bloc **Organisation & Direction** de la Rubrique **À propos** est facultatif et géré depuis le back-office. L'**Administrateur** ne publie un organigramme, un nom de dirigeant ou une photo d'équipe qu'après validation interne et autorisation signée pour chaque image. En l'absence de validation, le bloc est absent — aucun nom ni photo implicite.

Une brochure PDF institutionnelle, lorsqu'elle est téléversée par l'Administrateur, apparaît automatiquement sur **À propos**, **Contact** et dans le pied de page ; lorsqu'elle est absente, aucun lien ni emplacement vide n'est affiché.

---

## 3. Structure du site — neuf Rubriques

Les neuf **Rubriques** sont le niveau supérieur du site. Leurs slugs français sont figés avant toute implémentation ; ils ne changent pas en ajoutant l'anglais.

| Rubrique | Slug canonique | Phase | Rôle |
|---|---|---|---|
| Accueil | `/` | Phase 1 | Entrée du site, positionnement et accès aux Rubriques. |
| À propos | `/a-propos` | Phase 1 | Identité, Mission, Vision, valeurs, bloc Organisation & Direction facultatif. |
| Domaines d'activité | `/domaines-activite` | Phase 1 | Index des six Domaines d'activité, chacun sur sa page dédiée. |
| Nos réalisations | `/realisations` | Phase 1 | Preuve de terrain ; affichage progressif selon le nombre de Réalisations publiées. |
| Nos moyens | `/moyens` | Phase 2 | Moyens humains et matériels réellement détenus ou mobilisés. |
| Qualifications | `/qualifications` | Phase 2 | Classifications ministérielles et agréments de service public, isolés de Références & partenaires. |
| Références & partenaires | `/references-partenaires` | Phase 2 | Références client et Partenaires autorisés, avec gestion distincte du nom et du logo. |
| Actualités | `/actualites` | Phase 3 | Quatre formats d'Actualité encadrés, sans fonctionnalité de journal. |
| Contact | `/contact` | Phase 1 | Coordonnées vérifiées, demande d'information et de devis. |

Règles de navigation :

- **Phase 1** : cinq liens plats visibles — Accueil, À propos, Domaines d'activité, Nos réalisations, Contact. Aucun menu déroulant, aucun débordement à largeur bureau standard.
- **Phase 2 / Phase 3** : les Rubriques institutionnelles supplémentaires sont regroupées dans un menu déroulant léger sous **À propos**, afin que la barre reste lisible.
- Le français est la langue racine, sans préfixe. Une version anglaise traduite par une personne est réservée à la **Phase 2** sous un préfixe dédié, sans modifier les slugs français. Les jetons de mise en page restent compatibles avec les écritures de droite à gauche, sans traduction arabe dans cette phase.
- Aucune page « bientôt disponible » : une Rubrique non publiée est absente de la navigation et du pied de page.

---

## 4. Pages utilitaires

Ces trois **Pages utilitaires** ne sont pas des Rubriques et n'apparaissent pas dans la navigation principale. Elles sont accessibles uniquement depuis le pied de page.

| Page utilitaire | Slug canonique | Phase | Contenu |
|---|---|---|---|
| Carrières | `/carrieres` | Phase 1 | Postes ouverts et conseil de candidature par courriel uniquement, sans formulaire ni dépôt de CV. |
| Mentions légales | `/mentions-legales` | Phase 1 | Identité légale, RC, ICE, forme juridique et capital social ; aucun de ces identifiants dans le corps de page. |
| Politique de confidentialité | `/politique-de-confidentialite` | Phase 1 | Responsable de traitement, droits des personnes, conservations et sous-traitants. |

L'IF et le CNSS ne figurent pas dans ces pages sauf décision explicite de l'**Administrateur**.

---

## 5. Six Domaines d'activité

Les six **Domaines d'activité** canoniques, avec leurs slugs français figés :

| Domaine d'activité | Slug canonique | Contenu de référence |
|---|---|---|
| Électricité & réseaux | `/electricite-reseaux` | Réseaux HTA/MT et MT/BT, tableaux, distribution, protections, raccordement et mise en service. |
| Éclairage | `/eclairage` | Éclairage public et solutions lumineuses, poses de mâts et de luminaires. |
| Énergies renouvelables | `/energies-renouvelables` | Solutions solaires et énergies renouvelables, dans le périmètre réel confirmé. |
| Fourniture & intégration de solutions techniques | `/fourniture-integration-solutions-techniques` | Fourniture et intégration d'équipements, dans le catalogue réel confirmé. |
| Froid & climatisation | `/froid-climatisation` | Installations de froid et de climatisation et leur maintenance. |
| Maintenance & rénovation | `/maintenance-renovation` | Maintenance préventive et corrective, rénovation d'installations existantes. |

Chaque Domaine d'activité possède sa page dédiée, construite sur la même **Trame**. Les six domaines sont pré-modélisés dans le back-office avec une check-list de préparation à la publication :

- les domaines confirmés comme réels sont publiés dès la **Phase 1** ;
- les domaines non encore confirmés restent en brouillon jusqu'à ce que l'**Administrateur** vérifie la capacité opérationnelle réelle et les publie lui-même, sans déploiement de code ;
- un domaine sans preuve de capacité ne produit ni titre, ni lien, ni carte dans l'index.

Les **Prestations** (par exemple postes de transformation ou CFO/CFA) se décrivent à l'intérieur du Domaine d'activité qui les contient ; elles ne sont ni des Rubriques, ni des Domaines d'activité, ni des entrées de navigation.

---

## 6. Trame des pages

La **Trame** est fixée par type de page, non assemblée page par page.

**Trame d'un Domaine d'activité :** présentation et besoins ; Prestations confirmées ; méthodes, moyens et compétences ; photographies documentaires ; Réalisations associées ; appel à contact.

**Trame d'une Fiche Réalisation :** Contexte ; Interventions de HAY2010 ; Résultat ; données techniques publiables ; galerie d'images documentaires.

**Trame d'une Actualité :** intitulé, date, format, image autorisée, résumé, texte court, liens utiles.

Les blocs dont les éléments n'existent pas sont omis, jamais remplacés par un texte provisoire ou une image de substitution.

---

## 7. Gouvernance de la Preuve documentaire

### 7.1 Base fail-closed

Le site démarre en mode fermé, avec les seules valeurs vérifiées du **Registre des faits** : identité légale, « Plus de 10 ans d'expérience », siège confirmé à Rabat et boîte de contact confirmée. Ces valeurs de semence — identité légale vérifiée au registre (**O**) et valeurs **C** du libellé d'expérience, du siège/base à Rabat et du courriel public, dont la décision de confirmation est déjà enregistrée dans le [Registre des faits](../company/facts-register.md) (§2–§3, §11) — publient en **Phase 1** au titre de la base **fail-closed** (récit utilisateur 19), sans attendre une pièce complémentaire ni un déploiement. Les autres valeurs marquées **C** du registre restent soumises à la **Preuve documentaire** décrite dans leur ligne. Ne sont jamais publiés sans preuve : l'année 2004, « +20 ans », « ≈100 collaborateurs », des coordonnées non confirmées, des qualifications sans certificat, ni des noms de clients sans autorisation écrite.

Le contexte OMPIC est explicite : 2004 vs 2011 ne peut être tranché par une supposition. Les adresses contradictoires sont évitées ; une seule adresse vérifiée est publiée.

### 7.2 Élément conditionné

Tout **Élément conditionné** — chiffre, nom, coordonnée, qualification, image ou moyen — comporte dans le back-office :

1. une check-list de confirmation ;
2. un champ de source et de **Preuve documentaire** ;
3. un avertissement juridique contextuel (notamment le contexte OMPIC pour 2004 / 2011 et l'interdiction des adresses contradictoires).

L'**Administrateur** déverrouille chaque Élément conditionné après vérification. Aucun déverrouillage ne nécessite de modification de code ni de déploiement.

### 7.3 Tableau de bord de conformité

Le back-office s'ouvre sur un tableau de bord d'action, et non sur un panneau de lecture passive : il signale les validations de **Phase 1** manquantes, les qualifications proches de l'expiration et les autorisations d'image en attente, avec un lien direct vers chaque élément à traiter.

### 7.4 Qualifications

Chaque **Qualification** est enregistrée avec : organisme émetteur, secteur, classe, code, domaine couvert, date d'effet, date de validité, **Preuve documentaire** interne obligatoire et bascule facultative d'attestation publique. Une Qualification expirée est masquée automatiquement du site public dès sa date de validité dépassée ; l'Administrateur voit un avertissement 60 jours avant et un statut « expirée » dans le back-office.

### 7.5 Réalisations

Deux modes explicitement choisis par l'Administrateur :

- **Mode anonymisé** : référence de contrat ou de dossier interne obligatoire, identité du client masquée, aucune marque de client dans les photos ;
- **Mode nominatif** : autorisation client écrite obligatoire.

Affichage progressif sur **Nos réalisations** : zéro Réalisation publiée → repli honnête « Références sur demande » ; une ou plusieurs Réalisations → cartes et fiches détaillées ; au moins deux Domaines d'activité avec des projets publiés → onglets de filtre par domaine. Aucun seuil artificiel n'est introduit.

### 7.6 Références client, Partenaires et Moyens

Une **Référence client** et un **Partenaire** sont des enregistrements distincts, chacun avec deux niveaux d'autorisation : l'un pour publier le nom de l'organisation, l'autre pour afficher son logo. Sans autorisation de logo, le nom seul est affiché. Un **Moyen** — rôle humain ou actif matériel (véhicule, engin de levage ou de terrassement, outil spécialisé) — n'est publié que s'il appartient à HAY2010 ou est réellement mobilisé par elle.

### 7.7 Images et contact

Le workflow média distingue les photos de chantier appartenant à l'entreprise, les prises de vue sous licence, les marques de client et les personnes identifiables avec autorisation signée. Aucune image de banque d'images n'est présentée comme un projet HAY2010 ; aucune image non libérée ne peut être publiée.

Le formulaire **Contact & Devis** recueille : fonction, Domaine d'activité, lieu du projet, coordonnées, description et consentement à la protection des données. L'**Administrateur** l'active depuis le back-office après saisie du numéro de reçu CNDP F-211 ; avant cette saisie, seul le contact par courriel est proposé. En **Phase 2**, des pièces jointes techniques facultatives sont transmises par relais SMTP sans conservation dans une base de données ni un stockage d'objets.

---

## 8. Identité visuelle

La palette institutionnelle succède à l'identité monochrome antérieure :

- **bleu marine profond** comme couleur principale et surface structurante, harmonisé avec le bleu du badge HAY2010 existant ;
- **blanc net** et **gris clair** pour les fonds et les surfaces ;
- **orange du badge** comme accent discret, avec une variante cuivre sombre accessible pour les petits textes sur fond clair ;
- le **turquoise est exclu** de la palette d'accent ; le badge existant n'est pas redessiné ;
- **Poppins** et un espacement aéré sont conservés ;
- la photographie documentaire en couleurs naturelles remplace la désaturation monochrome : installations d'éclairage, équipements solaires et parc matériel doivent paraître authentiques ;
- en l'absence de photographie, un héros typographique bleu marine propre est utilisé, sans image de substitution.

Ces jetons valent pour le site, la brochure, les signatures de courriel et LinkedIn.

---

## 9. Actualités — quatre formats

La Rubrique **Actualités** (Phase 3) propose quatre formats guidés dans le back-office :

| Format | Usage |
|---|---|
| **Chantier** | Avancement ou livraison d'un ouvrage, sans nom de client non autorisé. |
| **Salon / Événement** | Participation à un salon ou à une rencontre professionnelle. |
| **Nouvel équipement** | Mobilisation d'un Moyen ou d'un nouvel outil réellement acquis. |
| **Partenariat** | Collaboration avec un Partenaire autorisé. |

Garde-fous de la loi 88-13 : aucune fonctionnalité de journal — pas d'auteur, de commentaire, de flux RSS, de rubrique éditoriale récurrente ni de ligne éditoriale journalistique ; une guidance annuelle sur le volume de publication reste applicable.

---

## 10. Feuille de route

### Phase 1 — socle public

- Cinq Rubriques visibles : Accueil, À propos, Domaines d'activité, Nos réalisations, Contact.
- Pages utilitaires Carrières, Mentions légales et Politique de confidentialité.
- Domaines d'activité confirmés publiés ; les autres restent en brouillon.
- Base **Registre des faits** fail-closed ; chaque Élément conditionné reste verrouillé tant que sa Preuve documentaire manque.
- Contact par courriel ; formulaire activable par l'Administrateur après F-211.
- Palette bleu marine, badge existant, photographie documentaire ou héros typographique.

### Phase 2 — enrichissement institutionnel

- **Nos moyens**, **Qualifications** et **Références & partenaires** rejoignent le menu déroulant institutionnel sous À propos.
- Qualifications avec attestation publique facultative et masquage automatique à l'expiration.
- Références client et Partenaires avec autorisations nom / logo distinctes.
- Brochure PDF apparaissant automatiquement quand elle est téléversée.
- Préfixe anglais pour les pages traduites par une personne, sans changement des slugs français.
- Pièces jointes techniques facultatives au devis, sans conservation des fichiers.

### Phase 3 — Actualités et étude

- Rubrique **Actualités** avec les quatre formats guidés et les garde-fous loi 88-13.
- Étude, à titre exploratoire uniquement, d'une connexion Odoo au formulaire ; aucun périmètre d'intégration n'est ajouté aux Phase 1 et Phase 2.

---

## 11. Références

- [Glossaire domaine racine](../../GLOSSARY.md)
- [ADR-0002 — Référentiel éditorial et gouvernance de la preuve par l'Administrateur](../adr/0002-referentiel-editorial-and-admin-evidence-governance.md)
- [ADR-0001 — Cahier des charges (supplanté par ADR-0002)](../adr/0001-cahier-des-charges-governs-structure.md)
