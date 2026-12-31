import * as migration_20261217_060819_initial from './20261217_060819_initial';
import * as migration_20261217_083711_m2_content from './20261217_083711_m2_content';
import * as migration_20261217_101621_m3_markdown from './20261217_101621_m3_markdown';
import * as migration_20261217_120000_product_download from './20261217_120000_product_download';
import * as migration_20261217_132620_site_settings_social from './20261217_132620_site_settings_social';
import * as migration_20261218_025305_media_library from './20261218_025305_media_library';
import * as migration_20261218_091116_ai_providers from './20261218_091116_ai_providers';
import * as migration_20261220_120000_stock_pixabay from './20261220_120000_stock_pixabay';
import * as migration_20261221_120000_stock_ai_image from './20261221_120000_stock_ai_image';
import * as migration_20261231_030421_feat005_query_presets from './20261231_030421_feat005_query_presets';
import * as migration_20261231_120000_feat006_works from './20261231_120000_feat006_works';

export const migrations = [
  {
    up: migration_20261217_060819_initial.up,
    down: migration_20261217_060819_initial.down,
    name: '20261217_060819_initial',
  },
  {
    up: migration_20261217_083711_m2_content.up,
    down: migration_20261217_083711_m2_content.down,
    name: '20261217_083711_m2_content',
  },
  {
    up: migration_20261217_101621_m3_markdown.up,
    down: migration_20261217_101621_m3_markdown.down,
    name: '20261217_101621_m3_markdown',
  },
  {
    up: migration_20261217_120000_product_download.up,
    down: migration_20261217_120000_product_download.down,
    name: '20261217_120000_product_download',
  },
  {
    up: migration_20261217_132620_site_settings_social.up,
    down: migration_20261217_132620_site_settings_social.down,
    name: '20261217_132620_site_settings_social',
  },
  {
    up: migration_20261218_025305_media_library.up,
    down: migration_20261218_025305_media_library.down,
    name: '20261218_025305_media_library',
  },
  {
    up: migration_20261218_091116_ai_providers.up,
    down: migration_20261218_091116_ai_providers.down,
    name: '20261218_091116_ai_providers',
  },
  {
    up: migration_20261220_120000_stock_pixabay.up,
    down: migration_20261220_120000_stock_pixabay.down,
    name: '20261220_120000_stock_pixabay',
  },
  {
    up: migration_20261221_120000_stock_ai_image.up,
    down: migration_20261221_120000_stock_ai_image.down,
    name: '20261221_120000_stock_ai_image',
  },
  {
    up: migration_20261231_030421_feat005_query_presets.up,
    down: migration_20261231_030421_feat005_query_presets.down,
    name: '20261231_030421_feat005_query_presets'
  },
  {
    up: migration_20261231_120000_feat006_works.up,
    down: migration_20261231_120000_feat006_works.down,
    name: '20261231_120000_feat006_works',
  },
];
