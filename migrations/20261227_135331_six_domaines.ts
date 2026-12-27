import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

/**
 * Six-domain taxonomy (owner editorial decision of 2026-12-27).
 *
 * The old five domain records (and their versions) are removed before the
 * slug enum is replaced: the new six-domain corpus is synced separately, and
 * no old slug can be cast to the new enum. Project relation rows that pointed
 * at the removed domain records cascade away with them.
 *
 * The previous espace-client migration shipped without a Payload snapshot
 * JSON; the generated snapshot for this migration records the whole current
 * schema, while the SQL below deliberately touches only the domain enums.
 */
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   DELETE FROM "_domaines_v";
   DELETE FROM "domaines";
   ALTER TABLE "domaines" ALTER COLUMN "slug" SET DATA TYPE text;
   DROP TYPE "public"."enum_domaines_slug";
   CREATE TYPE "public"."enum_domaines_slug" AS ENUM('electricite-reseaux', 'eclairage', 'energies-renouvelables', 'fourniture-integration-solutions-techniques', 'froid-climatisation', 'maintenance-renovation');
   ALTER TABLE "domaines" ALTER COLUMN "slug" SET DATA TYPE "public"."enum_domaines_slug" USING "slug"::"public"."enum_domaines_slug";
   ALTER TABLE "_domaines_v" ALTER COLUMN "version_slug" SET DATA TYPE text;
   DROP TYPE "public"."enum__domaines_v_version_slug";
   CREATE TYPE "public"."enum__domaines_v_version_slug" AS ENUM('electricite-reseaux', 'eclairage', 'energies-renouvelables', 'fourniture-integration-solutions-techniques', 'froid-climatisation', 'maintenance-renovation');
   ALTER TABLE "_domaines_v" ALTER COLUMN "version_slug" SET DATA TYPE "public"."enum__domaines_v_version_slug" USING "version_slug"::"public"."enum__domaines_v_version_slug";`)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   DELETE FROM "_domaines_v";
   DELETE FROM "domaines";
   ALTER TABLE "domaines" ALTER COLUMN "slug" SET DATA TYPE text;
   DROP TYPE "public"."enum_domaines_slug";
   CREATE TYPE "public"."enum_domaines_slug" AS ENUM('eclairage-public', 'installations-electriques', 'infrastructures-reseaux-electriques', 'energies-renouvelables', 'fourniture-equipements');
   ALTER TABLE "domaines" ALTER COLUMN "slug" SET DATA TYPE "public"."enum_domaines_slug" USING "slug"::"public"."enum_domaines_slug";
   ALTER TABLE "_domaines_v" ALTER COLUMN "version_slug" SET DATA TYPE text;
   DROP TYPE "public"."enum__domaines_v_version_slug";
   CREATE TYPE "public"."enum__domaines_v_version_slug" AS ENUM('eclairage-public', 'installations-electriques', 'infrastructures-reseaux-electriques', 'energies-renouvelables', 'fourniture-equipements');
   ALTER TABLE "_domaines_v" ALTER COLUMN "version_slug" SET DATA TYPE "public"."enum__domaines_v_version_slug" USING "version_slug"::"public"."enum__domaines_v_version_slug";`)
}
