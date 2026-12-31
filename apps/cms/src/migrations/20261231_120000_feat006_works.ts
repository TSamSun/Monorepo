import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres'

/**
 * FEAT-006 T-001（AC-001、AC-003 后台部分）：products 集合「作品」口径改造。
 *
 * 沿用仓库手写 SQL 迁移惯例（`20261217_120000_product_download.ts` / `20261220_120000_stock_pixabay.ts`，
 * 无 drizzle .json 快照）：
 * - 加列：`products.link_url`（作品链接，varchar）、`products.sort_order`（排序，numeric，可空无默认值）；
 *   版本表 `_products_v` 同步 `version_link_url` / `version_sort_order`（`version_` 前缀，先例 `20261217_120000`）。
 * - 回填：现有记录的作品链接取 `download_url`（生产 navalism → https://navalism.aicoglab.com/），
 *   带 `IS NULL` 守卫保证幂等；版本表同步回填，保证版本历史/恢复一致。
 * - 可见文案（AC-003 / Q-D3 已确认）：站点设置渠道描述 `replace('产品更新','作品更新')`
 *   （种子文案来自 `20261217_132620_site_settings_social.ts`「获取产品更新与构建记录」）。
 *
 * 说明：本地 dev（`push:true`）由 Payload 自动同步 schema，本迁移主要面向生产（`push:false`，cms 容器启动 `payload migrate`）；
 * 若在已 push 过的库上直接执行 up，ADD COLUMN 会因列已存在报错，需在干净库/生产库执行。
 * down：删除四列并反向替换渠道描述（回填数据随列删除丢失，不可逆，仅用于灾难回滚）。
 */
export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "products" ADD COLUMN "link_url" varchar;
  ALTER TABLE "products" ADD COLUMN "sort_order" numeric;
  ALTER TABLE "_products_v" ADD COLUMN "version_link_url" varchar;
  ALTER TABLE "_products_v" ADD COLUMN "version_sort_order" numeric;
  UPDATE "products" SET "link_url" = "download_url"
  WHERE "link_url" IS NULL AND "download_url" IS NOT NULL;
  UPDATE "_products_v" SET "version_link_url" = "version_download_url"
  WHERE "version_link_url" IS NULL AND "version_download_url" IS NOT NULL;
  UPDATE "site_settings_social_channels"
  SET "description" = replace("description", '产品更新', '作品更新')
  WHERE "description" LIKE '%产品更新%';`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   UPDATE "site_settings_social_channels"
  SET "description" = replace("description", '作品更新', '产品更新')
  WHERE "description" LIKE '%作品更新%';
  ALTER TABLE "_products_v" DROP COLUMN "version_sort_order";
  ALTER TABLE "_products_v" DROP COLUMN "version_link_url";
  ALTER TABLE "products" DROP COLUMN "sort_order";
  ALTER TABLE "products" DROP COLUMN "link_url";`)
}
