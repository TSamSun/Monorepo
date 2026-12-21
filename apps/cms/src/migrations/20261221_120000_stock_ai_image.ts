import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TYPE "public"."enum_ai_providers_capabilities" ADD VALUE IF NOT EXISTS 'image';
  ALTER TYPE "public"."enum_ai_providers_type" ADD VALUE IF NOT EXISTS 'openai-images';
  ALTER TABLE "ai_providers" ADD COLUMN IF NOT EXISTS "default_image" boolean DEFAULT false;
  ALTER TABLE "ai_providers" ADD COLUMN IF NOT EXISTS "image_size" varchar DEFAULT '1024x1024';
  ALTER TABLE "ai_providers" ADD COLUMN IF NOT EXISTS "image_quality" varchar DEFAULT 'auto';

  CREATE TYPE "public"."enum_stock_providers_provider" AS ENUM('pexels', 'unsplash', 'pixabay');
  CREATE TABLE "stock_providers" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"provider" "enum_stock_providers_provider" NOT NULL,
  	"name" varchar NOT NULL,
  	"api_key_input" varchar,
  	"api_key_encrypted" varchar,
  	"api_key_last4" varchar,
  	"enabled" boolean DEFAULT true,
  	"is_default" boolean DEFAULT false,
  	"sort_order" numeric DEFAULT 0,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );

  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "stock_providers_id" integer;
  CREATE UNIQUE INDEX "stock_providers_provider_idx" ON "stock_providers" USING btree ("provider");
  CREATE INDEX "stock_providers_updated_at_idx" ON "stock_providers" USING btree ("updated_at");
  CREATE INDEX "stock_providers_created_at_idx" ON "stock_providers" USING btree ("created_at");
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_stock_providers_fk" FOREIGN KEY ("stock_providers_id") REFERENCES "public"."stock_providers"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "payload_locked_documents_rels_stock_providers_id_idx" ON "payload_locked_documents_rels" USING btree ("stock_providers_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "stock_providers" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "stock_providers" CASCADE;
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_stock_providers_fk";

  DROP INDEX "payload_locked_documents_rels_stock_providers_id_idx";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "stock_providers_id";
  DROP TYPE "public"."enum_stock_providers_provider";
  ALTER TABLE "ai_providers" DROP COLUMN IF EXISTS "image_quality";
  ALTER TABLE "ai_providers" DROP COLUMN IF EXISTS "image_size";
  ALTER TABLE "ai_providers" DROP COLUMN IF EXISTS "default_image";`)
}
