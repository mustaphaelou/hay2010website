# HAY2010 — Registre des faits publishables et identité légale

**Statut :** référence canonique pour ce qui peut être affirmé, nommé ou publié ; ré-baselé le 2026-11-28 sous [ADR-0002](../adr/0002-referentiel-editorial-and-admin-evidence-governance.md).
**Autorité :** le [Référentiel éditorial](../spec/referentiel-editorial.md) régit la structure, la voix et l'identité visuelle ; le présent **Registre des faits** régit seul la publication et constitue la base **fail-closed** de la **Phase 1**. Les termes employés sont ceux du [glossaire domaine racine](../../GLOSSARY.md).
**Objet :** source unique pour la copie, le pied de page, les Pages utilitaires légales et les données structurées. Si un fait n'est pas dans la base vérifiée (§3), il ne va pas sur le site tant que l'**Administrateur** n'a pas enregistré la **Preuve documentaire** qui le déverrouille.

> **Règle d'or :** la base vérifiée OMPIC / ONEE est semée en Phase 1 sans intervention de code. Tout le reste est un **Élément conditionné** : masqué par défaut, déverrouillé par l'**Administrateur** dans le back-office après check-list et **Preuve documentaire** — jamais par un indicateur código, jamais par un déploiement.

**Historique des décisions :** identité et périmètre confirmés en session le 2026-11-08 ; boîtes de courriel approuvées le 2026-11-09 ([#10](https://github.com/mustaphaelou/hay2010website/issues/10), [#12](https://github.com/mustaphaelou/hay2010website/issues/12)) ; ONEE re-vérifié en direct le 2026-11-09 ([#6](https://github.com/mustaphaelou/hay2010website/issues/6)) ; gouvernance de la preuve transférée à l'**Administrateur** par [ADR-0002](../adr/0002-referentiel-editorial-and-admin-evidence-governance.md) le 2026-11-28 ; localisation cartographique du siège social confirmée le 2026-12-26 (sans horaires d'accueil public ni téléphone) ; publication des six Domaines d'activité et adoption du contenu éditorial du PDF du propriétaire confirmées le 2026-12-27 (année de création, chiffres clés, qualifications et références restent non publiés). Les décisions historiques sont conservées en §11.

---

## 1. Gouvernance de la preuve (ADR-0002)

| Responsabilité | Avant | Sous ADR-0002 |
|---|---|---|
| Base de démarrage | Faits confirmés en session, barrières codedées | **Base vérifiée du Registre des faits** (OMPIC, ONEE, boîtes de contact approuvées) semée **fail-closed** en **Phase 1** |
| Collection des preuves | Propriétaire → développeur → constante de code | **Administrateur** enregistre chaque **Preuve documentaire** dans le back-office |
| Déverrouillage d'un fait | Modification de code + déploiement | Check-list de confirmation + champ source/preuve + avertissement juridique contextualisé, puis publication par l'**Administrateur** — sans code ni déploiement |
| Suivi | Panneau de lecture passif | Tableau de bord de conformité actionnable : validations **Phase 1** manquantes, **Qualifications** proches de l'expiration, autorisations d'image en attente |

L'**Administrateur** travaille dans le global back-office réservé à l'identité de l'entreprise, aux chiffres clés et aux coordonnées (prévu par le [Référentiel éditorial](../spec/referentiel-editorial.md) §7.1–7.2). Chaque **Élément conditionné** y porte : (1) une check-list de confirmation, (2) un champ de source et de **Preuve documentaire**, (3) un avertissement juridique — notamment l'ambiguïté OMPIC **2004 / 2011** et l'interdiction des adresses contradictoires. Le registre ci-dessous décrit **quoi** publier et **sur quelles preuves** ; le back-office est le **lieu** où la preuve est déposée et l'état changé. Le développeur fournit l'interface et les garde-fous de schéma, il ne décide d'aucune publication.

Conséquence pour la lecture de ce document : les codes **O / C / S / G** du §2 décrivent un **état de vérification**, pas des indicateurs de code. Un « **G** » est un **Élément conditionné** masqué, pas une constante à modifier.

---

## 2. Statut de vérification et règle de publication

| Code | Signification | Publication |
|---|---|---|
| **O** | Officiel — registre public, autorité ou acheteur public, capturé à la date indiquée | Oui, tel qu'écrit ; fait partie de la base **fail-closed** de **Phase 1** |
| **C** | Confirmé — décision de l'**Administrateur** déjà enregistrée dans le présent registre (§11). Deux cas : **semence vérifiée** (libellé d'expérience, siège/base à Rabat, courriel public), dont la décision consignée vaut preuve de vérification pour la **Phase 1** ; ou fait dont la **Preuve documentaire** formelle reste à déposer | **Semence vérifiée : oui** dès la **Phase 1**, comme base **fail-closed** (récit utilisateur 19), sans attendre le dépôt de la pièce ni un déploiement. **Autre cas : non** — l'**Élément conditionné** reste masqué jusqu'au dépôt de la preuve par l'**Administrateur** |
| **S** | Autodéclaré — copie commerciale ou profil social, sans preuve indépendante | Uniquement comme positionnement, jamais comme fait légal, et seulement avec le libellé approuvé |
| **G** | **Élément conditionné** — non confirmé, contredit, ou sans autorisation écrite | **Non** — masqué sur la copie, le pied de page, les Pages utilitaires, les métadonnées et les données structurées jusqu'au déverrouillage par l'**Administrateur** |

Tout ce qui n'est pas énuméré en §3 est un **Élément conditionné** (§4). Le registre est volontairement plus étroit que la recherche publique, qui peut contenir des pistes non vérifiées.

---

## 3. Base vérifiée — semence fail-closed de Phase 1

Les valeurs **O** et les valeurs **C** qualifiées de *semence vérifiée* ci-dessous (libellé d'expérience, siège/base à Rabat, courriel public) sont publiées telles qu'écrites dès la **Phase 1** : l'identité légale est vérifiée au registre public et la décision de l'**Administrateur** qui confirme ces trois valeurs est déjà enregistrée ici (§11). Elles constituent la base **fail-closed** du lancement (récit utilisateur 19), sans modification de code ni déploiement. Pour les autres lignes marquées **C**, la **Preuve documentaire** décrite dans leur ligne reste requise avant publication : la présente clarification ne s'applique qu'aux valeurs de la semence énumérées au §7.1 du [Référentiel éditorial](../spec/referentiel-editorial.md). Aucune affirmation non vérifiée (§4) n'est concernée : 2004, « +20 ans », « ≈100 collaborateurs », téléphone, horaires, réseaux sociaux et qualifications sans certificat restent masqués.

### 3.1 Identité légale et périmètre des identifiants

| Fait | Valeur à publier | Statut | Source et date | Où il peut apparaître |
|---|---|---|---|---|
| Dénomination légale | **SOCIETE HAY 2010** | **O** | Fiche OMPIC DirectInfo `2244319` (2026-11-08) ; recherche RC du Ministère de la Justice, requête « HAY 2010 » (2026-11-08) | **Page utilitaire Mentions légales**, ligne légale du pied de page, champ JSON-LD `legalName` uniquement — jamais dans le corps commercial |
| Marque / logotype | **HAY2010** | **C** | Brief projet et map ; confirmation du propriétaire (2026-11-08) | Logotype, corps de page, métadonnées, identifiants sociaux une fois créés |
| Forme juridique | **Société à responsabilité limitée (SARL)** | **O** | Fiche OMPIC (2026-11-08) | **Mentions légales** uniquement |
| Registre du commerce | **RC 87305 — Tribunal de commerce de Rabat** | **O** | Fiche OMPIC (2026-11-08) ; recherche RC Ministère de la Justice (2026-11-08) | **Mentions légales** ; JSON-LD `identifier` |
| ICE | **001459327000056** | **O** | Fiche OMPIC (2026-11-08) ; concordance avec la fiche de recherche (2026-11-04) | **Mentions légales** ; JSON-LD `identifier` |
| Capital social | **15 000 000 MAD** | **O** | Fiche OMPIC (2026-11-08) ; recherche RC Ministère de la Justice (2026-11-08) ; Charika (2026-11-08) | **Mentions légales** uniquement |
| Siège social | **Local N° 21, Hay El Manzeh, Hay Er-Riad, Rabat — Maroc** | **C** — semence vérifiée (décision du propriétaire 2026-11-08 enregistrée §11) | Confirmation du propriétaire (2026-11-08) ; fiche Charika (2026-11-08) ; cohérent avec l'événement de transfert de siège du 11/03/2026. L'extrait RC reste à enregistrer comme **Preuve documentaire complémentaire**, sans bloquer la publication de la base Rabat en **Phase 1**. | **Mentions légales**, bloc contact du pied de page, JSON-LD `address`, page Contact |
| Localisation cartographique du siège (**Carte de présence**) | **Local N° 21, Hay El Manzeh, Hay Er-Riad, Rabat — Maroc** (repère « Siège social », sans horaires d'accueil public) | **C** — semence vérifiée (décision du propriétaire 2026-12-26 enregistrée §11) | Confirmation du propriétaire (2026-12-26) ; coordonnée ajustable par l'**Administrateur** dans le back-office ; voir [ADR-0014](../adr/0014-first-party-pmtiles-presence-map.md) et [la spécification Carte de présence](../spec/presence-map.md) | **Carte de présence** sur **Accueil** et page **Contact** |
| Gérant | **Rahhal Essamlali — Gérant** | **C** | Confirmation du propriétaire (2026-11-08) ; autodéclaration LinkedIn (2025/2026). Extrait RC à enregistrer. **Nom et titre seulement ; pas de photo, pas de citation.** | Bloc facultatif **Organisation & Direction** de la Rubrique **À propos**, après validation interne ; jamais de page `/mot-du-gerant` ni de bloc témoignage |
| Courriel public | **contact@hay2010.ma** | **C** — semence vérifiée : boîte de domaine approuvée le 2026-11-09 (décision enregistrée §11) ; création et test à enregistrer comme preuve complémentaire | Confirmation du propriétaire ; la boîte Gmail historique reste un repli privé | Pied de page, page Contact, Mentions légales, politique de confidentialité, JSON-LD `email` |
| Site | **https://hay2010.ma** | **C** | Domaine du projet ; DNS suivi par [#15](https://github.com/mustaphaelou/hay2010website/issues/15) | URL canonique, métadonnées, JSON-LD `url` |
| Base | **Rabat — Maroc** | **C** — semence vérifiée (décision du propriétaire 2026-11-08 enregistrée §11) | Siège social ; région des marchés publics (Rabat-Salé-Kénitra) ; confirmation de l'adresse | Page Contact, pied de page, JSON-LD `address` |

**Périmètre légal :** la dénomination officielle **SOCIETE HAY 2010**, le **RC 87305**, l'**ICE**, la forme **SARL** et le capital **15 000 000 MAD** sont **confinés à la Page utilitaire Mentions légales** (et, pour les champs prévus ci-dessus, à la ligne légale du pied de page et aux champs JSON-LD). Ils ne figurent **jamais dans le corps commercial** des Rubriques, des pages **Domaine d'activité** ou des fiches **Réalisation** : le corps utilise la marque **HAY2010**. L'**IF** et le **CNSS** sont **omis** sauf décision explicite de l'**Administrateur** (§4).

**Ne pas publier comme fait commercial :** la date d'immatriculation (26/09/2011) présentée comme une date de création ; le statut « En activité » comme argument marketing ; l'IF ; le libellé d'activité du registre copié dans le corps de page.

### 3.2 Faits métier et libellés approuvés

| Fait / affirmation | Libellé approuvé | Statut | Source et date | Où |
|---|---|---|---|---|
| Expérience, sans millésime | **« Plus de 10 ans d'expérience »** | **C** — semence vérifiée (décision du propriétaire 2026-11-08 enregistrée §11) | Décision du propriétaire (2026-11-08) : aucun millésime ; l'entité légale est immatriculée le 26/09/2011 et 2004 n'est pas démontrable | Intro d'Accueil, À propos, métadonnées |
| Prestations de lancement | **Éclairage public · Réseaux HTA/MT & MT/BT · Postes de transformation · CFO/CFA** | **C** | Périmètre projet [#2](https://github.com/mustaphaelou/hay2010website/issues/2) ; annonces et marchés publics (recherche 2026-11-04) | Bande prestations d'Accueil, page Domaines d'activité, pied de page, JSON-LD `knowsAbout` si utilisé |
| Six **Domaines d'activité** canoniques | Électricité & réseaux · Éclairage · Énergies renouvelables · Fourniture & intégration de solutions techniques · Froid & climatisation · Maintenance & rénovation | **C** — taxonomie et périmètre confirmés par décision du propriétaire du 2026-12-27 | [Référentiel éditorial](../spec/referentiel-editorial.md) §5 ; [glossaire domaine racine](../../GLOSSARY.md) ; document éditorial HAY2010 et décision du propriétaire (2026-12-27) | Les six pages **Domaines d'activité** sont publiées depuis le 2026-12-27 ; leurs prestations suivent le document éditorial. Les chiffres clés, l'année 2004, l'effectif et les qualifications restent conditionnés (§4). |
| Agréments **ONEE** | **« Agréments ONEE — EE HTA-BT : études des électrifications HTA-BT souterraines, BT aériennes et souterraines et bâtiment (02/10/2023 – 30/09/2028) ; HTA-BT3 : construction des réseaux HTA-BT (sans plafond) (25/03/2026 – 31/03/2029) »** | **O** (liste ONEE) / **C** (décision de publication) | Liste des entrepreneurs agréés ONEE, entrée « HAY 2010 », p. 27, re-vérifiée en direct le 2026-11-09 | Bloc agréments de **À propos** et de **Nos réalisations** ; Rubrique **Qualifications** en **Phase 2**. Publication après enregistrement des **deux** certificats comme **Preuves documentaires** par l'**Administrateur**. **Aucun agrément ONEE ne couvre les branchements HTA ni les postes HTA/BT pour HAY 2010 ; la ligne HTA-BT0 appartient à HAMZA ANAS ELECTROMECANIQUE et n'est jamais attribuée à HAY 2010.** |
| Références | **« Références sur demande »** | **C** | Décision du propriétaire (2026-11-08) : aucune autorisation à ce jour | **Nos réalisations**, teaser d'Accueil, pied de page |
| Ligne du représentant légal | **« Gérant : Rahhal Essamlali »** | **C** | Confirmation du propriétaire (2026-11-08) | Bloc facultatif **Organisation & Direction** de **À propos** uniquement |

**Ne pas utiliser :** « entreprise agréée » sans nommer l'ONEE et le périmètre ; « certifié », « ISO », « leader », « n°1 », « partenaire officiel », « depuis 2004 », « depuis 2011 », « créée en 2004 », « plus de 20 ans ». Les actifs de marque restent un **Élément conditionné** tant que la propriété n'est pas enregistrée ([#4](https://github.com/mustaphaelou/hay2010website/issues/4)).

### 3.3 Canaux de contact — boîtes de domaine vérifiées

| Canal | Valeur | Statut | Note |
|---|---|---|---|
| Courriel général public | **contact@hay2010.ma** | **C** — boîte de domaine approuvée le 2026-11-09 ; création/test à enregistrer | Canal public de la **Phase 1** une fois la boîte créée et testée ; remplace le Gmail dans le pied de page, la page Contact, les Mentions légales, la politique et le JSON-LD |
| Courriel protection des données | **donnees@hay2010.ma** | **C** — approuvée le 2026-11-09 ; création/test à enregistrer | Contact loi 09-08 ; publié dans la politique et les avis de formulaire après création/test ; condition de lancement public |
| Courriel recrutement | **recrutement@hay2010.ma** | **C** — approuvée le 2026-11-09 ; usage public conditionné à F-113 | À créer et utiliser en préproduction ; publication sur la Page utilitaire **Carrières** seulement après que l'**Administrateur** a enregistré l'autorisation F-113. **Courriel uniquement** : aucun formulaire de candidature, aucun dépôt de CV ([#12](https://github.com/mustaphaelou/hay2010website/issues/12)) |
| Expéditeur de service | **no-reply@hay2010.ma** | **C** — boîte technique, jamais publique | Notifications du formulaire et courriels transactionnels ; `Reply-To` porte l'expéditeur. Ne jamais publier ; surveiller les rebonds |
| Repli Gmail | **ste.hay2010@gmail.com** | **C** | Repli privé et récupération de compte ; **jamais publié** sur le site, les Pages utilitaires légales, le JSON-LD ou les métadonnées. Si le courrier y est redirigé, Google entre dans la politique et le périmètre F-118 |

Les boîtes **ci-dessus sont vérifiées comme décision** ; la semence `contact@` publie dès la **Phase 1** comme base **fail-closed** (§2–§3), sans attendre le dépôt de la pièce. Leur création et leur test en cPanel restent des **Preuves documentaires** que l'**Administrateur** enregistre dans le back-office — aucune modification de code n'est nécessaire.

---

## 4. Éléments conditionnés — masqués jusqu'à confirmation

Chaque ligne est un **Élément conditionné** : masqué par défaut, déverrouillé par l'**Administrateur** dans le back-office une fois la check-list remplie et la **Preuve documentaire** enregistrée. La colonne « Preuve à enregistrer » est la source de vérité ; le tableau de bord de conformité signale les éléments de **Phase 1** encore manquants.

| Élément conditionné | Pourquoi il reste masqué | Preuve documentaire à enregistrer dans le back-office | Apparition après déverrouillage |
|---|---|---|---|
| Année **2004** / « créée en 2004 » / « depuis 2004 » | Contredite par l'immatriculation du 26/09/2011 ; le RC 517 de 2004 est une SARL **radiée** d'El Kelaâ des Sraghna, pas la société de Rabat (OMPIC, 2026-11-08) | Extrait RC (modèle 7) ou fiche juridique OMPIC détaillée établissant la continuité légale, **et** décision explicite de l'**Administrateur** ; avertissement OMPIC 2004 / 2011 affiché dans le formulaire | Aucune aujourd'hui ; libellé approuvé : « Plus de 10 ans d'expérience » |
| Année **2011** / « depuis 2011 » | L'immatriculation est vérifiée, mais l'**Administrateur** a choisi de ne pas publier de millésime ; le faire revenir rouvrirait le débat 2004 / 2011 | Décision explicite de l'**Administrateur** consignée avec son avertissement contextuel | Aucune aujourd'hui |
| **« +20 ans »** | Non démontrable ; contredit la base « Plus de 10 ans d'expérience » | Pièces établissant l'ancienneté opérationnelle continue + décision de l'**Administrateur** | Aucune aujourd'hui |
| **« ≈100 collaborateurs »**, effectif, chiffres clés, états financiers | Non vérifiés ; les données Charika sont paywallées | Chiffres audités ou pièces internes vérifiables + décision de l'**Administrateur** | Chiffres clés de **À propos** / bloc Organisation & Direction, jamais avant preuve |
| Portée **nationale** (« Interventions au Maroc ») | Seul le siège rabati et la région Rabat-Salé-Kénitra sont établis | Contrats, marchés ou attestations documentant une couverture nationale + décision de l'**Administrateur** ; pas de déduction d'une portée depuis un seul marché | Page Contact / corps de **À propos**, en plus de la base « Rabat — Maroc » |
| **Téléphone** | Non confirmé ; l'**Administrateur** n'a approuvé que les boîtes de courriel | Numéro vérifié enregistré avec sa source | Pied de page, page Contact, JSON-LD `telephone` |
| **Horaires d'ouverture** | Non confirmés ; aucun accueil du public vérifié | Horaires vérifiés + confirmation du point d'accueil | Page Contact / pied de page |
| **Carte / plan** | **Partiellement déverrouillé (2026-12-26)** : le repère « Siège social » sur la **Carte de présence** est confirmé (§3.1) sans horaires ni accueil libre ; toute mention d'accueil public sans rendez-vous reste masquée sous **Horaires d'ouverture** | Décision du propriétaire enregistrée le 2026-12-26 pour le repère cartographique ; confirmation écrite des horaires et conditions d'accueil public avant tout affichage d'accueil | **Carte de présence** sur **Accueil** et page **Contact** (§3.1, [ADR-0014](../adr/0014-first-party-pmtiles-presence-map.md)) |
| Comptes **sociaux** (LinkedIn, Facebook, etc.) | Aucun compte officiel confirmé ; les profils de recherche ne sont pas des comptes de l'entreprise | Vérification du compte officiel + autorisation de publication ; mise à jour de `sameAs` | Métadonnées `sameAs`, icônes sociales du pied de page |
| Qualifications **ministérielles** (ex. MHVP 4\*\*\*\*) et « entreprise agréée » générique | Aucun certificat enregistré ; l'auto-déclaration des annonces d'emploi ne prouve rien ; le MHVP 4\*\*\*\* a expiré le 03/03/2026 | Certificat de l'organisme émetteur avec organisme, secteur, classe, code, domaine couvert, date d'effet et date de validité ; **Preuve documentaire interne obligatoire**, bascule d'attestation publique facultative | Rubrique **Qualifications** en **Phase 2**, blocs agréments ; une **Qualification** expirée est masquée automatiquement dès sa date de validité, avec avertissement à 60 jours et statut « expirée » dans le back-office |
| **MHVP 4\*\*\*\* renouvelé** après le 03/03/2026 | Renouvellement 04/03/2024–03/03/2026 ; aucun renouvellement postérieur trouvé ; qualification expirée masquée automatiquement | Certificat de renouvellement postérieur au 03/03/2026 | Uniquement comme **Qualification** active après enregistrement ; sinon reste « expirée » et invisible |
| **Noms de clients / Références client** et **Partenaires** | Aucune autorisation écrite de publier le nom ; les marchés publics ne valent pas autorisation | Autorisation écrite distincte pour le **nom** (une pour la **Référence client**, une pour le **Partenaire**) ; en **Mode nominatif**, autorisation client écrite ; en **Mode anonymisé**, référence de contrat/dossier interne suffit | Fiches **Réalisation** et rubrique **Références & partenaires** (Phase 2) |
| **Logos de clients / partenaires** | Aucune autorisation du client **et** du titulaire de la marque (loi 17-97) | Deux autorisations écrites : public du nom **et** affichage du logo ; sans la seconde, affichage en texte seul | Cartes et bloc partenaires ; sinon texte seul |
| **Photos de clients, marques dans les photos, témoignages** | Aucune libération ni autorisation | Autorisation écrite par personne (loi 09-08), autorisation client et/ou titulaire de marque, témoignage signé | Galeries, blocs témoignages ; sinon cartes typographiques et repli « Références sur demande » |
| **Photo / citation / biographie du gérant**, `/mot-du-gerant` | L'**Administrateur** n'a approuvé que le nom et le titre | Autorisation écrite + citation approuvée + libération d'image | Bloc **Organisation & Direction** ; pas de page dédiée |
| **Logo HAY2010 / photographie de site** | Propriété et licences non enregistrées ([#4](https://github.com/mustaphaelou/hay2010website/issues/4)) | Confirmation de propriété, assets sources, licences de prise de vue, libérations des personnes | En-tête, pied de page, métadonnées, héros |
| **Marché public Khemisset (187 607 DH TTC)** | PV officiel non retrouvé le 2026-11-09 ; seul un agrégateur le nomme ; l'acheteur n'autorise pas la citation | Contrat / réception fourni par l'**Administrateur** (carte anonymisée possible) **et** autorisation écrite de l'acheteur pour le nom | **Réalisation** anonymisée, puis nominative si autorisation |
| **Totaux agrégateurs (14 marchés / 78,66 M DH)** | Non attribuables projet par projet ; le rapprochement inclut la société homonyme radiée d'El Kelaâ | Aucune preuve fiable prévue | Jamais |
| **Soumissions perdues, participations, admissibilité technique** | Ce ne sont pas des **Réalisations** ; les présenter comme des succès serait faux | Aucune | Jamais |
| **Adresses historiques** (M 2/4 Ribat Al Fath CYM ; Hay El Fath ; 174 Logement Amal 6) | Sièges anciens ou extraits d'annuaires ; contradiction avec l'adresse unique vérifiée | Extrait RC rétablissant l'adresse, sinon aucun | Jamais ; une seule adresse vérifiée est publiée |
| **RC 517 / capital 6 M, 4,7 M ou 500 000 MAD** | Enregistrements erronés ou appartenant à d'autres entités ; voir §5 | Aucune pour cette société | Jamais |
| **IF 6580342** | Uniquement sur une carte tierce ; aucun document DGI ; non requis par la loi 5-96 | Document DGI **et** décision explicite de l'**Administrateur** | Mentions légales uniquement, si décision explicite ; sinon omis |
| **CNSS** | Aucune référence vérifiée ; non requis par la loi 5-96 pour les mentions légales | Décision explicite de l'**Administrateur** + source vérifiée | Mentions légales uniquement, si décision explicite ; sinon omis |
| **Numéro de reçu / autorisation CNDP** | Aucun dépôt ; aucun reçu public (2026-11-08) ; le formulaire reste désactivé | Reçu F-211 saisi par l'**Administrateur** dans le back-office ; F-113 pour le recrutement | Avis de formulaire / politique, après saisie ; aucun texte ne prétend à un dépôt avant cela |
| **recrutement@hay2010.ma sur le site public** | Boîte approuvée mais traitement des candidatures non couvert avant F-113 | Autorisation F-113 enregistrée par l'**Administrateur** | Page utilitaire **Carrières** ; avant cela, `contact@` et courriel uniquement |
| **ste.hay2010@gmail.com comme canal public** | Remplacée par `contact@hay2010.ma` ; conservée en repli privé | Aucune | Jamais ; retrait après migration |
| **Formulaire Contact & Devis / formulaire de candidature avec CV** | Formulaire conditionné au reçu F-211, Turnstile et aux décisions [#12](https://github.com/mustaphaelou/hay2010website/issues/12) ; dépôt de CV exclu | Reçu F-211 saisi dans le back-office ; pour un CV : F-113, ClamAV, stockage privé et job de suppression | Formulaire activable par l'**Administrateur** ; avant cela, contact par courriel seulement ; Carrières reste courriel uniquement |

Le repli de chaque « Non » est **« Références sur demande »**, sans logo et sans personne. Aucun de ces déverrouillages ne demande de modifier le code.

---

## 5. Conflits de la recherche publique — tranchés

Ces arbitrages font partie de la base vérifiée. Une révision est un **Élément conditionné** (§4) : elle exige une **Preuve documentaire** et une décision de l'**Administrateur**, pas une modification de code.

### 5.1 RC : 517 contre 87305

**Tranché : 87305 seulement.**

- La recherche OMPIC DirectInfo pour « HAY 2010 » renvoie deux fiches distinctes : **SOCIETE HAY 2010 — RC 87305 — RABAT — EN ACTIVITE** (activité : « NEGOCIANT, MD EFFECTUANT IMPORTATION EXPORTATION, ENTREPRENEUR DE TRAVAUX DIVERS ET ENTREPRENEUR ELECTRIQUES. ») et **SOCIETE HAY 2010 — RC 517 — KALAA-SRAGHNA — RADIEE** (entité de 2004 à El Kelaâ des Sraghna).
- Le portail du Ministère de la Justice, Tribunal de commerce de Rabat : requête « HAY 2010 » → RC **87305**, SARL, capital **15 000 000**, statut **Valide** ; requête « SOCIETE HAY 2010 » → aucun résultat (le tribunal indexe la dénomination courte) ; requête RC **517** à Rabat → aucun résultat.
- La fiche « RC 517 Rabat » de la recherche est donc un enregistrement d'agrégateur mal associé. Elle ne doit jamais apparaître sur le site.

### 5.2 Capital : 15 M contre 6 M, 500 k et 4,7 M

**Tranché : 15 000 000 MAD.** La fiche OMPIC et le registre du Ministère de la Justice montrent **15 000 000 MAD** et le statut **Valide** (2026-11-08). 6 000 000 MAD appartient à une autre fiche Welipro ; 500 000 MAD à l'entité radiée de 2004 ; 4 700 000 MAD était un chiffre de brief périmé sans source active.

### 5.3 Année de création : 2004 contre 2011

**Tranché pour la publication : aucune année ; « Plus de 10 ans d'expérience ».** L'entité actuelle est immatriculée le **26/09/2011** (OMPIC, 2026-11-08) ; 2004 appartient à une SARL **radiée** d'El Kelaâ des Sraghna et aucune source publique n'établit la continuité légale. Les annonces d'emploi de l'entreprise disent « créée en 2004 » (2022–2026), mais c'est une autodescription, pas un fait de registre. Toute publication d'une année redevient un **Élément conditionné** de §4.

### 5.4 Dénomination : « SOCIETE HAY 2010 » / « HAY 2010 » / « HAY2010 SARL »

**Tranché :**

- Dénomination OMPIC : `SOCIETE HAY 2010` — **Mentions légales** uniquement, jamais corps commercial.
- Dénomination du registre du Ministère de la Justice : `HAY 2010` (forme courte).
- Marque : `HAY2010` — corps de page, logotype, métadonnées.
- Règle : aucune écriture « SOCIÉTÉ HAY 2010 » avec accent, ni « HAY 2010 SARL » comme dénomination.

### 5.5 Adresse du siège : trois variantes

**Tranché pour la publication (confirmation du propriétaire, pas encore vérifiée au registre) :** `Local N° 21, Hay El Manzeh, Hay Er-Riad, Rabat — Maroc`. Les événements de transfert de siège du 09/05/2018 et du 11/03/2026 expliquent les variantes ; « M 2/4 Ribat Al Fath CYM » et « Hay El Fath » sont historiques. L'extrait RC est la **Preuve documentaire** finale : s'il diffère, l'**Administrateur** met à jour §3.1, §6.1, §6.3 et §6.5 avant la publication.

### 5.6 Gérant : autodéclaration LinkedIn

**Tranché pour la publication (nom seulement) :** `Rahhal Essamlali — Gérant`. Le propriétaire a confirmé le nom et choisi le nom seul, sans photo ni citation ni page dédiée. La cession de parts du 28/04/2025 impose une revérification du mandat sur l'extrait RC, à enregistrer comme **Preuve documentaire** ; si le registre nomme une autre personne, la ligne de l'**Administrateur** change avant la publication.

### 5.7 « Entreprise agréée »

**Tranché : remplacer l'affirmation générique par les agréments ONEE nommément.** Les annonces 2025/2026 disent « entreprise agréée » sans autorité nommée : c'est une autodéclaration. La liste des entrepreneurs agréés ONEE montre **HAY 2010** pour **deux** agréments (re-vérifiés en direct le 2026-11-09, p. 27) : **EE HTA-BT** — études des électrifications HTA-BT souterraines, BT aériennes et souterraines et bâtiment, valable **02/10/2023 – 30/09/2028** ; **HTA-BT3** — construction des réseaux HTA-BT (sans plafond), valable **25/03/2026 – 31/03/2029**. La ligne **HTA-BT0** voisine (branchements HTA et postes HTA/BT) appartient à **HAMZA ANAS ELECTROMECANIQUE** : jamais attribuée à HAY 2010. Seul l'ONEE peut être nommé, et seulement avec les **deux** certificats enregistrés comme **Preuves documentaires**.

---

## 6. Copie française approuvée

### 6.1 Mentions légales — Page utilitaire

```text
SOCIETE HAY 2010
Société à responsabilité limitée (SARL)
Capital social : 15 000 000 MAD
Siège social : Local N° 21, Hay El Manzeh, Hay Er-Riad, Rabat — Maroc
Registre du commerce : RC 87305 — Tribunal de commerce de Rabat
ICE : 001459327000056
Contact : contact@hay2010.ma
Droits des personnes : donnees@hay2010.ma
```

C'est ici, et dans le corps d'aucune Rubrique commerciale, que se tiennent les identifiants légaux. Ne pas ajouter de ligne CNDP avant que l'**Administrateur** n'enregistre le reçu [#14](https://github.com/mustaphaelou/hay2010website/issues/14) ; ne pas ajouter de directeur de la publication ni de téléphone ; ne pas ajouter l'IF ni le CNSS sans décision explicite. L'hébergeur doit être nommé comme sous-traitant dans la politique de confidentialité ([#10](https://github.com/mustaphaelou/hay2010website/issues/10)). La prose légale exacte est dans [`docs/legal/analytics-consent-legal-pages.md`](../legal/analytics-consent-legal-pages.md) §4.

### 6.2 Pied de page

- **Ligne légale :** `© 2026 SOCIETE HAY 2010 — Tous droits réservés` — contexte légal, jamais copie commerciale.
- **Bloc contact :** `Rabat — Maroc` · `contact@hay2010.ma`.
- **Aucun** téléphone, Gmail, courriel de recrutement, icône sociale, logo client ni newsletter tant que l'**Élément conditionné** correspondant n'est pas déverrouillé.

### 6.3 À propos (Rubrique)

- Ligne de positionnement : `Depuis plus de 10 ans, HAY2010 accompagne les collectivités et les entreprises dans leurs projets d'éclairage public et d'électrification.`
- Bloc facultatif **Organisation & Direction** : `Gérant : Rahhal Essamlali`, uniquement après validation interne et **Preuve documentaire** ; aucun organigramme, nom de dirigeant ou photo d'équipe sans autorisation signée pour chaque image.
- Bloc agréments : après enregistrement des **deux** certificats ONEE comme **Preuves documentaires**, avec le libellé exact de §3.2. Aucune ligne HTA-BT0 ; aucun agrément ONEE sur les branchements HTA ou les postes HTA/BT.
- Aucun lien ni page `Mot du gérant`.

### 6.4 Nos réalisations (Rubrique)

- **Forme :** page pilotée par les preuves de terrain, pas un portfolio ; stratégie complète dans [`docs/content/realisations-strategy.md`](../content/realisations-strategy.md).
- **Repli zéro Réalisation publiée :** `Références sur demande.` — aucune carte requise.
- **À partir d'une Réalisation publiée :** cartes et fiches détaillées ; le **Mode anonymisé** exige une référence de contrat/dossier interne et masque le client ; le **Mode nominatif** exige une autorisation client écrite. Onglets de filtre par **Domaine d'activité** à partir de deux domaines avec projets publiés.
- **Chantier en cours :** un projet en cours de livraison n'est jamais une **Réalisation**. Sa publication exige une preuve d'engagement — bon de commande, ordre de service ou contrat — jamais un procès-verbal de réception, et son éventuelle `expectedCompletion` n'est admise que si un document d'engagement daté atteste cette échéance. Il apparaît uniquement dans la bande conditionnelle « Chantiers en cours » et sur sa fiche, qui indique « En cours » ; jamais de pourcentage, de barre de progression, de date non vérifiée, de nom de client sans autorisation écrite, de résultat ni de témoignage. Aucune nouvelle route.
- **Bloc agréments :** les deux agréments ONEE de §3.2, après enregistrement des certificats. Pas de HTA-BT0.
- **Cartes de référence :** anonymisées par défaut (prestation, objet, région, année, périmètre en une ligne) ; aucun acheteur, logo, photo, montant, témoignage ou lien de détail sans **Preuve documentaire**.
- **Jamais sur la page :** soumissions perdues, participations, totaux d'agrégateurs, qualification MHVP expirée, images de banque ou générées, logos clients sans autorisation.
- **Images :** cartes typographiques jusqu'à ce que l'**Administrateur** enregistre les droits d'image ; héros typographique ou photo documentaire libérée.

### 6.5 Données structurées — JSON-LD Organization

```json
{
  "@context": "https://schema.org",
  "@type": "Organization",
  "name": "HAY2010",
  "legalName": "SOCIETE HAY 2010",
  "url": "https://hay2010.ma",
  "email": "contact@hay2010.ma",
  "address": {
    "@type": "PostalAddress",
    "streetAddress": "Local N° 21, Hay El Manzeh, Hay Er-Riad",
    "addressLocality": "Rabat",
    "addressCountry": "MA"
  },
  "identifier": [
    { "@type": "PropertyValue", "name": "RC", "value": "87305" },
    { "@type": "PropertyValue", "name": "ICE", "value": "001459327000056" }
  ]
}
```

`legalName`, `identifier` et `address` sont des champs **légaux** : la dénomination officielle et les identifiants n'apparaissent pas ailleurs dans la copie. **Omettre :** `foundingDate`, `telephone`, `sameAs`, `logo`, `numberOfEmployees`, `awards` — ce sont des **Éléments conditionnés** de §4. `donnees@` et `recrutement@` ne sont pas publiés dans les métadonnées.

---

## 7. Registre des autorisations

Les autorisations ci-dessous sont des **Preuves documentaires** enregistrées par l'**Administrateur** dans le back-office ; aucune publication ne part d'une constante de code. Pour une **Référence client** et un **Partenaire**, l'autorisation du nom et celle du logo sont deux champs distincts ; sans autorisation du logo, le nom seul est affiché.

| Actif / personne / client | Autorisation requise | État (2026-11-28) | Preuve enregistrée | Publishable ? |
|---|---|---|---|---|
| Noms de clients | Autorisation client écrite (une par **Référence client**) | **Aucune** | — | Non |
| Logos clients | Autorisation du client **et** du titulaire de la marque (loi 17-97, art. 154/201) | **Aucune** | — | Non |
| Photos / portraits de collaborateurs | Autorisation écrite spécifique (loi 09-08, art. 1) | **Aucune** | — | Non |
| Témoignages | Autorisation écrite | **Aucune** | — | Non |
| Photo / citation du gérant | Autorisation écrite | **Aucune** (nom seulement) | Décision du propriétaire 2026-11-08 | Non |
| Certificats ONEE (EE HTA-BT, HTA-BT3) | Documents de l'entreprise | **Approuvés ; certificats à enregistrer** | Décision du propriétaire 2026-11-08 ; liste ONEE re-vérifiée 2026-11-09 | Après enregistrement des deux certificats |
| Logo HAY2010 | Confirmation de propriété, assets | **Élément conditionné** | [#4](https://github.com/mustaphaelou/hay2010website/issues/4) | Après enregistrement de la preuve |
| Photographies du site / du chantier | Licence ou propriété ; libérations pour les personnes | **Élément conditionné** | [#4](https://github.com/mustaphaelou/hay2010website/issues/4) | Après enregistrement des preuves |
| Marché public Khemisset | Autorisation de l'acheteur d'être nommé | **Aucune** | Page de résultat publique | Preuve interne uniquement ; pas de référence nominative |

---

## 8. Position CNDP et protection des données

- **Vérification du registre public :** `https://rn-pdp.cndp.ma/fr/list/1.html` interrogé le 2026-11-08 pour `HAY 2010`, `HAY2010`, `SOCIETE HAY 2010` et `SOCIETE HAY` : **aucune inscription** pour l'entreprise. Requête témoin `LAMALIF GROUP` : plusieurs déclarations/autorisations renvoyées, donc le registre fonctionne.
- **Confirmation du propriétaire :** aucun dépôt CNDP ni reçu pour le site, le traitement des contacts ou le recrutement (2026-11-08).
- **Conséquence :** aucun numéro de reçu ne peut être publié ; la politique ne prétend pas à un dépôt. Le formulaire Contact & Devis reste désactivé jusqu'à ce que l'**Administrateur** saisisse le reçu F-211 dans le back-office ; la voie courriel est également couverte par F-211. Pas de dépôt de CV ; Carrières par courriel uniquement après F-113. Aucune analytique au lancement ; le baliseur Cloudflare Web Analytics sans cookies attend le F-214. Voir [`docs/forms/contact-careers-forms.md`](../forms/contact-careers-forms.md).
- **Responsable du traitement :** `SOCIETE HAY 2010`, siège ci-dessus. Contact public : `contact@hay2010.ma` ; contact des droits : `donnees@hay2010.ma`. Les deux boîtes sont approuvées et doivent être créées et testées avant la mise en ligne ; la semence `contact@` publie dès la **Phase 1** sans dépendre du dépôt de la preuve formelle (§2–§3) ; le Gmail reste un repli privé. Carrières utilise `recrutement@hay2010.ma` seulement après que l'**Administrateur** a enregistré la couverture F-113.
- **Décision légale / analytique :** [`docs/legal/analytics-consent-legal-pages.md`](../legal/analytics-consent-legal-pages.md) — aucune analytique au lancement, Cloudflare Web Analytics après F-214, aucun bandeau, deux Pages utilitaires légales, rétention 12/6/12/6/6, conditions des boîtes et des formulaires.
- **Transferts :** plan de dépôt [#14](https://github.com/mustaphaelou/hay2010website/issues/14) ; comportement des formulaires [#12](https://github.com/mustaphaelou/hay2010website/issues/12) ; copie légale [#10](https://github.com/mustaphaelou/hay2010website/issues/10). La note de recherche juridique sur la branche `research/hay2010-legal-consent` couvre F-211 (contact), F-113 (RH), F-214 (cookies/analytique) et F-118.

---

## 9. Actions de l'Administrateur (back-office, en libre-service)

Aucune ligne n'exige de modification de code ni de déploiement : l'**Administrateur** enregistre la **Preuve documentaire** et déverrouille l'**Élément conditionné** dans le back-office. Les tâches de **Phase 1** sont signalées par le tableau de bord de conformité.

| # | Action dans le back-office | **Élément conditionné** déverrouillé | **Preuve documentaire** à enregistrer | Phase | État |
|---|---|---|---|---|---|
| 1 | Enregistrer l'extrait RC (modèle 7) ou la fiche juridique OMPIC détaillée ; vérifier l'adresse et le gérant | Confirmation finale de l'identité légale (§3.1) | Extrait RC / fiche OMPIC | Phase 1 | En attente |
| 2 | Enregistrer les **deux** certificats ONEE (EE HTA-BT, HTA-BT3) | Bloc d'agréments de **À propos** / **Nos réalisations** et **Qualification** (Phase 2) | Certificats ONEE | Phase 1 (À propos) / Phase 2 (Qualifications) | Approuvé ; certificats en attente |
| 3 | Confirmer un téléphone, des horaires et les comptes sociaux officiels — ou confirmer leur omission définitive (le repère cartographique du siège est confirmé le 2026-12-26) | Coordonnées et **Moyens** de contact (§4) | Pièces de vérification ou décision d'omission | Phase 1 | Repère « Siège social » confirmé ; téléphone / horaires / sociaux omis pour l'instant |
| 4 | Créer et tester en envoi/réception `contact@`, `donnees@`, `recrutement@` et `no-reply@` ; publier `contact@` dès la **Phase 1** après création/test, sans attendre le dépôt de la preuve formelle, et `donnees@` après le test ; retenir `recrutement@` jusqu'à F-113 ; confirmer l'analyse des pièces jointes et la rotation des sauvegardes ; puis enregistrer les reçus CNDP | Pied de page, page Contact, Pages utilitaires légales, JSON-LD, formulaires, politique | Tests de boîtes, F-211 / F-113 / F-214 / F-118 ; [#14](https://github.com/mustaphaelou/hay2010website/issues/14) | Phase 1 → Phase 2 | Action de l'**Administrateur** |
| 5 | Enregistrer les autorisations écrites pour nom/client, logo, photo de collaborateur ou témoignage | **Références client**, **Partenaires**, **Réalisations** nominatives, **Médias** | Autorisations signées (nom, puis logo séparément) | Phase 2 | Aucune ; le repli tient |
| 6 | Publier les six Domaines d'activité du document éditorial du propriétaire (décision du 2026-12-27) | Pages **Domaines d'activité** et cartes d'Accueil | Document éditorial HAY2010 | Phase 1 | **Fait** — six domaines publiés ; chiffres, année et qualifications restent conditionnés |
| 7 | Confirmer la propriété du logo et fournir les assets | En-tête, pied de page, métadonnées | Confirmation de propriété, assets, licences ; [#4](https://github.com/mustaphaelou/hay2010website/issues/4) | Phase 1 | **Élément conditionné** |
| 8 | Enregistrer l'inventaire interne des projets (objet, acheteur, lieu, année, montant, contrat/réception, contact autorisation) | Cartes **Réalisation** et campagne d'autorisations | Dossier de contrat, puis autorisations | Phase 1 → Phase 2 | En attente |
| 9 | Vérifier un renouvellement MHVP après le 03/03/2026 | **Qualification** MHVP 4\*\*\*\*, sinon maintien du statut « expirée » masqué | Certificat de renouvellement | Phase 2 | Aucun renouvellement trouvé |
| 10 | Fournir les offres d'emploi en cours (titre, contrat, lieu, résumé, description, clôture) ou confirmer qu'il n'y en a pas ; confirmer le courriel uniquement pour **Carrières** | Page utilitaire **Carrières** | Liste des postes ; décision sur l'absence de formulaire | Phase 1 | En attente |
| 11 | Décider explicitement de publier ou non l'**IF** et le **CNSS** | Page utilitaire **Mentions légales** | Document DGI / source vérifiée + décision explicite | Phase 1 | **Omis** par défaut |
| 12 | Documenter une couverture nationale confirmée | « Interventions au Maroc » dans **À propos** / **Contact** | Contrats ou marchés couvrant plusieurs régions | Phase 2 | Non confirmé ; base rabatie seulement |

Le développeur n'intervient que pour fournir le global back-office et le tableau de bord de conformité ; le choix et le moment de la publication appartiennent à l'**Administrateur** ([ADR-0002](../adr/0002-referentiel-editorial-and-admin-evidence-governance.md)).

---

## 10. Transferts

| Destinataire | Ce que le Registre fournit | Propriétaire de la décision |
|---|---|---|
| [Référentiel éditorial](../spec/referentiel-editorial.md) et [ADR-0002](../adr/0002-referentiel-editorial-and-admin-evidence-governance.md) | Autorité de publication distincte de l'autorité de structure ; base **fail-closed** et vocabulaire du [glossaire domaine racine](../../GLOSSARY.md) | **Administrateur** pour la publication ; structeur pour la structure |
| [#1](https://github.com/mustaphaelou/hay2010website/issues/1) arborescence | Amendement : colonne contact du pied de page = `contact@hay2010.ma` + « Rabat — Maroc » seulement ; pas de téléphone, Gmail, courriel de recrutement ni icône sociale. `Mot du gérant` reste masqué (nom seulement, pas de page). **Médias** reste masqué. | **Administrateur** |
| [#4](https://github.com/mustaphaelou/hay2010website/issues/4) marque | Propriété du logo et assets ; aucune photo de personne sans libération ; aucun logo client — **Éléments conditionnés** déverrouillés dans le back-office | **Administrateur** |
| [#5](https://github.com/mustaphaelou/hay2010website/issues/5) modèle de contenu | Le registre comme source de vérité ; les **Éléments conditionnés** ne sont pas des indicateurs de code. Champs suggérés : identité légale, canaux de contact, affirmations conditionnées, état des autorisations | **Administrateur** ; le schéma fournit les garde-fous |
| [#6](https://github.com/mustaphaelou/hay2010website/issues/6) réalisations | Page pilotée par les preuves ; les deux agréments ONEE ; « Références sur demande » ; inventaire et campagne d'autorisations ; pas de cartes issues de l'observation des marchés publics. Stratégie : [`docs/content/realisations-strategy.md`](../content/realisations-strategy.md) | **Administrateur** |
| [#10](https://github.com/mustaphaelou/hay2010website/issues/10) Pages utilitaires légales | **Résolu** — [`docs/legal/analytics-consent-legal-pages.md`](../legal/analytics-consent-legal-pages.md) : bloc Mentions légales exact ; politique de confidentialité ; aucun reçu CNDP ; pas de téléphone ni de directeur de la publication ; hébergeur comme sous-traitant ; trois boîtes publiques + `no-reply@`. **IF / CNSS omis** sauf décision explicite | **Administrateur** |
| [#11](https://github.com/mustaphaelou/hay2010website/issues/11) SEO / JSON-LD | Objet Organization de §6.5 avec `email: contact@hay2010.ma` ; omettre `foundingDate`, `telephone`, `sameAs`, `logo` ; ne pas publier `donnees@` ni `recrutement@` dans les métadonnées | **Administrateur** pour les champs conditionnés |
| [#12](https://github.com/mustaphaelou/hay2010website/issues/12) formulaires | Aucun dépôt CNDP à ce jour ; `contact@` pour le formulaire optionnel et `recrutement@` pour Carrières après F-113 ; `no-reply@` expéditeur ; `donnees@` contact des droits ; **aucun formulaire de candidature ni dépôt de CV** ; avis en §4 du [#10](https://github.com/mustaphaelou/hay2010website/issues/10). Décision complète : [`docs/forms/contact-careers-forms.md`](../forms/contact-careers-forms.md) | **Administrateur** active le formulaire depuis le back-office après F-211 |
| [#14](https://github.com/mustaphaelou/hay2010website/issues/14) CNDP | Aucun dépôt existant ; identité du responsable de traitement ; trois boîtes publiques + `no-reply@` ; preuves d'analyse des pièces jointes et de sauvegarde ; rétention 12/6/12/6/6 ; périmètre F-211 / F-113 / F-214 / F-118 ; déposer avant toute collecte publique | **Administrateur** enregistre les reçus dans le back-office |
| [#15](https://github.com/mustaphaelou/hay2010website/issues/15) DNS | URL canonique `https://hay2010.ma` ; le domaine porte `contact@`, `donnees@`, `recrutement@` et `no-reply@` : conserver MX/SPF/DKIM/autodiscover et re-tester les quatre boîtes après la correction de délégation | **Administrateur** |

---

## 11. Journal des sources

| Source | URL / référence | Consulté | Ce que ça prouve |
|---|---|---|---|
| ADR-0002 | [`docs/adr/0002-referentiel-editorial-and-admin-evidence-governance.md`](../adr/0002-referentiel-editorial-and-admin-evidence-governance.md) | 2026-11-28 | Autorité du Référentiel éditorial et gouvernance de la preuve par l'**Administrateur** ; fin des indicateurs de code |
| Référentiel éditorial | [`docs/spec/referentiel-editorial.md`](../spec/referentiel-editorial.md) §7.1–7.2 | 2026-11-28 | Base **fail-closed**, check-list de l'**Élément conditionné**, **Preuve documentaire**, tableau de bord de conformité |
| Glossaire domaine racine | [`GLOSSARY.md`](../../GLOSSARY.md) | 2026-11-28 | Vocabulaire canonique : **Administrateur**, **Preuve documentaire**, **Élément conditionné**, **Qualification**, **Référence client**, **Phase 1/2/3** |
| OMPIC DirectInfo — fiche entreprise | https://www.directinfo.ma/fiche-detail/2244319/SOCIETE-HAY-2010 | 2026-11-08 | Dénomination, RC 87305, ICE, SARL, 26/09/2011, 15 000 000 MAD, statut actif, activité |
| OMPIC DirectInfo — recherche | https://www.directinfo.ma/resultat-search-mot-cle (requête « HAY 2010 ») | 2026-11-08 | RC 87305 Rabat actif contre RC 517 Kalaa-Sraghna **radiée** |
| Ministère de la Justice — portail en ligne | https://servicesenligne.justice.gov.ma/ → Nouvelle demande → Registre de commerce → Modèle 7 → Tribunal de commerce Rabat → « HAY 2010 » | 2026-11-08 | RC 87305, SARL, 15 000 000 MAD, **Valide** ; « SOCIETE HAY 2010 » et RC 517 ne renvoient rien |
| Charika (Inforisk) — fiche | https://www.charika.ma/societe-hay-2010-144738 | 2026-11-08 | Adresse « Local N° 21, Hay El Manzeh, Hay Er-Riad », capital 15 000 000 DHS, courriel, événements légaux (2015/2016/2018/2025/2026) |
| ONEE — liste des entrepreneurs agréés | https://www.one.org.ma/fr/pages/lear.asp?esp=2&id1=7&id2=192&t1=&t2=1&action=&agrmt=&pays=&raison=&page=27 | 2026-11-09 (page réelle, entrée « HAY 2010 », p. 27) | HAY 2010 — EE HTA-BT (02/10/2023 → 30/09/2028) et HTA-BT3 (25/03/2026 → 31/03/2029), tous deux en cours ; la ligne HTA-BT0 voisine appartient à HAMZA ANAS ELECTROMECANIQUE |
| Registre national CNDP | https://rn-pdp.cndp.ma/fr/list/1.html | 2026-11-08 | Aucune inscription pour HAY 2010 / SOCIETE HAY 2010 ; requête témoin LAMALIF GROUP avec résultats |
| Alertemarchéspublics — marché de Khemisset | https://alertemarchespublics.com/societes/hay2010-sarl.html | 2026-11-04 (recherche) | Observation de marchés publics ; pas une autorisation de citation |
| Annonce LinkedIn 4126129601 | https://www.linkedin.com/jobs/view/4126129601/ | 2026-11-04 (recherche) | Rahhal Essamlali se décrit « Gérant de la ste Hay2010 Sarl » |
| Annonce LinkedIn 4481173694 | https://ma.linkedin.com/jobs/view/4481173694 | 2026-11-04 (recherche) | `recrutement@hay2010.ma` dans l'annonce de l'entreprise ; boîte approuvée le 2026-11-09, usage public conditionné à F-113 |
| Note de recherche juridique | `docs/research/hay2010-legal-consent.md` sur la branche `research/hay2010-legal-consent` | 2026-11-08 | Champs loi 5-96 art. 45 ; CNDP F-211/F-214/F-113/F-118 ; autorisations image et marque |
| Confirmations du propriétaire | Cette session | 2026-11-08 | Adresse, gérant nom seul, aucun millésime, ONEE seulement, aucun dépôt CNDP, aucune autorisation |
| Décision boîtes du propriétaire | Cette session ([#10](https://github.com/mustaphaelou/hay2010website/issues/10)) | 2026-11-09 | `contact@`, `donnees@`, `recrutement@` ; Gmail repli privé ; création par le propriétaire en cPanel ; `recrutement@` public après #14 |
| Décision légale / analytique | [`docs/legal/analytics-consent-legal-pages.md`](../legal/analytics-consent-legal-pages.md) | 2026-11-09 | Aucune analytique au lancement, Cloudflare Web Analytics après F-214, aucun bandeau, deux Pages utilitaires, rétention 12/6/12/6/6, formulaires conditionnés |
| Décision formulaires | [`docs/forms/contact-careers-forms.md`](../forms/contact-careers-forms.md) | 2026-11-09 | Formulaire optionnel après F-211 ; Carrières courriel uniquement ; pas de formulaire de candidature ni de CV ; `no-reply@` expéditeur ; position Turnstile / sans cookies |
| Décision **Carte de présence** | [ADR-0014](../adr/0014-first-party-pmtiles-presence-map.md) · [spécification Carte de présence](../spec/presence-map.md) | 2026-12-26 | Autorisation du repère « Siège social » à Rabat sur la **Carte de présence** (Accueil et Contact), sans horaires d'accueil public ni téléphone ; MapLibre GL JS + PMTiles auto-hébergé sur R2 sans cookies |
| Décision éditoriale et domaines | Document « HAY2010 — Site web institutionnel : recommandations, architecture des pages et textes professionnels prêts à intégrer » transmis par le propriétaire ; décision du propriétaire en session | 2026-12-27 | Adoption du contenu éditorial pour les pages existantes et publication des six Domaines d'activité ; les mentions 2004, +20 ans, ≈100 collaborateurs, portée nationale, qualifications et références ne sont pas publiées (validation requise). |

**Décisions du propriétaire (2026-11-08, résumé littéral ; amendement boîtes 2026-11-09) :**

- Adresse : `Local N° 21, Hay El Manzeh, Hay Er-Riad, Rabat`.
- Gérant : `Rahhal Essamlali — nom seul, pas de photo ni de citation`.
- Création : `aucune année — « plus de 10 ans d'expérience »`.
- Certifications : `ONEE seulement — deux certificats à transmettre` (amendement 2026-11-09 : EE HTA-BT et HTA-BT3).
- Contact : `initialement ste.hay2010@gmail.com` (remplacé le 2026-11-09 : `contact@hay2010.ma` public, `donnees@hay2010.ma` droits, `recrutement@hay2010.ma` Carrières après #14 ; Gmail repli privé).
- CNDP : `aucun dépôt — planifier les dépôts dans #14`.
- Autorisations : `aucune pour l'instant — le repli tient`.
- Boîtes : `contact@ + donnees@ + recrutement@` publiques/approuvées ; `no-reply@` expéditeur de service (jamais public) ; création en cPanel ; Gmail repli.
- Analytique / légal : `aucune analytique au lancement ; Cloudflare Web Analytics après F-214 ; aucun bandeau ; deux Pages utilitaires ; relecture ponctuelle par un conseil`.
- Carte de présence (2026-12-26) : `repère « Siège social » à Rabat confirmé pour la Carte de présence (Accueil et Contact), sans horaires d'accueil public ni téléphone ; Réalisations livrées uniquement (jamais les Chantiers en cours) ; moteur MapLibre GL JS + PMTiles hébergé en propre sur R2`.
- Contenu et domaines (2026-12-27) : `adoption du document éditorial du propriétaire pour les pages existantes ; les six Domaines d'activité (Électricité & réseaux, Éclairage, Énergies renouvelables, Fourniture & intégration de solutions techniques, Froid & climatisation, Maintenance & rénovation) sont publiés ; les chiffres (2004, +20 ans, ≈100 collaborateurs), la portée nationale, les qualifications et les références restent non publiés jusqu'à validation`.

**Fichiers de preuve :** [capture OMPIC DirectInfo 2026-11-08](evidence/ompic-directinfo-2026-11-08.png) (`docs/company/evidence/ompic-directinfo-2026-11-08.png`) et [capture de recherche RC du Ministère de la Justice 2026-11-08](evidence/justice-rc-search-2026-11-08.png) (`docs/company/evidence/justice-rc-search-2026-11-08.png`). Ces captures restent référencées telles quelles ; les **Preuves documentaires** à venir sont enregistrées dans le back-office par l'**Administrateur**.

---

## 12. Checklist de revérification avant publication

Chaque point est vérifié par l'**Administrateur** dans le back-office ; aucun ne se règle en modifiant du code.

- [ ] L'extrait RC ou la fiche OMPIC détaillée confirme l'adresse et le gérant ; sinon §3.1, §6.1, §6.3 et §6.5 sont mis à jour avant la publication.
- [ ] Les deux certificats ONEE sont enregistrés comme **Preuves documentaires** ; le bloc d'agréments correspond au périmètre et aux dates de chaque certificat.
- [ ] Aucun « depuis 2004 » ni « depuis 2011 » dans la copie, les métadonnées ou les données structurées.
- [ ] Aucun RC 517, aucun capital 6 M / 4,7 M / 500 k, aucune ancienne adresse, aucun IF ni CNSS non décidé.
- [ ] Aucun nom / logo de client, photo de collaborateur ni témoignage sans autorisation enregistrée.
- [ ] Aucun téléphone, horaire ou lien social sauf **Élément conditionné** déverrouillé ; la **Carte de présence** n'affiche que le repère « Siège social » confirmé le 2026-12-26 et les **Réalisations** publiées.
- [ ] `contact@`, `donnees@` et `no-reply@` créés et testés ; `recrutement@` publié seulement après #14 ; le Gmail absent du site, des Pages utilitaires légales, du JSON-LD et des métadonnées.
- [ ] Aucun numéro CNDP avant que l'**Administrateur** enregistre le reçu ; formulaire désactivé sans F-211 ; page Contact par courriel avec l'avis court ; pas de CV ; `recrutement@` n'invite pas à envoyer des CV avant F-113.
- [ ] La ligne légale du pied de page et les **Mentions légales** utilisent `SOCIETE HAY 2010` ; le corps commercial utilise `HAY2010` ; le contact du pied de page est `contact@hay2010.ma`.
- [ ] Le JSON-LD contient `email: contact@hay2010.ma` et ni `foundingDate`, ni `telephone`, ni `sameAs`, ni `logo`.
- [ ] Les Pages utilitaires légales correspondent à [`docs/legal/analytics-consent-legal-pages.md`](../legal/analytics-consent-legal-pages.md) : pas de directeur de la publication, pas de téléphone, pas de ligne hébergeur, pas de numéro CNDP vide.
- [ ] Aucune soumission perdue, participation, total d'agrégateur ni qualification MHVP expirée n'est présenté comme une référence.
- [ ] Les deux agréments ONEE correspondent aux certificats enregistrés ; aucune ligne HTA-BT0 n'est attribuée à HAY 2010.
- [ ] Aucune carte de référence sans `evidenceReference` ; aucune carte nominative sans autorisation enregistrée.
- [ ] Les **Éléments conditionnés** de §4 encore masqués sont signalés dans le tableau de bord de conformité avec leur **Preuve documentaire** manquante.
