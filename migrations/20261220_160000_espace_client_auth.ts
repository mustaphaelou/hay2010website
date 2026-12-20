import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TABLE "client_organizations" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"label" varchar NOT NULL,
  	"external_ref" varchar NOT NULL,
  	"active" boolean DEFAULT true,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );

  CREATE TABLE "client_users" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"email" varchar NOT NULL,
  	"name" varchar NOT NULL,
  	"email_verified" boolean DEFAULT true,
  	"image" varchar,
  	"organisation_id" integer NOT NULL,
  	"active" boolean DEFAULT true,
  	"login_attempts" numeric DEFAULT 0,
  	"lock_until" timestamp(3) with time zone,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );

  CREATE TABLE "client_sessions" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"expires_at" timestamp(3) with time zone NOT NULL,
  	"token" varchar NOT NULL,
  	"ip_address" varchar,
  	"user_agent" varchar,
  	"user_id" integer NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );

  CREATE TABLE "client_accounts" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"account_id" varchar NOT NULL,
  	"provider_id" varchar NOT NULL,
  	"user_id" integer NOT NULL,
  	"access_token" varchar,
  	"refresh_token" varchar,
  	"id_token" varchar,
  	"access_token_expires_at" timestamp(3) with time zone,
  	"refresh_token_expires_at" timestamp(3) with time zone,
  	"scope" varchar,
  	"password" varchar,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );

  CREATE TABLE "client_verifications" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"identifier" varchar NOT NULL,
  	"value" varchar NOT NULL,
  	"expires_at" timestamp(3) with time zone NOT NULL,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );

  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "client_organizations_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "client_users_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "client_sessions_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "client_accounts_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "client_verifications_id" integer;

  ALTER TABLE "client_users" ADD CONSTRAINT "client_users_organisation_id_client_organizations_id_fk" FOREIGN KEY ("organisation_id") REFERENCES "public"."client_organizations"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "client_sessions" ADD CONSTRAINT "client_sessions_user_id_client_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."client_users"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "client_accounts" ADD CONSTRAINT "client_accounts_user_id_client_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."client_users"("id") ON DELETE set null ON UPDATE no action;

  CREATE UNIQUE INDEX "client_organizations_external_ref_idx" ON "client_organizations" USING btree ("external_ref");
  CREATE INDEX "client_organizations_updated_at_idx" ON "client_organizations" USING btree ("updated_at");
  CREATE INDEX "client_organizations_created_at_idx" ON "client_organizations" USING btree ("created_at");

  CREATE UNIQUE INDEX "client_users_email_idx" ON "client_users" USING btree ("email");
  CREATE INDEX "client_users_organisation_idx" ON "client_users" USING btree ("organisation_id");
  CREATE INDEX "client_users_updated_at_idx" ON "client_users" USING btree ("updated_at");
  CREATE INDEX "client_users_created_at_idx" ON "client_users" USING btree ("created_at");

  CREATE UNIQUE INDEX "client_sessions_token_idx" ON "client_sessions" USING btree ("token");
  CREATE INDEX "client_sessions_user_idx" ON "client_sessions" USING btree ("user_id");
  CREATE INDEX "client_sessions_updated_at_idx" ON "client_sessions" USING btree ("updated_at");
  CREATE INDEX "client_sessions_created_at_idx" ON "client_sessions" USING btree ("created_at");

  CREATE INDEX "client_accounts_user_idx" ON "client_accounts" USING btree ("user_id");
  CREATE INDEX "client_accounts_updated_at_idx" ON "client_accounts" USING btree ("updated_at");
  CREATE INDEX "client_accounts_created_at_idx" ON "client_accounts" USING btree ("created_at");

  CREATE INDEX "client_verifications_updated_at_idx" ON "client_verifications" USING btree ("updated_at");
  CREATE INDEX "client_verifications_created_at_idx" ON "client_verifications" USING btree ("created_at");

  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_client_organizations_fk" FOREIGN KEY ("client_organizations_id") REFERENCES "public"."client_organizations"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_client_users_fk" FOREIGN KEY ("client_users_id") REFERENCES "public"."client_users"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_client_sessions_fk" FOREIGN KEY ("client_sessions_id") REFERENCES "public"."client_sessions"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_client_accounts_fk" FOREIGN KEY ("client_accounts_id") REFERENCES "public"."client_accounts"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_client_verifications_fk" FOREIGN KEY ("client_verifications_id") REFERENCES "public"."client_verifications"("id") ON DELETE cascade ON UPDATE no action;

  CREATE INDEX "payload_locked_documents_rels_client_organizations_id_idx" ON "payload_locked_documents_rels" USING btree ("client_organizations_id");
  CREATE INDEX "payload_locked_documents_rels_client_users_id_idx" ON "payload_locked_documents_rels" USING btree ("client_users_id");
  CREATE INDEX "payload_locked_documents_rels_client_sessions_id_idx" ON "payload_locked_documents_rels" USING btree ("client_sessions_id");
  CREATE INDEX "payload_locked_documents_rels_client_accounts_id_idx" ON "payload_locked_documents_rels" USING btree ("client_accounts_id");
  CREATE INDEX "payload_locked_documents_rels_client_verifications_id_idx" ON "payload_locked_documents_rels" USING btree ("client_verifications_id");`)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_client_organizations_fk";
   ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_client_users_fk";
   ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_client_sessions_fk";
   ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_client_accounts_fk";
   ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_client_verifications_fk";

   DROP INDEX "payload_locked_documents_rels_client_organizations_id_idx";
   DROP INDEX "payload_locked_documents_rels_client_users_id_idx";
   DROP INDEX "payload_locked_documents_rels_client_sessions_id_idx";
   DROP INDEX "payload_locked_documents_rels_client_accounts_id_idx";
   DROP INDEX "payload_locked_documents_rels_client_verifications_id_idx";

   ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "client_organizations_id";
   ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "client_users_id";
   ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "client_sessions_id";
   ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "client_accounts_id";
   ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "client_verifications_id";

   ALTER TABLE "client_users" DISABLE ROW LEVEL SECURITY;
   ALTER TABLE "client_sessions" DISABLE ROW LEVEL SECURITY;
   ALTER TABLE "client_accounts" DISABLE ROW LEVEL SECURITY;
   ALTER TABLE "client_verifications" DISABLE ROW LEVEL SECURITY;
   ALTER TABLE "client_organizations" DISABLE ROW LEVEL SECURITY;
   DROP TABLE "client_accounts" CASCADE;
   DROP TABLE "client_sessions" CASCADE;
   DROP TABLE "client_verifications" CASCADE;
   DROP TABLE "client_users" CASCADE;
   DROP TABLE "client_organizations" CASCADE;`)
}
