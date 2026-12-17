import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_site_settings_social_channels_placements" AS ENUM('footer', 'article', 'about');
  CREATE TYPE "public"."enum_site_settings_social_channels_platform" AS ENUM('wechat', 'bilibili', 'xiaohongshu', 'github', 'email', 'other');
  CREATE TABLE "site_settings_social_channels_placements" (
  	"order" integer NOT NULL,
  	"parent_id" varchar NOT NULL,
  	"value" "enum_site_settings_social_channels_placements",
  	"id" serial PRIMARY KEY NOT NULL
  );
  
  CREATE TABLE "site_settings_social_channels" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"platform" "enum_site_settings_social_channels_platform" DEFAULT 'wechat' NOT NULL,
  	"enabled" boolean DEFAULT true,
  	"sort_order" numeric DEFAULT 0,
  	"label" varchar NOT NULL,
  	"account_name" varchar,
  	"handle" varchar,
  	"url" varchar,
  	"qr_code_url" varchar,
  	"description" varchar
  );
  
  CREATE TABLE "site_settings" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"updated_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone
  );
  
  ALTER TABLE "site_settings_social_channels_placements" ADD CONSTRAINT "site_settings_social_channels_placements_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."site_settings_social_channels"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "site_settings_social_channels" ADD CONSTRAINT "site_settings_social_channels_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."site_settings"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "site_settings_social_channels_placements_order_idx" ON "site_settings_social_channels_placements" USING btree ("order");
  CREATE INDEX "site_settings_social_channels_placements_parent_idx" ON "site_settings_social_channels_placements" USING btree ("parent_id");
  CREATE INDEX "site_settings_social_channels_order_idx" ON "site_settings_social_channels" USING btree ("_order");
  CREATE INDEX "site_settings_social_channels_parent_id_idx" ON "site_settings_social_channels" USING btree ("_parent_id");
  INSERT INTO "site_settings" ("id", "updated_at", "created_at")
  SELECT 1, now(), now() WHERE NOT EXISTS (SELECT 1 FROM "site_settings");
  INSERT INTO "site_settings_social_channels" ("_order", "_parent_id", "id", "platform", "enabled", "sort_order", "label", "account_name", "handle", "url", "qr_code_url", "description")
  SELECT 1, s.id, 'wechat-default', 'wechat'::"enum_site_settings_social_channels_platform", true, 1, '公众号', 'AICOGLAB 公众号', NULL, NULL, '/assets/social/wechat-qrcode.jpg', '扫码关注 AICOGLAB 公众号，获取产品更新与构建记录。'
  FROM "site_settings" s
  ORDER BY s.id LIMIT 1
  ON CONFLICT ("id") DO NOTHING;
  INSERT INTO "site_settings_social_channels_placements" ("order", "parent_id", "value") VALUES
  (0, 'wechat-default', 'footer'::"enum_site_settings_social_channels_placements"),
  (1, 'wechat-default', 'article'::"enum_site_settings_social_channels_placements"),
  (2, 'wechat-default', 'about'::"enum_site_settings_social_channels_placements");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   DROP TABLE "site_settings_social_channels_placements" CASCADE;
  DROP TABLE "site_settings_social_channels" CASCADE;
  DROP TABLE "site_settings" CASCADE;
  DROP TYPE "public"."enum_site_settings_social_channels_placements";
  DROP TYPE "public"."enum_site_settings_social_channels_platform";`)
}
