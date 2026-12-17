import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_posts_content_format" AS ENUM('lexical', 'markdown');
  CREATE TYPE "public"."enum__posts_v_version_content_format" AS ENUM('lexical', 'markdown');
  ALTER TABLE "posts" ADD COLUMN "content_format" "enum_posts_content_format" DEFAULT 'lexical';
  ALTER TABLE "posts_locales" ADD COLUMN "content_markdown" varchar;
  ALTER TABLE "_posts_v" ADD COLUMN "version_content_format" "enum__posts_v_version_content_format" DEFAULT 'lexical';
  ALTER TABLE "_posts_v_locales" ADD COLUMN "version_content_markdown" varchar;`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "posts" DROP COLUMN "content_format";
  ALTER TABLE "posts_locales" DROP COLUMN "content_markdown";
  ALTER TABLE "_posts_v" DROP COLUMN "version_content_format";
  ALTER TABLE "_posts_v_locales" DROP COLUMN "version_content_markdown";
  DROP TYPE "public"."enum_posts_content_format";
  DROP TYPE "public"."enum__posts_v_version_content_format";`)
}
