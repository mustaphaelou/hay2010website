import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_projects_map_items_geometry_type" AS ENUM('line', 'point');
  CREATE TYPE "public"."enum_projects_map_items_precision" AS ENUM('exact', 'zone');
  CREATE TYPE "public"."enum__projects_v_version_map_items_geometry_type" AS ENUM('line', 'point');
  CREATE TYPE "public"."enum__projects_v_version_map_items_precision" AS ENUM('exact', 'zone');
  CREATE TABLE "projects_map_items_photos" (
  	"_order" integer NOT NULL,
  	"_parent_id" varchar NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"image_id" integer,
  	"caption" varchar
  );
  
  CREATE TABLE "projects_map_items" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"label" varchar,
  	"geometry_type" "enum_projects_map_items_geometry_type" DEFAULT 'line',
  	"geometry" jsonb,
  	"centroid_lat" numeric,
  	"centroid_lng" numeric,
  	"precision" "enum_projects_map_items_precision"
  );
  
  CREATE TABLE "_projects_v_version_map_items_photos" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"image_id" integer,
  	"caption" varchar,
  	"_uuid" varchar
  );
  
  CREATE TABLE "_projects_v_version_map_items" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" serial PRIMARY KEY NOT NULL,
  	"label" varchar,
  	"geometry_type" "enum__projects_v_version_map_items_geometry_type" DEFAULT 'line',
  	"geometry" jsonb,
  	"centroid_lat" numeric,
  	"centroid_lng" numeric,
  	"precision" "enum__projects_v_version_map_items_precision",
  	"_uuid" varchar
  );
  
  ALTER TABLE "projects" ADD COLUMN "show_on_map" boolean DEFAULT false;
  ALTER TABLE "_projects_v" ADD COLUMN "version_show_on_map" boolean DEFAULT false;
  ALTER TABLE "contact" ADD COLUMN "hq_coordinates_lat" numeric;
  ALTER TABLE "contact" ADD COLUMN "hq_coordinates_lng" numeric;
  ALTER TABLE "_contact_v" ADD COLUMN "version_hq_coordinates_lat" numeric;
  ALTER TABLE "_contact_v" ADD COLUMN "version_hq_coordinates_lng" numeric;
  ALTER TABLE "projects_map_items_photos" ADD CONSTRAINT "projects_map_items_photos_image_id_media_id_fk" FOREIGN KEY ("image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "projects_map_items_photos" ADD CONSTRAINT "projects_map_items_photos_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."projects_map_items"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "projects_map_items" ADD CONSTRAINT "projects_map_items_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_projects_v_version_map_items_photos" ADD CONSTRAINT "_projects_v_version_map_items_photos_image_id_media_id_fk" FOREIGN KEY ("image_id") REFERENCES "public"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_projects_v_version_map_items_photos" ADD CONSTRAINT "_projects_v_version_map_items_photos_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_projects_v_version_map_items"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "_projects_v_version_map_items" ADD CONSTRAINT "_projects_v_version_map_items_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."_projects_v"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "projects_map_items_photos_order_idx" ON "projects_map_items_photos" USING btree ("_order");
  CREATE INDEX "projects_map_items_photos_parent_id_idx" ON "projects_map_items_photos" USING btree ("_parent_id");
  CREATE INDEX "projects_map_items_photos_image_idx" ON "projects_map_items_photos" USING btree ("image_id");
  CREATE INDEX "projects_map_items_order_idx" ON "projects_map_items" USING btree ("_order");
  CREATE INDEX "projects_map_items_parent_id_idx" ON "projects_map_items" USING btree ("_parent_id");
  CREATE INDEX "_projects_v_version_map_items_photos_order_idx" ON "_projects_v_version_map_items_photos" USING btree ("_order");
  CREATE INDEX "_projects_v_version_map_items_photos_parent_id_idx" ON "_projects_v_version_map_items_photos" USING btree ("_parent_id");
  CREATE INDEX "_projects_v_version_map_items_photos_image_idx" ON "_projects_v_version_map_items_photos" USING btree ("image_id");
  CREATE INDEX "_projects_v_version_map_items_order_idx" ON "_projects_v_version_map_items" USING btree ("_order");
  CREATE INDEX "_projects_v_version_map_items_parent_id_idx" ON "_projects_v_version_map_items" USING btree ("_parent_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "projects_map_items_photos" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "projects_map_items" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_projects_v_version_map_items_photos" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "_projects_v_version_map_items" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "projects_map_items_photos" CASCADE;
  DROP TABLE "projects_map_items" CASCADE;
  DROP TABLE "_projects_v_version_map_items_photos" CASCADE;
  DROP TABLE "_projects_v_version_map_items" CASCADE;
  ALTER TABLE "projects" DROP COLUMN "show_on_map";
  ALTER TABLE "_projects_v" DROP COLUMN "version_show_on_map";
  ALTER TABLE "contact" DROP COLUMN "hq_coordinates_lat";
  ALTER TABLE "contact" DROP COLUMN "hq_coordinates_lng";
  ALTER TABLE "_contact_v" DROP COLUMN "version_hq_coordinates_lat";
  ALTER TABLE "_contact_v" DROP COLUMN "version_hq_coordinates_lng";
  DROP TYPE "public"."enum_projects_map_items_geometry_type";
  DROP TYPE "public"."enum_projects_map_items_precision";
  DROP TYPE "public"."enum__projects_v_version_map_items_geometry_type";
  DROP TYPE "public"."enum__projects_v_version_map_items_precision";`)
}
