"""Which game record is which site attachment: data-src/attachment-identities.json.

A weapon's records are named Attachment_<weapon>_<record name>, in the weapon's own folder. "names" says which site
choice a record name is; a name that is a different choice on different weapons lists the weapons of each. A magazine
is named after its card label, so "magazines" is per weapon. "notThisRecord" names records that share a site choice's
name but are not the one the game offers. The weapons' internal names come from the newest frosty-weapon-identities file.
"""
import json
from collections import defaultdict
from pathlib import Path

from identity_files import newest

ROOT = Path(__file__).resolve().parents[1]
FILE = ROOT / 'data-src/attachment-identities.json'
FOLDER = 'common/hardware/weapons/'


def load():
    return json.loads(FILE.read_text(encoding='utf-8'))


def weapon_identities():
    """[{siteId, internalId, ...}] of every site weapon."""
    return json.loads(newest('frosty-weapon-identities').read_text(encoding='utf-8'))['weapons']


def site_choices(catalog, ammo):
    """{(weapon, slot, id)} of every attachment, magazine and ammunition choice the site lists."""
    out = {(w, slot, i) for w, wa in catalog['WEAPON_ATTS'].items()
           for slot in ('muzzle', 'barrel', 'grip', 'laser', 'light', 'sight') for i in wa.get(slot) or []}
    out |= {(w, 'ergo', i) for w, we in catalog['WEAPON_ERGO'].items() for i in we.get('avail', [])}
    out |= {(w, 'mag', i) for w, wm in catalog['WEAPON_MAG'].items() for i in wm['mags']}
    out |= {(w, 'ammo', i) for w, wa in ammo['WEAPON_AMMO'].items() for i in wa['ammo']}
    return {key for key in out if key[2] != 'none'}


def capture_routes(source):
    """The asset routes of a frosty-raw-tree.py input or export."""
    export = getattr(source, 'export', None) or source
    if hasattr(export, 'files'):
        return [relative for relative, _ in export.files.values()]
    return [p.relative_to(source.root).as_posix() for p in (source.root / 'Common/Hardware/Weapons').rglob('Attachment_*.xml')]


def records_by_weapon(routes):
    """{internal name (lower): {record name (lower): route}}"""
    out = defaultdict(dict)
    for route in routes:
        route = route.replace('\\', '/').removesuffix('.xml')
        folder, _, name = route.lower().rpartition('/')
        weapon = folder.rpartition('/')[2]
        if folder.startswith(FOLDER) and name.startswith(f'attachment_{weapon}_'):
            other = out[weapon].setdefault(name[len(f'attachment_{weapon}_'):], route)
            if other.lower() != route.lower():
                raise ValueError(f'two weapon folders are named {weapon}: {other} and {route}')
    return out


def meaning(identities, weapon, name):
    """(slot, id) of a record name on a weapon, or None when the file does not say."""
    if name in identities['notThisRecord'].get(weapon, ()):
        return None
    if name in identities['magazines'].get(weapon, {}):
        return 'mag', identities['magazines'][weapon][name]
    for slot, names in identities['names'].items():
        found = names.get(name)
        if isinstance(found, dict):
            found = next((i for i, weapons in found.items() if weapon in weapons), None)
        if found:
            return slot, found
    return None


def identity_rows(routes):
    """[{weapon, slot, id, records}]: the record routes in the capture of every choice the site lists. A listed choice
    with no record has no row, and a record of an unlisted choice is in none: the checks report both."""
    identities, records = load(), records_by_weapon(routes)
    listed = site_choices(*(json.loads((ROOT / f'data/{n}.json').read_text(encoding='utf-8')) for n in ('attachments', 'ammo')))
    rows = defaultdict(list)
    for weapon in weapon_identities():
        for name, route in records.get(weapon['internalId'].lower(), {}).items():
            key = meaning(identities, weapon['siteId'], name)
            if key and (weapon['siteId'], *key) in listed:
                rows[(weapon['siteId'], *key)].append(route)
    return [{'weapon': w, 'slot': s, 'id': i, 'records': sorted(found)} for (w, s, i), found in sorted(rows.items())]


def add(identities, records, weapon, name, slot, site_id):
    """Say that a record name is this choice on this weapon. records: records_by_weapon() of the capture."""
    if meaning(identities, weapon, name) == (slot, site_id):
        return
    if slot == 'mag':
        identities['magazines'].setdefault(weapon, {})[name] = site_id
        return
    known = defaultdict(set)
    for other in weapon_identities():
        key = meaning(identities, other['siteId'], name)
        if key and other['siteId'] != weapon and name in records.get(other['internalId'].lower(), {}):
            known[key].add(other['siteId'])
    known[slot, site_id].add(weapon)
    for names in identities['names'].values():
        names.pop(name, None)
    for (s, i), weapons in known.items():
        names = identities['names'].setdefault(s, {})
        if len(known) == 1:
            names[name] = i
        else:
            names.setdefault(name, {})[i] = sorted(weapons)


def save(identities):
    """One line per record name and per weapon, so a change reads as a diff."""
    def block(rows, indent):
        return ',\n'.join(f'{indent}{json.dumps(k)}: {json.dumps(v, ensure_ascii=False, sort_keys=True)}' for k, v in sorted(rows.items()))
    parts = [f'  "_comment": {json.dumps(identities["_comment"], ensure_ascii=False)}',
             '  "names": {\n' + ',\n'.join(f'    {json.dumps(s)}: {{\n{block(names, "      ")}\n    }}'
                                          for s, names in identities['names'].items() if names) + '\n  }']
    parts += [f'  {json.dumps(k)}: {{\n{block(identities[k], "    ")}\n  }}' for k in ('magazines', 'notThisRecord')]
    parts += ['  "unboundSelectors": [\n' + ',\n'.join('    ' + json.dumps(r) for r in identities['unboundSelectors']) + '\n  ]']
    FILE.write_text('{\n' + ',\n'.join(parts) + '\n}\n', encoding='utf-8', newline='\n')
