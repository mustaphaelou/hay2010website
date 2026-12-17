import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_projects_project_status" AS ENUM('livre', 'en-cours');
  CREATE TYPE "public"."enum__projects_v_version_project_status" AS ENUM('livre', 'en-cours');
  ALTER TABLE "projects" ADD COLUMN "project_status" "enum_projects_project_status" DEFAULT 'livre' NOT NULL;
  ALTER TABLE "projects" ADD COLUMN "expected_completion" numeric;
  ALTER TABLE "_projects_v" ADD COLUMN "version_project_status" "enum__projects_v_version_project_status" DEFAULT 'livre' NOT NULL;
  ALTER TABLE "_projects_v" ADD COLUMN "version_expected_completion" numeric;
  CREATE INDEX "projects_project_status_idx" ON "projects" USING btree ("project_status");
  CREATE INDEX "_projects_v_version_version_project_status_idx" ON "_projects_v" USING btree ("version_project_status");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   DROP INDEX "projects_project_status_idx";
  DROP INDEX "_projects_v_version_version_project_status_idx";
  ALTER TABLE "projects" DROP COLUMN "project_status";
  ALTER TABLE "projects" DROP COLUMN "expected_completion";
  ALTER TABLE "_projects_v" DROP COLUMN "version_project_status";
  ALTER TABLE "_projects_v" DROP COLUMN "version_expected_completion";
  DROP TYPE "public"."enum_projects_project_status";
  DROP TYPE "public"."enum__projects_v_version_project_status";`)
}
