import * as migration_20261217_060819_initial from './20261217_060819_initial';

export const migrations = [
  {
    up: migration_20261217_060819_initial.up,
    down: migration_20261217_060819_initial.down,
    name: '20261217_060819_initial'
  },
];
