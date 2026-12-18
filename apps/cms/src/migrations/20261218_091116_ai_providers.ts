import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_ai_providers_capabilities" AS ENUM('text', 'figure');
  CREATE TYPE "public"."enum_ai_providers_type" AS ENUM('openai-compatible', 'napkin', 'anthropic');
  CREATE TABLE "ai_providers_capabilities" (
  	"order" integer NOT NULL,
  	"parent_id" integer NOT NULL,
  	"value" "enum_ai_providers_capabilities",
  	"id" serial PRIMARY KEY NOT NULL
  );
  
  CREATE TABLE "ai_providers" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"name" varchar NOT NULL,
  	"type" "enum_ai_providers_type" DEFAULT 'openai-compatible' NOT NULL,
  	"base_url" varchar,
  	"model" varchar,
  	"api_key_input" varchar,
  	"api_key_encrypted" varchar,
  	"api_key_last4" varchar,
  	"enabled" boolean DEFAULT true,
  	"default_text" boolean DEFAULT false,
  	"default_figure" boolean DEFAULT false,
  	"sort_order" numeric DEFAULT 0,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "ai_providers_id" integer;
  ALTER TABLE "ai_providers_capabilities" ADD CONSTRAINT "ai_providers_capabilities_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."ai_providers"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "ai_providers_capabilities_order_idx" ON "ai_providers_capabilities" USING btree ("order");
  CREATE INDEX "ai_providers_capabilities_parent_idx" ON "ai_providers_capabilities" USING btree ("parent_id");
  CREATE INDEX "ai_providers_updated_at_idx" ON "ai_providers" USING btree ("updated_at");
  CREATE INDEX "ai_providers_created_at_idx" ON "ai_providers" USING btree ("created_at");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_ai_providers_fk" FOREIGN KEY ("ai_providers_id") REFERENCES "public"."ai_providers"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "payload_locked_documents_rels_ai_providers_id_idx" ON "payload_locked_documents_rels" USING btree ("ai_providers_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "ai_providers_capabilities" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "ai_providers" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "ai_providers_capabilities" CASCADE;
  DROP TABLE "ai_providers" CASCADE;
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_ai_providers_fk";
  
  DROP INDEX "payload_locked_documents_rels_ai_providers_id_idx";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "ai_providers_id";
  DROP TYPE "public"."enum_ai_providers_capabilities";
  DROP TYPE "public"."enum_ai_providers_type";`)
}
