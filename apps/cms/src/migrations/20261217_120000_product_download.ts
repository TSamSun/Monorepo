import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "products" ADD COLUMN "download_url" varchar;
  ALTER TABLE "products_locales" ADD COLUMN "download_label" varchar;
  ALTER TABLE "_products_v" ADD COLUMN "version_download_url" varchar;
  ALTER TABLE "_products_v_locales" ADD COLUMN "version_download_label" varchar;`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "products" DROP COLUMN "download_url";
  ALTER TABLE "products_locales" DROP COLUMN "download_label";
  ALTER TABLE "_products_v" DROP COLUMN "version_download_url";
  ALTER TABLE "_products_v_locales" DROP COLUMN "version_download_label";`)
}
