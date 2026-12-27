/**
 * Embedded Payload 3 configuration — tickets #29 (foundation) and #30 (content
 * types, seed, gate visibility).
 *
 * One deployment: the admin is served by this Next.js app at `/admin` on the
 * same origin, the REST API at `/api`, GraphQL at `/api/graphql`, and Postgres
 * holds content and accounts (docs/content/content-model.md §1, §11).
 *
 * Content types (#30): seven page/listing globals (homepage, entreprise,
 * metiers, realisations, contact, carrieres, actualites) and four collections
 * (domaines, projects, jobs, communiques) plus the #29 users/media collections.
 * The code that publishes them stays code-owned: gates, identity, approved
 * claims, nav labels, SEO defaults, link targets and route keys are not Payload
 * fields (content model §3).
 *
 * Command surface (see docs/build/cms.md):
 *   npm run generate:types       # regenerate + commit payload-types.ts
 *   npm run generate:importmap   # regenerate + commit app/(payload)/admin/importMap.js
 *   npm run migrate:create -- <name> [--skip-empty]
 *   npm run migrate / migrate:status
 *   npm run seed                 # dev bootstrap: accounts, media, fixture corpus
 *   npm run test:cms             # disposable Postgres + CMS build + parity + HTTP suite
 *
 * The content frontend never imports this file: the `cms` content provider
 * (lib/content/providers/cms.ts) is the only consumer, loaded through a dynamic
 * import so fixture builds and `npm test` need no database.
 */
import path from "node:path"
import { fileURLToPath } from "node:url"

import { postgresAdapter } from "@payloadcms/db-postgres"
import { lexicalEditor } from "@payloadcms/richtext-lexical"
import { s3Storage } from "@payloadcms/storage-s3"
import { en } from "@payloadcms/translations/languages/en"
import { fr } from "@payloadcms/translations/languages/fr"
import {
  betterAuthCollections,
  createBetterAuthPlugin,
} from "@delmaredigital/payload-better-auth"
import { buildConfig } from "payload"
import sharp from "sharp"

import { isDeveloper } from "./access/roles"
import { Communiques } from "./collections/Communiques"
import { ClientAccounts } from "./collections/ClientAccounts"
import { ClientLogos } from "./collections/ClientLogos"
import { ClientOrganizations } from "./collections/ClientOrganizations"
import { ClientSessions } from "./collections/ClientSessions"
import { ClientUsers } from "./collections/ClientUsers"
import { ClientVerifications } from "./collections/ClientVerifications"
import { Domaines } from "./collections/Domaines"
import { Jobs } from "./collections/Jobs"
import { Media } from "./collections/Media"
import { Projects } from "./collections/Projects"
import { Users } from "./collections/Users"
import { Actualites } from "./globals/Actualites"
import { Carrieres } from "./globals/Carrieres"
import { Contact } from "./globals/Contact"
import { Entreprise } from "./globals/Entreprise"
import { Homepage } from "./globals/Homepage"
import { Metiers } from "./globals/Metiers"
import { Realisations } from "./globals/Realisations"
import { buildBetterAuthOptions, createStaffAuth } from "./lib/auth/config"
import { STAFF_ROLES } from "./lib/auth/policy"
import { readRuntimeConfig } from "./lib/runtime-config"
import { s3StorageOptions } from "./lib/payload/storage"

const filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(filename)

/**
 * One validated view of the deployment environment. Runtime Config owns the
 * build-phase tolerance and fails closed on a running CMS deployment with a
 * missing secret or database, before Payload can accept a request.
 */
const runtime = readRuntimeConfig()

/**
 * `PAYLOAD_SECRET` signs sessions and tokens. It is required for a running
 * admin (set in `.env.local` / Coolify), never committed. An empty value is
 * tolerated by `buildConfig` so `next build` — which compiles the `(payload)`
 * routes without booting an admin — does not need a runtime secret. A running
 * CMS deployment without one fails closed in Runtime Config.
 */
const secret = runtime.payloadSecret ?? ""

/**
 * Better Auth owns the staff sign-in flows (Google, LinkedIn, Facebook and
 * e-mail/password), the last-used-method cookie and the sessions; its
 * collections (sessions, accounts, verifications) are generated from this one
 * options object, the same one the live instance is created from in `onInit`.
 * The live secret/base URL/database are attached in `createStaffAuth`.
 */
const authOptions = buildBetterAuthOptions(runtime)

export default buildConfig({
  admin: {
    user: Users.slug,
    importMap: { baseDir: path.resolve(dirname) },
    meta: {
      titleSuffix: "— HAY2010",
      description: "Back-office du site HAY2010.",
      icons: [
        {
          type: "image/svg+xml",
          rel: "icon",
          url: "/icon.svg",
        },
        {
          type: "image/x-icon",
          rel: "icon",
          url: "/favicon.ico",
        },
      ],
    },
    components: {
      /**
       * Read-only panels above the dashboard (#30): the pages the code keeps
       * gated and why, and the code-owned constants the owner may copy but
       * never edit. Both come from `lib/` literals, not from the database, so a
       * CMS record can never change what they say.
       */
      beforeDashboard: ["/components/admin/dashboard-panels#DashboardPanels"],
    },
  },
  collections: [
    Users,
    Media,
    ClientLogos,
    Domaines,
    Projects,
    Jobs,
    Communiques,
    ClientOrganizations,
    ClientUsers,
    ClientSessions,
    ClientAccounts,
    ClientVerifications,
  ],
  globals: [
    Homepage,
    Entreprise,
    Metiers,
    Realisations,
    Contact,
    Carrieres,
    Actualites,
  ],
  editor: lexicalEditor(),
  secret,
  serverURL: runtime.serverUrl,
  typescript: {
    outputFile: path.resolve(dirname, "payload-types.ts"),
  },
  db: postgresAdapter({
    pool: {
      connectionString: runtime.databaseUrl ?? undefined,
    },
    migrationDir: path.resolve(dirname, "migrations"),
    /**
     * No `prodMigrations`: migrations are an explicit deploy step, not a side
     * effect of `next build` (docs/build/cms.md "Migrations"). Enabling it here
     * makes `next build` initialize Payload and run migrations while it
     * prerenders CMS-backed pages, which blocks on an interactive prompt for a
     * database that was not migration-managed (verified in #29 research).
     */
  }),
  sharp,
  i18n: {
    supportedLanguages: { en, fr },
    fallbackLanguage: "fr",
  },
  plugins: [
    /**
     * Better Auth staff authentication. `users` stays ours (see
     * `collections/Users.ts`); `sessions`, `accounts` and `verifications` are
     * generated from Better Auth's schema. The developer may inspect them in
     * the admin; REST cannot create or rewrite auth records, and the plugin
     * locks token/secret fields in the admin UI.
     *
     * `firstUserAdmin` is off: nobody self-registers. Role assignment stays
     * developer-only in Users (`access.create` + the role field's own access).
     */
    betterAuthCollections({
      betterAuthOptions: authOptions,
      skipCollections: ["user"],
      adminGroup: "Authentification",
      firstUserAdmin: false,
      acknowledgeRoleGuardDisabled: true,
      access: {
        read: isDeveloper,
        create: () => false,
        update: () => false,
        delete: isDeveloper,
      },
      customizeCollection: (modelKey, collection) => {
        const labels: Record<string, { singular: string; plural: string }> = {
          session: { singular: "Session", plural: "Sessions" },
          account: { singular: "Compte lié", plural: "Comptes liés" },
          verification: { singular: "Vérification", plural: "Vérifications" },
        }
        const label = labels[modelKey]
        return label ? { ...collection, labels: label } : collection
      },
    }),
    createBetterAuthPlugin({
      createAuth: (payload) => createStaffAuth(payload, authOptions, runtime),
      admin: {
        betterAuthOptions: authOptions,
        logoutButtonComponent: "/components/admin/auth/logout-button#LogoutButton",
        loginViewComponent: "/components/admin/auth/login-view#AdminLoginView",
        login: {
          title: "Se connecter",
          afterLoginPath: "/admin",
          requiredRole: [...STAFF_ROLES],
          enablePassword: true,
          enableSignUp: false,
          enableForgotPassword: false,
          enableSocial: true,
        },
      },
    }),
    s3Storage(s3StorageOptions(runtime.storage)),
  ],
})
