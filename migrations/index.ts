import * as migration_20261126_214945_initial_cms_content_types from './20261126_214945_initial_cms_content_types';
import * as migration_20261129_170238_client_logos from './20261129_170238_client_logos';
import * as migration_20261217_191342_project_status from './20261217_191342_project_status';
import * as migration_20261220_105929_better_auth_staff_login from './20261220_105929_better_auth_staff_login';
import * as migration_20261220_160000_espace_client_auth from './20261220_160000_espace_client_auth';
import * as migration_20261227_111113_presence_map_locations from './20261227_111113_presence_map_locations';
import * as migration_20261227_135331_six_domaines from './20261227_135331_six_domaines';

export const migrations = [
  {
    up: migration_20261126_214945_initial_cms_content_types.up,
    down: migration_20261126_214945_initial_cms_content_types.down,
    name: '20261126_214945_initial_cms_content_types',
  },
  {
    up: migration_20261129_170238_client_logos.up,
    down: migration_20261129_170238_client_logos.down,
    name: '20261129_170238_client_logos',
  },
  {
    up: migration_20261217_191342_project_status.up,
    down: migration_20261217_191342_project_status.down,
    name: '20261217_191342_project_status',
  },
  {
    up: migration_20261220_105929_better_auth_staff_login.up,
    down: migration_20261220_105929_better_auth_staff_login.down,
    name: '20261220_105929_better_auth_staff_login',
  },
  {
    up: migration_20261220_160000_espace_client_auth.up,
    down: migration_20261220_160000_espace_client_auth.down,
    name: '20261220_160000_espace_client_auth',
  },
  {
    up: migration_20261227_111113_presence_map_locations.up,
    down: migration_20261227_111113_presence_map_locations.down,
    name: '20261227_111113_presence_map_locations',
  },
  {
    up: migration_20261227_135331_six_domaines.up,
    down: migration_20261227_135331_six_domaines.down,
    name: '20261227_135331_six_domaines',
  },
];
