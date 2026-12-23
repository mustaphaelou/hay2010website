# Remise HAY2010 — dossier de livraison

**Objet :** les documents de la remise du site de Phase 1 (ticket #34) : formation, guide de l’Administrateur,
fiche de propriété, contenus attendus, et comment vérifier soi-même ce qui est livré.

**Règle de lecture :** le dépôt prouve le **logiciel** ; il ne prouve pas les **personnes**. Une séance
de formation non tenue, une fiche non signée ou une déclaration CNDP non déposée restent **à faire**
même si tous les tests passent. Le tableau §3 sépare les deux.

## 1. Les documents

| Document | Pour qui | Contenu |
|---|---|---|
| [`guide-editeur.md`](guide-editeur.md) | **Administrateur** | Connexion, tableau de bord de conformité, Éléments conditionnés et Preuves documentaires, neuf Rubriques et six Domaines, photographie et droits, limites, qui appeler |
| [`formation.md`](formation.md) | Propriétaire + développeur | Plan de la séance de 2 h (agenda, ateliers), check-list d’acceptation, fiche de séance et signature, suivi |
| [`ownership.md`](ownership.md) | Propriétaire + développeur + conseil | **Modèle** de fiche de propriété et d’accès (domaine, DNS, hébergement, sauvegardes, comptes, signature) |
| [`contenu-attendu.md`](contenu-attendu.md) | **Administrateur** | Ce qu’il reste à enregistrer, par Phase 1 / Phase 2 / Phase 3 : Preuves documentaires, champs du back-office où les déposer, surfaces déverrouillées |
| [`../ops/runbook.md`](../ops/runbook.md) | Opérateur / second opérateur | Exploitation : identité, environnements, variables, déploiement, sauvegardes, restauration, incidents |
| [`../ops/deploy.md`](../ops/deploy.md) | Opérateur | Procédure de déploiement et de retour arrière (CI → GHCR → Coolify) |
| [`../ops/external-steps.md`](../ops/external-steps.md) | Opérateur | Ce qui ne s’exécute pas depuis le dépôt (VPS, DNS, Access, R2) |
| [Programme de sécurité](../security/security-program.md) | Développeur, opérateur, propriétaire | Menaces, norme ASVS, périmètre et blocage ; [checklist ASVS](../security/asvs-checklist.md), [registre des dérogations](../security/waiver-register.md), [checklist trimestrielle](../security/quarterly-checklist.md) |
| [`../build/cms.md`](../build/cms.md) | Développeur | Back-office : modèle de contenu, rôles, droits des médias, seed, migrations, limites |
| [`../build/p1-audit.md`](../build/p1-audit.md) | Tous | **Rapport d’audit de la Phase 1** (ticket #33) : parité fixtures/CMS, clavier, motion, breakpoints, budgets, claims. *Attendu en parallèle du #34 : si le fichier n’existe pas encore, l’audit n’est pas livré — ne pas le considérer comme fait.* |

Références de décision utiles : [Référentiel éditorial](../spec/referentiel-editorial.md) (structure, voix, palette, phases),
[ADR-0002](../adr/0002-referentiel-editorial-and-admin-evidence-governance.md) (gouvernance de la preuve par l’**Administrateur**),
[glossaire domaine racine](../../GLOSSARY.md), `docs/content/content-model.md` (modèle de contenu et UX du back-office),
`docs/company/facts-register.md` (faits publiables et actions de l’**Administrateur**),
`docs/legal/cndp-filings-launch-compliance.md` (déclarations et jalons de lancement),
`docs/adr/0001-cahier-des-charges-governs-structure.md` (décision historique, supplantée par ADR-0002),
`docs/hosting/deployment-decision.md` (hébergement et propriété).

## 2. Comment vérifier la remise (depuis un dépôt propre)

Prérequis : Node 26, npm 11, Docker disponible, un checkout propre du dépôt.

### 2.1 La vérification du dépôt (aucune base de données)

```bash
npm ci
rm -rf .next
npm run typecheck
npm run lint
TEST_HTTP_PORT=3134 npm test        # 6 scénarios, ~7 min (construit et sert l’app)
```

Pour itérer sans reconstruire : `SKIP_BUILD=1 TEST_HTTP_SCENARIO=p1 npm test`.
Vérifications d’exploitation : `npm run check:ops` ; répétition de sauvegarde/restauration :
`npm run rehearse:backup`.

### 2.2 Le site public en local (source de contenu « fixture », sans base)

```bash
rm -rf .next && npm run build
npm run start -- -p 3134            # http://127.0.0.1:3134
```

Contrôles attendus : les pages de Phase 1 répondent 200 ; les **Rubriques** non publiées répondent 404 ; `/en` répond 404 ;
aucun formulaire, aucune bannière, aucun script d’analyse. C’est le corpus que la vérification teste.

### 2.3 Le back-office en local (Payload + Postgres, mode CMS)

```bash
docker run -d --rm --name hay2010-pg-34 \
  -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=hay2010 -p 5534:5432 postgres:16-alpine
export DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5534/hay2010
export PAYLOAD_SECRET=dev-only-placeholder-not-a-real-secret
export BETTER_AUTH_SECRET=dev-only-better-auth-placeholder-not-a-secret
export NEXT_PUBLIC_SERVER_URL=http://127.0.0.1:3134
npm run migrate
npm run seed
CONTENT_SOURCE=cms npm run build
CONTENT_SOURCE=cms npm run start -- -p 3134   # admin : http://127.0.0.1:3134/admin
```

- L’admin local est **développement uniquement** : les comptes seed sont
  `developpeur@hay2010.test` (Développeur), `proprietaire@hay2010.test` (Propriétaire),
  `contributeur@hay2010.test` (Contributeur), mot de passe `hay2010-dev-only` sauf
  `CMS_SEED_PASSWORD` (connexion e-mail/mot de passe sur `/admin/login`). Sans
  identifiants OAuth dans l’environnement, seuls le formulaire e-mail/mot de passe
  est affiché. **Ce ne sont pas les identifiants de production.**
- Vérifier : le tableau de bord affiche les actions de conformité (validations de Phase 1 manquantes,
  échéances de **Qualifications**, droits d’image en attente) avec un lien direct vers chaque champ à compléter ;
  une modification de texte publiée apparaît sans reconstruction ; dépublier une page la fait répondre
  404 (le contenu reste dans l’admin) ; publier une page avec une image non « Validés » est refusé.

### 2.4 L’acceptation CMS complète (base jetable, parité incluse)

```bash
npm run test:cms
```

Le script crée une base Postgres jetable (`hay2010-pg-30`, port 5530), applique les migrations depuis
zéro, seed, construit les deux modes (fixture puis CMS), compare la matrice de routes de la Phase 1, exécute la
suite `tests/cms/**`, puis nettoie. Il ne remplace pas la vérification du dépôt ; les deux sont complémentaires.

### 2.5 Où vit l’admin

| Environnement | URL | Accès |
|---|---|---|
| Production (après lancement) | `https://hay2010.ma/admin` | compte **Administrateur** / Développeur |
| Staging | `https://staging.hay2010.ma/admin` | Cloudflare Access (e-mails autorisés) puis compte Payload |
| Local | `http://127.0.0.1:3134/admin` | comptes de développement ci-dessus |

Les identifiants de production ne sont **jamais** dans le dépôt : voir `ownership.md` (gestionnaire de
mots de passe, accès délégué) et `docs/ops/runbook.md` §1 et §3.

### 2.6 Espace client — inviter, révoquer, réinitialiser, déverrouiller

L’**Espace client** (`/espace-client`) est privé, en lecture seule et réservé aux **Contacts client** invités
par HAY2010 et rattachés à une **Organisation client**. Odoo reste la source de référence des dossiers et
documents partagés. Seuls l’**Administrateur** (`owner`) et le **Développeur** (`developer`) gèrent le groupe
**Espace client** du back-office ; le **Contributeur** n’y a aucun accès. La procédure complète et les
variables d’environnement sont dans [`docs/ops/runbook.md`](../ops/runbook.md) §3 « Espace client ».

1. **Organisation client** — `/admin` → **Espace client** → **Organisations client** → **Créer** :
   renseignez **Nom affiché**, **Référence externe (Odoo)** (l’`externalRef` exact utilisé par Odoo) et
   laissez **Active** coché.
2. **Contact client** — **Espace client** → **Contacts client** → **Créer** : **E-mail** (normalisé en
   minuscules, unique), **Nom**, **E-mail vérifié**, **Organisation client** (une seule, obligatoire) et
   **Actif**. Un contact sans organisation valide ne peut pas être créé ni se connecter.
3. **Identifiant e-mail/mot de passe** — il n’existe ni inscription publique, ni lien magique, ni
   réinitialisation en libre-service. Le **Développeur** émet ou remplace le mot de passe (12–128
   caractères) avec `npm run auth:create-client-contact` (variables `CLIENT_EMAIL`, `CLIENT_NAME`,
   `CLIENT_ORG_REF`, `CLIENT_ORG_LABEL`, `CLIENT_INITIAL_PASSWORD` ou options `--email`, `--name`,
   `--org-ref`, `--org-label`, `--password`) — idempotent, il ne réaffiche jamais le mot de passe — ou,
   pour un contact existant, par `PATCH /api/client_users/:id` avec `{ "password": "…" }` en session
   développeur. Le champ **Mot de passe** est en écriture seule, masqué dans le formulaire d’admin : ni
   l’Administrateur ni le Contributeur ne peuvent le définir ou le lire. Omettre le mot de passe crée un
   accès par fournisseur social uniquement.
4. **Connexion sociale** — Google, LinkedIn et Facebook ne sont proposés que si la paire de secrets du
   fournisseur est configurée (mêmes secrets que le personnel) et si l’e-mail renvoyé par le fournisseur
   correspond à un Contact client actif. Déclarez aussi les retours
   `${NEXT_PUBLIC_SERVER_URL}/api/client-auth/callback/{google,linkedin,facebook}` chez chaque fournisseur.
   Un e-mail non invité est refusé, sans création de compte.
5. **Révoquer** — décochez **Actif** sur le contact (ou changez son **Organisation client**, ou décochez
   **Active** sur l’organisation pour tous ses contacts, ou supprimez le contact — développeur). Les
   sessions clientes ouvertes sont supprimées **immédiatement** et la connexion renvoie le même 401
   générique. **Réactiver ne restaure pas les anciennes sessions** : le contact doit se reconnecter.
   Révoguer = désactiver ; préférez la désactivation à la suppression. Notez tout changement dans le
   journal d’accès privé.
6. **Déverrouiller** — après cinq échecs de mot de passe, le compte est bloqué dix minutes. Attendez dix
   minutes ou, en session **Développeur**, appelez `POST /api/client_users/unlock` avec
   `{ "email": "…" }` (l’Administrateur et le Contributeur reçoivent 403). Réactiver le contact ne lève
   pas le verrou.
7. **Mot de passe oublié** — le contact écrit à `contact@hay2010.ma` ; vérifiez son identité puis
   réémettez un mot de passe avec l’outil ci-dessus. Les cookies strictement nécessaires
   (`__Secure-hay2010-client.session_token`, 8 h ; `hay2010-client.last_used_login_method`, 30 jours) et
   l’absence de mesure d’audience ou de traceur sont décrits dans la politique de confidentialité §7.

Avant toute identité client réelle, la porte d’activation doit être franchie : revue de confidentialité
datée et confirmation HAY2010/conseil/CNDP, vérification sur un Odoo réel de staging, règle de limitation
de débit Cloudflare sur `/api/client-auth/*`. Sans elles, `CLIENT_PORTAL_SOURCE` reste `disabled` en
production (toutes les routes répondent 404, sans cookie ni lien public). Voir
[`docs/legal/2026-12-23-espace-client-privacy-review.md`](../legal/2026-12-23-espace-client-privacy-review.md)
et [`docs/ops/external-steps.md`](../ops/external-steps.md) §7.

## 3. Statut de la remise — dépôt vs humain

| Élément | État |
|---|---|
| Site de Phase 1, contenu seedé, états de publication, SEO, sitemap, 404, redirections | **Livré dans le dépôt** (vérification HTTP verte) |
| Back-office Payload : rôles, brouillons, publier/dépublier, droits médias, tableau de bord de conformité actionnable | **Livré dans le dépôt** (vérifié par `npm run test:cms`) |
| Guide de l’Administrateur, plan de formation, modèle de propriété, checklist contenu | **Livré dans le dépôt** (ce dossier) |
| Runbook, déploiement, retour arrière, sauvegardes, restauration | **Livré dans le dépôt** (procédures) ; exécution réelle sur le staging/production **à faire** |
| Séance de formation de 2 h **enregistrée** + sign-off du propriétaire | **À faire (humain)** — `formation.md` §6 |
| Fiche de propriété **signée** + transfert/rotation des accès | **À faire (humain/juridique)** — `ownership.md` |
| Déploiement réel sur staging et vérifications externes | **À faire (opérateur)** — `docs/ops/external-steps.md` |
| Déclarations CNDP F-211 / F-113 / F-214 / F-118 | **À faire (propriétaire + conseil)** |
| Contenus et preuves du propriétaire (RC, ONEE, permissions, boîtes mail, offres) | **À faire (propriétaire)** — `contenu-attendu.md` |
| Documents historiques (comparaison et registre des écarts) | **Conservés à titre documentaire** — supplantés par `docs/adr/0002-referentiel-editorial-and-admin-evidence-governance.md` |
| Audit de la Phase 1 (ticket #33) | **Attendu** — `docs/build/p1-audit.md` |
| Espace client : domaine d’identité séparé, accès sur invitation, lecture seule de l’Odoo, cookies et politique de confidentialité | **Livré dans le dépôt** (vérification HTTP, contrat Odoo sur faux serveur local, `npm run test:cms`, tests légaux) |
| Espace client : mise en service en production | **À faire (humain/externe)** — confirmation HAY2010/conseil/CNDP, vérification sur un Odoo réel de staging, règle Cloudflare ; d’ici là `CLIENT_PORTAL_SOURCE=disabled` |

La liste consolidée des actions humaines restantes est aussi tenue dans
[`docs/ops/runbook.md`](../ops/runbook.md) §8 « Reste à faire côté HAY2010 / opérateur ».

## 4. Ordre de lecture conseillé

1. `guide-editeur.md` (l’**Administrateur**) ;
2. `formation.md` (organiser et signer la séance) ;
3. `ownership.md` (faire signer, ranger hors dépôt) ;
4. `contenu-attendu.md` (prioriser les preuves) ;
5. `docs/ops/runbook.md` + `docs/ops/deploy.md` (l’opérateur qui reprend la technique).
