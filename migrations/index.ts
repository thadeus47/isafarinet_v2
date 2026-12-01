import * as migration_20261201_093443_initial from './20261201_093443_initial';

export const migrations = [
  {
    up: migration_20261201_093443_initial.up,
    down: migration_20261201_093443_initial.down,
    name: '20261201_093443_initial'
  },
];
