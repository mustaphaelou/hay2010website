# Guide de l’Administrateur — back-office HAY2010

**Pour qui :** l’**Administrateur**, responsable du back-office et de la publication. **Pour quoi :** préparer une preuve, déverrouiller un fait, publier ou dépublier une Rubrique — en libre-service, sans développeur ni déploiement. **Version :** ré-baselé le 2026-11-28 sous le [Référentiel éditorial](../spec/referentiel-editorial.md) et l’[ADR-0002](../adr/0002-referentiel-editorial-and-admin-evidence-governance.md). À conserver avec le [contenu attendu](contenu-attendu.md), la [fiche de propriété](ownership.md) et le [plan de formation](formation.md).

**Vocabulaire :** les termes de ce guide sont ceux du [glossaire domaine racine](../../GLOSSARY.md). Le [Registre des faits](../company/facts-register.md) décide de ce qui peut être affirmé ; le Référentiel éditorial décide de la structure, de la voix et de l’identité visuelle. Les règles d’interface détaillées sont dans le [modèle de contenu et l’UX du back-office](../content/content-model.md).

> **Règle d’or : on ne supprime jamais.** On prépare en brouillon, on publie quand la **Preuve documentaire** est enregistrée, puis on dépublie si besoin. Tout reste réversible, et aucun déverrouillage ne demande de modifier le code.

---

## 1. Se connecter

1. Ouvrez `https://hay2010.ma/admin` ; avant l’ouverture publique, `https://staging.hay2010.ma/admin` est protégé par Cloudflare Access.
2. Sur la page **Se connecter**, choisissez le moyen remis par le développeur : **Continuer avec Google**, **LinkedIn** ou **Facebook** (utilisez le compte dont l’adresse e-mail correspond à celle enregistrée pour vous), ou saisissez votre adresse e-mail et votre mot de passe si un mot de passe vous a été remis. La page affiche « Dernière connexion : … » pour vous rappeler le dernier moyen utilisé.
3. Il n’y a **aucune inscription publique** ni réinitialisation par e-mail : un nouveau compte, un mot de passe perdu ou un compte verrouillé se règle avec le développeur. Vérifiez la langue de l’interface dans les paramètres de votre compte si elle n’est pas déjà en français.
4. N’utilisez que votre compte : les droits de publication sont liés au rôle **Administrateur**. Un **Contributeur** peut préparer un brouillon, mais ne peut ni publier, ni déverrouiller un **Élément conditionné**, ni libérer une image.

---

## 2. Commencer par le tableau de bord de conformité

Le back-office s’ouvre sur un **tableau de bord d’action**, et non sur un panneau de lecture passive. Chaque ligne est une action à faire, avec un lien direct vers le champ qui la résout.

| Groupe | Ce que le tableau signale | Action directe |
|---|---|---|
| Validations **Phase 1** manquantes | Extrait RC ou fiche OMPIC détaillée, deux certificats ONEE, boîtes de courriel créées et testées, décision IF / CNSS, propriété du logo, capacité des Domaines d’activité, offres d’emploi ou absence confirmée | Ouvrir le global de l’entreprise, la **Qualification** ou le Domaine concerné |
| État **CNDP** | Reçu F-211 pour **Contact & Devis**, autorisation F-113 et document de consentement candidat pour `recrutement@` ; F-214 et F-118 notés comme références de dépôt | Ouvrir `companyIdentity.cndpReceipts` |
| **Qualifications** proches de l’expiration ou expirées | Avertissement à 60 jours, statut « expirée », certificat de renouvellement absent, compte à rebours en jours | Ouvrir la fiche **Qualification** et enregistrer le renouvellement |
| Autorisations d’image en attente | Licence ou cession, autorisation de site, libération signée d’une personne, permission client ou de marque, texte alternatif ou crédit manquant | Ouvrir le média et enregistrer la preuve manquante |
| Structure en brouillon | Les six **Domaines d’activité** pas encore confirmés, les **Rubriques** non publiées, les **Réalisations** en brouillon, les **Actualités** sans référence de relecture | Ouvrir la fiche et compléter sa check-list de préparation à la publication |

Règles du tableau :

- les lignes viennent des mêmes contrôles que le filtre public : le tableau ne peut pas dire « prêt » alors que le site masque encore l’élément ;
- les cas les plus graves sont en haut : identité légale erronée, F-211 absent, image non libérée dans une page publiée, qualification expirée encore visible ;
- une ligne disparaît quand la **Preuve documentaire** est enregistrée **et** que l’élément est publié — ou quand une omission explicite est décidée — jamais en la masquant manuellement ;
- il n’y a ici aucun indicateur de code, aucune étape « demander au développeur » et aucun panneau de constantes en lecture seule.

**Réflexe d’ouverture :** lisez le tableau, traitez la première ligne, puis vérifiez le résultat sur le site public.

---

## 3. Ce qui est publié par défaut, et ce qui ne l’est pas

Le site démarre **en mode fermé** sur la base vérifiée du Registre des faits : identité légale, « Plus de 10 ans d’expérience », siège confirmé à Rabat et boîte de contact confirmée. Tout le reste est un **Élément conditionné** : masqué tant que l’**Administrateur** n’a pas complété sa check-list et enregistré sa **Preuve documentaire** dans le back-office.

Chaque Élément conditionné porte trois garde-fous :

1. une **check-list de confirmation** explicite ;
2. un **champ de source et de Preuve documentaire** — certificat, contrat, autorisation, reçu, licence ou libération — avec référence et date ;
3. un **avertissement juridique contextuel** affiché au champ : ambiguïté OMPIC **2004 / 2011**, adresse unique vérifiée, droits de marque et d’image, omission de l’IF et du CNSS, aucun numéro CNDP inventé.

Ne sont jamais publiés sans preuve : l’année **2004**, « +20 ans », « ≈100 collaborateurs », des coordonnées non confirmées, une qualification sans certificat, un nom de client sans autorisation écrite, une image non libérée. Le libellé approuvé reste « Plus de 10 ans d’expérience ». Pour le contexte OMPIC, le **RC 87305** de Rabat est la seule référence ; le **RC 517** appartient à une entité *radiée* d’El Kelaâ des Sraghna et ne doit jamais apparaître. Une seule adresse vérifiée est publiée ; les adresses historiques ne le sont pas.

---

## 4. Le global guidé : identité, chiffres, coordonnées et CNDP

Ouvrez **Contenu → Global → Identité de l’entreprise** (`companyIdentity`). Les valeurs vérifiées y sont semées ; chaque autre valeur y est déverrouillée par l’**Administrateur**, sans code ni déploiement.

| Groupe | Ce que vous renseignez | Preuve à enregistrer | Avertissement au champ |
|---|---|---|---|
| `identiteLegale` | `SOCIETE HAY 2010`, marque **HAY2010**, SARL, **RC 87305**, **ICE 001459327000056**, capital **15 000 000 MAD**, siège à Rabat, gérant nom et titre seulement | Extrait RC (modèle 7) ou fiche OMPIC détaillée pour l’adresse et le gérant | RC, ICE, forme juridique et capital sont réservés à la Page utilitaire **Mentions légales** (et aux champs légaux prévus) ; jamais dans le corps commercial. OMPIC 2004 / 2011 ; pas d’adresse contradictoire ; pas de photo, citation ou page dédiée au gérant |
| `chiffresCles` | « Plus de 10 ans d’expérience » (libellé approuvé) ; tout autre chiffre reste masqué | Chiffres audités ou pièces internes vérifiables, puis décision explicite de l’**Administrateur** | « +20 ans », « ≈100 collaborateurs », 2004 et 2011 sont des interdictions de publication tant que le Registre des faits n’est pas révisé avec preuve |
| `coordonnees` | `contact@hay2010.ma`, `donnees@hay2010.ma`, « Rabat — Maroc » | Test d’envoi et de réception des boîtes ; pièce de vérification pour tout complément | Téléphone, horaires, carte et réseaux sociaux restent masqués jusqu’à vérification et décision. Le repli Gmail est privé et jamais publié. Aucune adresse contradictoire |
| `organisationDirection` | Bloc facultatif **Organisation & Direction** sur **À propos** : ligne de direction, organigramme, photos d’équipe | Validation interne + libération signée pour chaque image (`internalValidationRef`, `imageReleaseRef[]`) | Aucun organigramme, nom de dirigeant ou photo d’équipe sans validation et autorisation d’image ; le bloc est absent sinon |
| `cndpReceipts` | Reçus et autorisations CNDP : F-211, F-113, puis références F-214 et F-118 | Numéro et date vérifiés, référence de déclaration, check-list complétée, avis relu | Aucun numéro blanc, copié ou « en cours ». La finalité, les destinataires et la conservation doivent correspondre à la politique et à l’avis. F-214 et F-118 sont des références de dépôt, pas des commandes du formulaire |
| `mentionsLegalesScope` | Décision explicite sur l’**IF** et le **CNSS** | Document DGI ou source vérifiée + décision de l’**Administrateur** | IF et CNSS sont omis par défaut ; la loi 5-96 ne les impose pas ici. Les identifiants légaux ne vont pas dans le corps commercial |

**Activation du formulaire Contact & Devis :** tant que le reçu **F-211** n’est pas enregistré, `/contact` propose uniquement le courriel, avec l’avis court. Quand vous enregistrez le numéro et la date vérifiés et complétez la check-list, le formulaire s’active sans déploiement et l’avis reprend ces valeurs. Retirer ou corriger le reçu ramène la page au courriel seul. Le réglage d’urgence `FORMS_ENABLED=false` sert aux incidents et au staging ; ce n’est **pas** un contrôle de publication.

**Carrières :** le reçu **F-113** et le document de consentement candidat déverrouillent `recrutement@` et l’invitation à envoyer un CV sur la Page utilitaire **Carrières**. Avant cela, `contact@` sert aux questions et aucun CV n’est invité. Le dépôt de CV en ligne n’existe pas.

---

## 5. Les neuf Rubriques et les trois Pages utilitaires

Une **Rubrique** non publiée est absente de la navigation, du pied de page et du sitemap ; son URL directe répond 404. Il n’y a pas de page « bientôt disponible ». La publication est une décision de l’**Administrateur** depuis le back-office.

| Rubrique | Phase | Ce que vous gérez |
|---|---|---|
| Accueil | Phase 1 | Héros, introduction, bande des Domaines publiés, teaser des **Réalisations**, appel à contact. Héros typographique marine tant qu’une photographie vérifiée n’est pas téléversée |
| À propos | Phase 1 | Mission, Vision, quatre valeurs, bloc d’agréments, bloc **Organisation & Direction** facultatif, brochure en Phase 2 |
| Domaines d’activité | Phase 1 | Index des six Domaines, chacun sur sa page dédiée ; seuls les Domaines publiés y figurent |
| Nos réalisations | Phase 1 | Fiches **Réalisation**, affichage progressif, Mode anonymisé ou nominatif, agréments selon preuve |
| Contact | Phase 1 | Coordonnées vérifiées, courriel seul puis formulaire après F-211, brochure en Phase 2 |
| Nos moyens | Phase 2 | **Moyens** humains et matériels réellement détenus ou mobilisés |
| Qualifications | Phase 2 | Classifications ministérielles et agréments, masquage automatique à l’expiration |
| Références & partenaires | Phase 2 | **Références client** et **Partenaires**, nom et logo séparément autorisés |
| Actualités | Phase 3 | Quatre formats d’**Actualité** guidés, sans fonctionnalité de journal |

En **Phase 1**, la navigation compte cinq liens plats : Accueil, À propos, Domaines d’activité, Nos réalisations, Contact. En **Phase 2 / Phase 3**, les Rubriques institutionnelles se regroupent dans un menu déroulant léger sous **À propos**. Le français reste à la racine, sans préfixe ; une version anglaise traduite par une personne est réservée à la Phase 2, sous un préfixe distinct, sans changer les slugs français.

Les trois **Pages utilitaires** sont accessibles uniquement depuis le pied de page : **Carrières** (offres et candidature par courriel), **Mentions légales** (identité légale, RC, ICE, forme juridique, capital) et **Politique de confidentialité** (responsable de traitement, droits, conservations, sous-traitants). Le corps commercial utilise la marque **HAY2010** ; les identifiants légaux restent sur Mentions légales.

---

## 6. Les six Domaines d’activité — check-list de préparation à la publication

Les six Domaines sont pré-modélisés ; vous ne créez pas de septième Domaine en remplissant un champ. Leurs slugs français sont figés et ne sont pas modifiables en édition courante.

| Domaine d’activité | Slug | État au départ |
|---|---|---|
| Électricité & réseaux | `/electricite-reseaux` | Publiable dès que la capacité est prouvée |
| Éclairage | `/eclairage` | Publiable dès que la capacité est prouvée |
| Énergies renouvelables | `/energies-renouvelables` | Brouillon jusqu’à preuve de capacité réelle |
| Fourniture & intégration de solutions techniques | `/fourniture-integration-solutions-techniques` | Brouillon jusqu’à preuve de catalogue et d’autorisations |
| Froid & climatisation | `/froid-climatisation` | Brouillon jusqu’à preuve de capacité réelle |
| Maintenance & rénovation | `/maintenance-renovation` | Brouillon jusqu’à preuve de capacité réelle |

Avant de publier un Domaine, cochez chaque point dans sa fiche (`domaines.readiness`) :

- [ ] capacité réelle confirmée par contrats, marchés ou attestations, enregistrée comme **Preuve documentaire** (`capacityProof`) ;
- [ ] **Prestations** confirmées, décrites dans la page du Domaine — jamais comme Rubrique, Domaine ou entrée de navigation ;
- [ ] méthodes, moyens et compétences documentés dans la **Trame** du Domaine ;
- [ ] photographies documentaires libérées, en couleurs naturelles ;
- [ ] **Réalisations** associées identifiées ;
- [ ] titre, accroche, appel à contact et référencement vérifiés.

Les blocs dont les éléments n’existent pas sont omis, jamais remplacés par un texte provisoire. Un Domaine sans preuve de capacité ne produit ni titre, ni lien, ni carte dans l’index. Vous publiez vous-même le Domaine confirmé ; aucun déploiement de code n’est nécessaire.

---

## 7. Qualifications — preuve obligatoire et expiration automatique

Créez une fiche par **Qualification** dans **Contenu → Qualifications**. Renseignez : organisme émetteur, secteur, classe, code, domaine couvert, date d’effet, date de validité. La **Preuve documentaire** interne est obligatoire ; la bascule d’attestation publique est facultative et reste votre décision.

- [ ] La preuve — certificat ou liste officielle de l’organisme émetteur — est enregistrée avec référence et date dans `internalProof`.
- [ ] Le domaine couvert est l’un des six **Domaines d’activité** canoniques ; aucune taxonomie inventée.
- [ ] Les deux agréments ONEE sont enregistrés séparément avec le libellé exact du Registre des faits : **EE HTA-BT** (02/10/2023 – 30/09/2028) et **HTA-BT3** (25/03/2026 – 31/03/2029). La ligne **HTA-BT0** appartient à une autre société et n’est jamais attribuée à HAY2010.
- [ ] Aucun « entreprise agréée » générique, aucun « certifié », aucun « partenaire officiel » ; la **Qualification** renvoie vers la Rubrique dédiée, sans duplicata dans le corps de page.

**Expiration :** le tableau de bord affiche un avertissement **60 jours** avant la date de validité et un compte à rebours en jours. Le statut passe à « expirée » dans le back-office. Le site public masque automatiquement la Qualification dès la date de validité dépassée, même si personne n’ouvre l’admin. Une qualification expirée n’est jamais présentée comme active. Pour la maintenir visible, enregistrez le certificat de renouvellement comme nouvelle Preuve documentaire avant l’échéance. Le MHVP 4\*\*\*\*, expiré le 03/03/2026, reste masqué tant qu’un renouvellement postérieur n’est pas enregistré.

---

## 8. Réalisations — Mode anonymisé ou Mode nominatif

Choisissez explicitement le Mode avant toute publication. Les deux Modes exigent la référence interne de contrat ou de dossier (`internalReference`), qui n’est jamais publiée.

| | **Mode anonymisé** | **Mode nominatif** |
|---|---|---|
| Preuve obligatoire | Référence interne de contrat ou de dossier | Référence interne **et** autorisation client écrite, enregistrée avant toute publication d’un élément identifiant |
| Identité du client | Masquée ; aucun nom, logo ni marque | Nom publié seulement après autorisation ; logo seulement avec une autorisation distincte |
| Lieu | Région par défaut ; commune seulement si elle n’identifie pas le client | Commune possible si l’autorisation la couvre |
| Photographies | Photos de chantier libérées, **sans marque client dans l’image** | Autorisation de site, licence du photographe et libérations des personnes identifiables |
| Citation | Aucune | Uniquement avec consentement écrit sur la citation exacte, dans la Fiche, jamais sur la carte |
| Montant | Interne | Interne, sauf décision explicite et documentée |

Passer du Mode anonymisé au Mode nominatif exige l’autorisation écrite **d’abord** : le silence n’est pas un accord, et un logo pris sur une source publique n’est pas une autorisation. Si une autorisation est retirée, repassez en Mode anonymisé ou dépubliez la fiche. Ne sont jamais des **Réalisations** : soumissions perdues, participations, totaux d’agrégateurs, image de banque ou générée présentée comme un projet HAY2010, chiffre non vérifié, qualification expirée.

L’affichage sur **Nos réalisations** est progressif :

- [ ] zéro **Réalisation** publiée → le repli honnête « Références sur demande. », sans carte ni image inventée ;
- [ ] une ou plusieurs Réalisations → cartes et **Fiches Réalisation** construites sur la Trame : Contexte, Interventions de HAY2010, Résultat, données techniques publiables, galerie documentaire ;
- [ ] au moins deux **Domaines d’activité** avec des projets publiés → onglets de filtre par domaine, générés uniquement à partir de ces Domaines.

Aucun seuil artificiel ne bloque la première Fiche.

---

## 9. Références client et Partenaires — deux autorisations distinctes

Une **Référence client** et un **Partenaire** sont deux enregistrements distincts. Pour chacun, vous gérez deux autorisations indépendantes, avec référence et date :

| Autorisation | Effet | Par défaut |
|---|---|---|
| Publication du **nom** (`nameAuthorization` + `nameAuthorizationRef`) | Le nom de l’organisation peut apparaître | Non : sans cette autorisation, la fiche ne publie pas |
| Affichage du **logo** (`logoAuthorization` + `logoAuthorizationRef`) | Le logo peut apparaître | **Non** : affichage en texte seul, sans emplacement vide |

Un logo exige en plus la permission du titulaire de la marque (loi 17-97, art. 154/201). Aucun logo n’est emprunté à une source publique. Une mention de marché public n’est pas une autorisation de citation. Le repli « Références sur demande. » n’est jamais une liste de clients déguisée.

---

## 10. Moyens — rôles humains et actifs réels

Un **Moyen** est un rôle humain ou un actif matériel : véhicule, engin de levage ou de terrassement, outil spécialisé. Renseignez le type, la description, la possession (`owned`) ou la mobilisation réelle (`mobilized`) avec sa pièce justificative, et la classe d’actif. Une photo n’est publiée que si elle montre l’équipement réel de l’entreprise, en couleurs naturelles, avec droits enregistrés. Aucune image de banque, aucun actif de démonstration, aucune machine générée ou recaptionnée. Un Moyen non vérifié ne produit aucune carte dans **Nos moyens**.

---

## 11. Brochure PDF — règle de téléversement (Phase 2)

En **Phase 2**, téléversez la brochure institutionnelle au format PDF dans `companyIdentity.brochure`, avec titre, version et date de téléversement.

- [ ] Le fichier est un PDF institutionnel aux couleurs de marque : bleu marine, blanc, gris clair, orange du badge, photographies en couleurs naturelles.
- [ ] Dès le téléversement, le lien apparaît automatiquement sur **À propos**, **Contact** et dans le pied de page.
- [ ] Aucune brochure téléversée = aucun lien, aucun emplacement vide, aucun message « bientôt disponible ».
- [ ] Aucun câblage page par page, aucune entrée dans la navigation principale.

Retirer le fichier retire le lien partout ; c’est réversible.

---

## 12. Photographie — documentaire, couleurs naturelles, droits enregistrés

La direction de marque est celle du [Référentiel éditorial](../spec/referentiel-editorial.md) §8 et de la [direction de marque](../brand/brand-direction.md) : photographie documentaire **en couleurs naturelles** des vrais chantiers, installations, équipements solaires et du parc matériel de HAY2010. Aucun traitement qui altère les couleurs réelles, aucun filtre, aucune image de banque présentée comme un ouvrage de l’entreprise. Les visuels Porto de l’ancien site ne sont pas des actifs HAY2010.

| Situation | Ce que vous enregistrez avant publication |
|---|---|
| Photo de chantier appartenant à l’entreprise | Propriété ou licence, autorisation écrite du site, référence dans le workflow média |
| Prise de vue commandée | Licence ou cession du photographe, droit de recadrage, référence (`rightsReference`) |
| Personne identifiable | Autorisation écrite **spécifique** (loi 09-08, art. 1) — `releaseStatus` et `releaseReference` ; un portrait du gérant exige son consentement explicite |
| Marque ou nom de client dans l’image | Autorisation du client **et** du titulaire de la marque ; en **Mode anonymisé**, la marque est retirée du cadre |
| Héros du site | Photographie vérifiée, libérée, recadrages 16:9 et 4:5, contraste du texte testé |

Chaque image porte un **texte alternatif** en français, descriptif, sans mot-clé ; une légende et un crédit quand l’image est elle-même une preuve. Toute autorisation, licence ou libération est enregistrée comme **Preuve documentaire** dans le back-office : une image non libérée ne peut pas publier. Tant qu’aucune photographie vérifiée n’est téléversée, le héros reste une composition typographique **bleu marine** propre, avec Poppins et un filet bleu badge ou orange — jamais une image de substitution, générée ou de banque.

---

## 13. Actualités — quatre formats guidés (Phase 3)

La Rubrique **Actualités** n’existe qu’en **Phase 3** et n’a pas de page « en travaux » avant cela. Ses quatre formats sont : **Chantier**, **Salon / Événement**, **Nouvel équipement**, **Partenariat**. Chaque **Actualité** porte un intitulé, une date, un format, une image autorisée, un résumé, un texte court, des liens utiles et la référence de relecture juridique (`legalReviewed` + `legalReviewRef`).

Garde-fous de la loi 88-13 : pas d’auteur, de commentaire, de flux RSS, de catégorie, de rubrique éditoriale récurrente ni de ton journalistique. Guidance annuelle : six **Actualités** par an maximum, avec avertissement à cinq. Une opération d’information régulière demanderait une décision séparée et une relecture juridique.

---

## 14. Publier, dépublier, ne jamais supprimer

1. **Préparer** : créez ou modifiez la fiche ; l’enregistrement reste en brouillon et invisible sur le site public.
2. **Prévisualiser** : utilisez l’aperçu authentifié pour relire la **Trame** réelle ; un brouillon n’a pas d’URL publique.
3. **Confirmer** : check-list, Preuve documentaire, avertissement juridique, autorisations et droits d’image ; le tableau de bord renvoie directement à ce qui manque.
4. **Publier** : bouton **Publier les modifications**. Les pages, la navigation, le pied de page et le sitemap se mettent à jour ; aucun déploiement de code.
5. **Vérifier** : ouvrez l’URL publique. Une publication n’est terminée que lorsque le changement s’affiche.
6. **Enregistrer** : laissez la preuve, la référence d’autorisation, la référence de relecture et la date sur la fiche.

**Dépublier** : menu à trois points (⋯) à côté de **Statut : Publié** → **Annuler la publication**, puis **Confirmer**. Le contenu reste dans le back-office ; l’URL publique répond 404. **Remettre en ligne** : **Publier les modifications** à nouveau. **Supprimer définitivement** n’existe pas dans l’usage courant : on dépublie, on ne supprime pas. Si une version antérieure doit revenir, restaurez-la depuis l’historique du back-office.

---

## 15. Limites, incidents et contacts

L’**Administrateur** ne peut pas inventer une Rubrique ou un Domaine, modifier les clés et slugs dérivés, révéler les identifiants légaux dans le corps commercial, réécrire les modèles de prose légale ni gérer les comptes. Ces limites sont des contraintes de schéma, pas des décisions éditoriales à contourner. Le **Développeur** intervient pour le schéma, les migrations, les comptes, les incidents et la réparation technique d’urgence ; il ne décide aucune publication. La relecture juridique, les dépôts CNDP et les autorisations signées sont des étapes professionnelles externes, pas des déploiements.

- **Connexion ou incident technique** : gestionnaire des comptes / développeur ; procédure du [runbook](../ops/runbook.md).
- **Ce que l’entreprise peut publier, autorisations, CNDP** : propriétaire et conseil juridique ; liste du [contenu attendu](contenu-attendu.md) et du [Registre des faits](../company/facts-register.md).
- **Site indisponible** : [runbook](../ops/runbook.md) ; si l’admin est indisponible, le site public statique continue de servir.
- **Cadence** : vérifiez les **Qualifications** au moins trimestriellement et à chaque avertissement à 60 jours ; revuez les droits d’image, les reçus CNDP, les Pages utilitaires légales, les coordonnées et les liens tous les trimestres.

---

## 16. Les cinq réflexes

1. Brouillon d’abord, publication ensuite, vérification sur le site public.
2. Aucune image sans droits enregistrés comme **Preuve documentaire**.
3. On dépublie, on ne supprime pas ; tout est réversible.
4. Un fait, un chiffre, un nom, une coordonnée ou une image ne devient public qu’avec sa check-list et sa preuve — jamais en touchant au code.
5. En cas de doute : dépubliez et demandez la relecture ; le repli honnête vaut mieux qu’une affirmation non prouvée.

## 17. Espace client — inviter, révoquer, réinitialiser, déverrouiller

L’**Espace client** (`/espace-client`) est privé et en lecture seule. Il est réservé aux **Contacts client**
invités par HAY2010, chacun rattaché à une seule **Organisation client** ; Odoo reste la source de référence
des dossiers et des documents partagés. L’**Administrateur** et le **Développeur** gèrent le groupe
**Espace client** du back-office ; le **Contributeur** n’y a aucun accès (403). En production, le portail
reste désactivé (`CLIENT_PORTAL_SOURCE=disabled`) tant que la porte d’activation — revue de confidentialité
et confirmation HAY2010/conseil/CNDP, vérification sur un Odoo réel de staging, règle de limitation de débit
Cloudflare — n’est pas franchie. Tant qu’il est désactivé, `/espace-client` répond 404 sans cookie ni lien
public ; ce n’est pas une panne.

**Inviter une Organisation client.** `/admin` → **Espace client** → **Organisations client** → **Créer** :
**Nom affiché** (ce que voit le client), **Référence externe (Odoo)** (l’`externalRef` exact utilisé par
Odoo, unique) et **Active** coché. Décocher **Active** bloque tous les contacts de l’organisation et
révoque leurs sessions. Une organisation qui a encore des contacts ne peut pas être supprimée.

**Inviter un Contact client.** **Espace client** → **Contacts client** → **Créer** : **E-mail** (obligatoire,
unique, enregistré en minuscules), **Nom**, **E-mail vérifié** (coché), **Organisation client** (obligatoire,
une seule) et **Actif** (coché). Un contact sans organisation valide ne peut pas être créé ni se connecter.
Changer son **Organisation client** révoque immédiatement ses sessions ouvertes.

**Émettre ou réinitialiser un identifiant e-mail/mot de passe.** Il n’y a ni inscription publique, ni lien
magique, ni réinitialisation en libre-service : un mot de passe perdu ou un premier accès se règle avec le
**Développeur**. Celui-ci exécute `npm run auth:create-client-contact` (variables `CLIENT_EMAIL`,
`CLIENT_NAME`, `CLIENT_ORG_REF`, `CLIENT_ORG_LABEL`, `CLIENT_INITIAL_PASSWORD`, ou options `--email`,
`--name`, `--org-ref`, `--org-label`, `--password`). Le mot de passe est facultatif et doit faire 12 à 128
caractères ; la commande est idempotente, crée l’organisation manquante si besoin et n’affiche jamais le mot
de passe. Pour un contact existant, le développeur peut aussi appeler
`PATCH /api/client_users/:id` avec `{ "password": "…" }` en session développeur : le champ **Mot de passe**
est en écriture seule et masqué dans le formulaire d’admin. L’Administrateur ne peut ni le définir ni le
lire. Sans mot de passe, le contact se connecte uniquement par fournisseur social.

**Connexion sociale.** Google, LinkedIn et Facebook ne sont proposés que si la paire de secrets du
fournisseur est configurée (mêmes secrets que le personnel) et si l’e-mail du fournisseur correspond à un
Contact client actif. Les URL de retour à déclarer chez chaque fournisseur sont
`${NEXT_PUBLIC_SERVER_URL}/api/client-auth/callback/{google,linkedin,facebook}`. Un e-mail non invité est
refusé et aucun compte n’est créé.

**Révoquer l’accès.** Décochez **Actif** sur le contact puis enregistrez : c’est la révocation. Toutes les
sessions clientes ouvertes de ce contact sont supprimées immédiatement et sa connexion renvoie le même 401
générique. Donner le même effet : changer son **Organisation client**, décocher **Active** sur
l’organisation (tous ses contacts), ou supprimer le contact (développeur). **Réactiver ne restaure pas les
anciennes sessions** : le contact doit se reconnecter. Préférez désactiver plutôt que supprimer, et notez
l’accès dans le journal privé de propriété.

**Déverrouiller un compte.** Après cinq échecs de mot de passe, le contact est bloqué dix minutes (même le
bon mot de passe reçoit le 401 générique pendant ce délai). Attendez dix minutes, ou en session
**Développeur** appelez `POST /api/client_users/unlock` avec `{ "email": "…" }` et le cookie de session du
personnel ; la réponse est `{ "message": "Contact client déverrouillé." }`. L’Administrateur et le
Contributeur reçoivent 403. Réactiver le contact ne lève pas le verrou.

**Mot de passe oublié ou accès bloqué.** La page de connexion indique au contact d’écrire à
`contact@hay2010.ma`. Vérifiez son identité par le canal habituel, puis réémettez un mot de passe avec
l’outil ci-dessus. Les cookies strictement nécessaires
(`__Secure-hay2010-client.session_token`, 8 heures ;
`hay2010-client.last_used_login_method`, 30 jours) et l’absence de mesure d’audience ou de traceur sont
décrits dans la politique de confidentialité, section 7. Procédure complète :
[`docs/ops/runbook.md`](../ops/runbook.md) §3 « Espace client ».

### Références

- [Référentiel éditorial](../spec/referentiel-editorial.md) — structure, voix, palette, phases.
- [ADR-0002 — Référentiel éditorial et gouvernance de la preuve par l’Administrateur](../adr/0002-referentiel-editorial-and-admin-evidence-governance.md).
- [Glossaire domaine racine](../../GLOSSARY.md) · [Registre des faits](../company/facts-register.md).
- [Architecture de l’information](../content/information-architecture.md) · [Modèle de contenu et UX du back-office](../content/content-model.md) · [Stratégie des réalisations](../content/realisations-strategy.md).
- [Direction de marque](../brand/brand-direction.md) · [Formulaires contact et carrières](../forms/contact-careers-forms.md) · [Vérification du dépôt](../build/verification.md).
