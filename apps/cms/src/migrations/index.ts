import * as migration_20261217_060819_initial from './20261217_060819_initial';
import * as migration_20261217_083711_m2_content from './20261217_083711_m2_content';

export const migrations = [
  {
    up: migration_20261217_060819_initial.up,
    down: migration_20261217_060819_initial.down,
    name: '20261217_060819_initial',
  },
  {
    up: migration_20261217_083711_m2_content.up,
    down: migration_20261217_083711_m2_content.down,
    name: '20261217_083711_m2_content'
  },
];
