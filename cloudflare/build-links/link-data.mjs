/**
 * Writes data/build-links.json, the part of the site's data that build links need:
 * names and what fits which weapon. The full files take the Worker longer to read
 * than the free plan allows for one request. The publish job runs this, so the file
 * always matches the site and is never committed.
 *
 * Code the Worker imports from sim/ sees only the fields kept here.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const CATALOGS = ['SIGHTS', 'MUZZLES', 'BARRELS', 'GRIPS', 'LASERS', 'LIGHTS', 'AMMO', 'ERGOS', 'ACCESSORIES'];

const pick = (object, keys) => Object.fromEntries(keys.filter(key => object[key] !== undefined).map(key => [key, object[key]]));

function catalogEntry(item) {
  const entry = pick(item, ['id', 'name', 'legacy', 'category', 'magnification', 'magnificationRange', 'assumed', 'assumedFields']);
  // An assumed value marks the name with *, on the weapons its map covers.
  for (const field of Object.keys(item.assumedFields ?? {})) Object.assign(entry, pick(item, [`${field}ByWeapon`]));
  const renamed = Object.entries(item.weaponOverrides ?? {}).filter(([, override]) => override.name);
  if (renamed.length) entry.weaponOverrides = Object.fromEntries(renamed.map(([id, { name }]) => [id, { name }]));
  return entry;
}

function weaponData(id, all) {
  const [atts, mag, ergo, accessory] = ['WEAPON_ATTS', 'WEAPON_MAG', 'WEAPON_ERGO', 'WEAPON_ACCESSORY'].map(name => all[name][id]);
  return {
    WEAPON_ATTS: atts && {
      ...pick(atts, ['muzzle', 'barrel', 'barrelDef', 'grip', 'laser', 'light', 'slots', 'sight']),
      dependencies: atts.dependencies?.map(({ slot, attachment, requiresAny }) => ({
        slot, attachment, requiresAny: requiresAny.map(required => pick(required, ['slot', 'attachment'])),
      })),
    },
    WEAPON_MAG: mag && {
      def: mag.def,
      mags: Object.fromEntries(Object.entries(mag.mags).map(([key, { name }]) => [key, { name }])),
    },
    WEAPON_ERGO: ergo && pick(ergo, ['avail']),
    WEAPON_ACCESSORY: accessory && pick(accessory, ['avail']),
    WEAPON_AMMO: all.WEAPON_AMMO[id],
  };
}

export function linkData({ attachments, ammo, weapons, home }) {
  const all = { ...attachments, ...ammo };
  return {
    // The header's version and date change with every site update, and pictures with them.
    version: home.match(/class="hdr-tag">(.*?)<\/div>/s)?.[1] ?? '',
    weapons: weapons.map(weapon => pick(weapon, ['id', 'name', 'cls', 'fireMode', 'availableFireModes', 'fireModeAttachments'])),
    catalogs: Object.fromEntries(CATALOGS.map(name => [name, all[name].map(catalogEntry)])),
    // Text, so that a link's request parses only its own weapons.
    perWeapon: Object.fromEntries(weapons.map(({ id }) => [id, JSON.stringify(weaponData(id, all))])),
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const read = path => readFileSync(resolve(root, path), 'utf8');
  const [attachments, ammo, weapons] = ['attachments', 'ammo', 'weapons'].map(name => JSON.parse(read(`data/${name}.json`)));
  writeFileSync(resolve(root, 'data/build-links.json'), JSON.stringify(linkData({ attachments, ammo, weapons, home: read('index.html') })));
}
