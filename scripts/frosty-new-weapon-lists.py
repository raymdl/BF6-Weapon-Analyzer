"""Build a new weapon's attachment, magazine and ammunition lists from the raw capture.

  python scripts/frosty-new-weapon-lists.py <RAW> --strings <strings> --weapon <site id> [--answers <file>] [--write]
  python scripts/frosty-new-weapon-lists.py <RAW> --strings <strings> --self-test

The weapon needs its row in the newest frosty-weapon-identities file. Every Attachment_* record the files offer
(the conditions of frosty-availability.py: wired up, in the equipment list, no kill switch on) gets the site id it
belongs to; the records left out are printed with the reason:
  magazine    its card label: "20 FAST" is 20_fast. The label is what the site's magazine names copy.
  the rest    three readings of the same record, each compared with the reviewed records of the other weapons:
              its file name, the name the game shows (a barrel: its card label, as barrel names hold a length) and
              the shared effect files its ability branch selects. Weapons of the same class decide first.
A record is settled only when at least two readings exist and all of them leave the same single id, that id
usually has this in-game name, and, for a barrel, grip, laser or light, another weapon has it at the same cost (the
site holds one cost for those). Anything else is printed as a QUESTION with the candidates; nothing is guessed.

--answers: JSON {"<record name>": "<slot>:<id>"} for the questions; null leaves a record off the site. An id the
site does not have yet needs its catalogue entry (MUZZLES, GRIPS, ...) first.
--write puts the lists into data/attachments.json and data/ammo.json, and the identity rows into today's copy of
the point-cost and handling mappings. It is refused while a question is open or while the weapon is not released
(in no loadout menu list, see frosty-availability.py). Then run frosty-check-all.py --write: it fills costs, effects, handling, sights, slots, dependencies and texts, and checks the lists again.
--self-test takes each weapon on the site as if it were new and compares the result with its reviewed lists.
It exits 1 when a settled record is wrong; run it before trusting the lists of a new weapon.
"""
import argparse
import datetime
import importlib.util
import json
import re
import statistics
import sys
from collections import Counter, defaultdict
from pathlib import Path, PurePosixPath

from identity_files import newest, PROVENANCE

ROOT = Path(__file__).resolve().parents[1]
SHARED_COST = ('barrel', 'grip', 'laser', 'light')
CATALOGUES = {'muzzle': 'MUZZLES', 'barrel': 'BARRELS', 'grip': 'GRIPS', 'laser': 'LASERS', 'light': 'LIGHTS',
              'ergo': 'ERGOS', 'sight': 'SIGHTS'}


def load_availability():
    spec = importlib.util.spec_from_file_location('availability', ROOT / 'scripts/frosty-availability.py')
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


av = load_availability()


def text_of(objects, holder, field, strings):
    pointer = (holder or {}).get(field)
    if not (isinstance(pointer, dict) and '$ref' in pointer):
        return None
    return strings.get(av.u32(objects[pointer['$ref']].get('Field_3d34898a')))


def ui_entries(files, folder, weapon, strings):
    """[(record label, in-game name, card label)] from AAM_<W> and the AD_* descriptor each entry points at."""
    doc = files.get(f'{folder}/aam_{weapon}'.lower())
    out = []
    for entry in (doc or {'objects': []})['objects']:
        if entry.get('$class') not in ('Class_ccf7da47', 'Class_7f133c7b'):
            continue
        card, pointer = None, entry.get('Field_85b318a1')
        if isinstance(pointer, dict) and '$import' in pointer:
            route = files.path(pointer['$import']['fileGuid'])
            descriptor = files.get(route) if route else None
            if descriptor:
                main = next((o for o in descriptor['objects'] if o['$class'] == 'Class_535682be'), None)
                card = text_of(descriptor['objects'], main, 'Field_33a358a7', strings)
        out.append((entry.get('Field_55aded8d') or '', text_of(doc['objects'], entry, 'Field_fd698f51', strings), card))
    return out


def shown(code, rest, entries):
    """{(in-game name, card label)} of a record: the AAM entry whose label is the record's own name."""
    key, exact, partial = av.norm(rest), set(), set()
    for label, name, card in entries:
        body = [p.strip() for p in label.split(' - ')]
        body = body[1:] if len(body) > 1 else body
        slot = body[0].upper() if body and body[0].upper() in av.SLOT_CODES else None
        if slot and code and slot != code:
            continue
        tail = av.norm(''.join(body[1:] if slot else body))
        if tail == key:
            exact.add((name, card))
        elif len(key) > 3 and len(tail) > 3 and (tail.startswith(key) or key.startswith(tail)):
            partial.add((name, card))
    return exact or partial


def branch_effects(files, folder, weapon):
    """Unlock name (lower) -> the shared effect files its ability branch selects."""
    doc, out = files.get(f'{folder}/{weapon}_ability'.lower()), {}
    objects = doc['objects'] if doc else []
    root = next((o for o in objects if 'Field_d7605aab' in o), {})
    for ref in root.get('Field_d7605aab') or []:
        branch = objects[ref['$ref']] if isinstance(ref, dict) and '$ref' in ref else {}
        unlock = branch.get('Field_f86e0433')
        if isinstance(unlock, dict) and '$import' in unlock:
            routes = [files.path(g) or '' for g in av.imports_under(branch, objects)]
            name = PurePosixPath(files.path(unlock['$import']['fileGuid']) or '').name.lower()
            out[name] = {PurePosixPath(r).name for r in routes if '/_weaponmodifiers/' in r.lower()}
    return out


def read_weapon(files, folder, switches, strings):
    """{record route (lower): its readings} of one weapon folder."""
    weapon, records = av.analyse_weapon(files, folder, switches)
    entries, effects, out = ui_entries(files, folder, weapon, strings), branch_effects(files, folder, weapon), {}
    for route, info in records.items():
        name = PurePosixPath(route).name
        code, rest = av.split_record(name, weapon)
        rest = rest or name.lower()[len(f'attachment_{weapon}_'):]
        out[route.lower()] = {
            'route': route, 'code': code, 'file': rest, 'ui': shown(code, rest, entries), 'cost': info['cost'],
            'offered': info['offered'], 'left out': None if info['offered'] else av.failing(info),
            'effects': tuple(sorted({e for u in info['unlocks'] for e in effects.get(u.lower(), ())}))}
    return out


def names_of(record):
    return {card if record['code'] == 'BRL' else name for name, card in record['ui']} - {None}


class Index:
    """What the reviewed records of the site's weapons say about each reading."""

    def __init__(self, read, rows, classes):
        self.classes, self.weapons = classes, set(classes)
        self.file, self.name, self.effect, self.cost = (defaultdict(lambda: defaultdict(set)) for _ in range(4))
        self.usual = defaultdict(lambda: defaultdict(set))
        for row in rows:
            key = (row['slot'], row['id'])
            for route in row['records']:
                r = read[row['weapon']].get(route.lower())
                if r is None:
                    continue
                self.file[r['code'], r['file']][key].add(row['weapon'])
                self.cost[key][r['cost']].add(row['weapon'])
                if r['effects']:
                    self.effect[r['effects']][key].add(row['weapon'])
                for name in names_of(r):
                    self.name[r['code'], name][key].add(row['weapon'])
                    self.usual[key][name].add(row['weapon'])

    def own_id(self, site_id, weapon):
        """An id made for one other weapon (classic_vert_db12, grtbc_burst_mode)."""
        return any(w != weapon and (site_id.endswith('_' + w) or site_id.startswith(w + '_')) for w in self.weapons)

    def ids(self, found, weapon, cls):
        others = {k: ws - {weapon} for k, ws in found.items() if ws - {weapon} and not self.own_id(k[1], weapon)}
        return {k for k, ws in others.items() if any(self.classes[w] == cls for w in ws)} or set(others)

    def settle(self, record, weapon, cls):
        """((slot, id) or None, why, candidates)."""
        if record['code'] == 'MAG':
            cards = {card for _, card in record['ui'] if card}
            m = re.fullmatch(r'(\d+) (RND|FAST|AGIL)', next(iter(cards)).strip().upper()) if len(cards) == 1 else None
            if m:
                return ('mag', f'{m[1]}_{m[2].lower()}'), f'card label "{m[0]}"', set()
            return None, f'card label {sorted(cards) or "missing"} is not "<rounds> RND/FAST/AGIL"', set()
        names = names_of(record)
        readings = {'file name': self.ids(self.file.get((record['code'], record['file']), {}), weapon, cls),
                    'in-game name': set().union(*[self.ids(self.name.get((record['code'], n), {}), weapon, cls) for n in names]),
                    'effects': self.ids(self.effect.get(record['effects'], {}), weapon, cls)}
        known = {k: v for k, v in readings.items() if v}
        every = set().union(*known.values()) if known else set()
        both = set.intersection(*known.values()) if known else set()
        if names and 'in-game name' not in known:
            return None, 'no other weapon has this in-game name', every
        if len(known) < 2:
            return None, f'only one reading ({next(iter(known), "none")})', every
        if len(both) != 1:
            return None, 'the readings disagree' if not both else 'the readings leave several ids', every
        key = next(iter(both))
        usual = {n: len(ws - {weapon}) for n, ws in self.usual[key].items()}
        if names and not any(usual.get(n) == max(usual.values()) for n in names):
            return None, f'{key[1]} is usually named "{max(usual, key=usual.get)}"', every
        if key[0] in SHARED_COST and not self.cost[key].get(record['cost'], set()) - {weapon}:
            return None, f'costs {record["cost"]}, which no other weapon pays for {key[1]}', every
        return key, 'same id on other weapons by ' + ', '.join(known), set()


def self_test(read, rows, index):
    truth = defaultdict(set)
    for row in rows:
        for route in row['records']:
            truth[row['weapon'], route.lower()].add((row['slot'], row['id']))
    counts, questions, wrong = Counter(), Counter(), []
    for (weapon, route), keys in truth.items():
        record = read[weapon].get(route)
        if record is None or not record['offered']:
            continue
        key, why, _ = index.settle(record, weapon, index.classes[weapon])
        if key is None:
            questions[weapon] += 1
            counts['asked'] += 1
        elif key in keys or any(i.endswith('_' + weapon) and key[1].startswith(i[:-len(weapon) - 1]) for _, i in keys):
            # The second case is the site's own copy of a shared grip (classic_vert_db12 for classic_vert).
            counts['right'] += 1
        else:
            counts['wrong'] += 1
            wrong.append(f'{weapon} {PurePosixPath(route).name}: {key} instead of {sorted(keys)} ({why})')
    per = [questions[w] for w in index.weapons]
    print(f'{len(per)} weapons, each taken as new: {dict(counts)}; questions per weapon: median {statistics.median(per)}, '
          f'most {max(per)}')
    for line in wrong:
        print('WRONG', line)
    return 1 if wrong or not counts['right'] else 0


def accessories(records):
    found = {av.ACCESSORY_FAMILIES.get(r['file']) for r in records if r['code'] == 'SCA'} - {None}
    unknown = [r['route'] for r in records if r['code'] == 'SCA' and r['file'] not in av.ACCESSORY_FAMILIES]
    return [i for i in ('canted_irons', 'ag_coating', 'secondary_optic') if i in found], unknown


def save_json(path, value):
    old = path.read_bytes().decode('utf-8')
    text = json.dumps(value, ensure_ascii=False, indent=2) + '\n'
    path.write_text(text, encoding='utf-8', newline='\r\n' if '\r\n' in old else '\n')


def add_rows(family, weapon, new_rows, note, extra=None):
    """Today's copy of a mapping with the weapon's rows added, one row per line as the files are kept."""
    source = newest(family)
    text = source.read_bytes().decode('utf-8')
    doc = json.loads(text)
    head, tail = text.split('\n  "rows": [\n', 1)
    rows = [r for r in doc['rows'] if r['weapon'] != weapon] + new_rows
    rows.sort(key=lambda r: r['weapon'])
    head = re.sub(r'"date": "[^"]+"', f'"date": "{datetime.date.today().isoformat()}"', head, count=1)
    head += f'\n  "added_{weapon}": {json.dumps(note, ensure_ascii=False)},'
    if extra:
        head = extra(head, doc)
    out = head + '\n  "rows": [\n' + ',\n'.join('    ' + json.dumps(r, ensure_ascii=False) for r in rows) + '\n  ]\n}\n'
    json.loads(out)
    target = PROVENANCE / f'{family}-{datetime.date.today().isoformat()}.json'
    target.write_bytes(out.encode('utf-8'))
    return target


def write(weapon, internal, settled, records, catalog, ammo):
    ids = defaultdict(list)
    for route, (key, _) in settled.items():
        ids[key[0]].append((key[1], route))
    order = {slot: [x['id'] for x in catalog[name]] for slot, name in CATALOGUES.items()}
    offered = {slot: sorted({i for i, _ in ids[slot]}, key=order[slot].index) for slot in order}
    mags = sorted(ids['mag'], key=lambda m: (int(m[0].split('_')[0]), records[m[1]]['cost']))
    regular = [i for i, route in mags if records[route]['file'] == 'regular']
    catalog['WEAPON_ATTS'][weapon] = {
        **{s: offered[s] for s in ('muzzle', 'barrel')},
        # Site rule: Basic wherever it is offered, whatever the game equips.
        'barrelDef': 'basic' if 'basic' in offered['barrel'] else (offered['barrel'] or [None])[0],
        **{s: offered[s] for s in ('grip', 'laser', 'light')}, 'slots': {}, 'sight': offered['sight']}
    catalog['WEAPON_ERGO'][weapon] = {'avail': offered['ergo']}
    choices, _ = accessories([r for r in records.values() if r['offered']])
    if choices:
        catalog['WEAPON_ACCESSORY'][weapon] = {'avail': choices}
    catalog['WEAPON_MAG'][weapon] = {
        # Site rule: the regular magazine, whatever the game equips.
        'def': regular[0] if regular else mags[0][0],
        'mags': {i: {'name': i.replace('_', ' ').title(), 'pts': records[r]['cost'], 'mag': int(i.split('_')[0])} for i, r in mags}}
    rounds = {i: records[r]['cost'] for i, r in sorted(ids['ammo'], key=lambda x: (records[x[1]]['cost'], x[0] != 'standard', x[0]))}
    ammo['WEAPON_AMMO'][weapon] = {'def': 'standard' if 'standard' in rounds else next(iter(rounds)), 'ammo': rounds}

    note = f'frosty-new-weapon-lists.py: {weapon} = {internal}'
    ordered = sorted(settled.items(), key=lambda x: x[1][0])
    grouped = defaultdict(list)
    for route, (key, why) in ordered:
        grouped[key].append((records[route]['route'], why))
    cost_rows = [{'weapon': weapon, 'slot': s, 'id': i, 'records': [r for r, _ in found], 'basis': f'{note}: {found[0][1]}'}
                 for (s, i), found in grouped.items()]
    handling_rows = [{'weapon': weapon, 'slot': s, 'attachment': i, 'sources': [f'{r}.xml' for r, _ in found],
                      'basis': f'{note}: {found[0][1]}'}
                     for (s, i), found in grouped.items() if s in ('grip', 'laser', 'mag')]

    def identity(head, doc):
        if any(x['siteId'] == weapon for x in doc['identities']):
            return head
        row = {'siteId': weapon, 'internalId': internal, 'evidence': newest('frosty-weapon-identities').name}
        return re.sub(r'"identities": \[\n', lambda m: m[0] + '    ' + json.dumps(row) + ',\n', head, count=1)

    save_json(ROOT / 'data/attachments.json', catalog)
    save_json(ROOT / 'data/ammo.json', ammo)
    for target in (add_rows('frosty-point-cost-mapping', weapon, cost_rows, note),
                   add_rows('frosty-handling-mapping', weapon, handling_rows, note, identity)):
        print('WROTE', target.relative_to(ROOT).as_posix())
    print('WROTE data/attachments.json, data/ammo.json: run frosty-check-all.py --write next')


def main():
    raw_tree = av.load_raw_tree()
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    raw_tree.add_raw_arguments(parser)
    parser.add_argument('--strings', type=Path, required=True, help='fs_us_loc.strings.tsv of the build')
    parser.add_argument('--weapon', help='Site id of the new weapon')
    parser.add_argument('--answers', type=Path)
    parser.add_argument('--write', action='store_true')
    parser.add_argument('--self-test', action='store_true')
    args = parser.parse_args()
    if not args.raw or bool(args.weapon) == args.self_test:
        parser.error('give --raw, --descriptors, --catalog and either --weapon or --self-test')
    files = av.Files(raw_tree, raw_tree.open_input(parser, args, None).export)
    strings = av.Strings(args.strings)
    switches, registries = av.kill_switch_rows(files)
    if not registries:
        parser.error('no kill-switch registry in the capture')

    catalog = json.loads((ROOT / 'data/attachments.json').read_text(encoding='utf-8'))
    ammo = json.loads((ROOT / 'data/ammo.json').read_text(encoding='utf-8'))
    classes = {w['id']: w['cls'] for w in json.loads((ROOT / 'data/weapons.json').read_text(encoding='utf-8'))}
    rows = json.loads(newest('frosty-point-cost-mapping').read_text(encoding='utf-8'))['rows']
    folders = defaultdict(Counter)
    for row in rows:
        for route in row['records']:
            folders[row['weapon']][str(PurePosixPath(route.lower()).parent)] += 1
    read = {w: read_weapon(files, c.most_common(1)[0][0], switches, strings) for w, c in folders.items() if w != args.weapon}
    index = Index(read, [r for r in rows if r['weapon'] != args.weapon], {w: classes[w] for w in read})
    if args.self_test:
        sys.exit(self_test(read, rows, index))

    weapon = args.weapon
    if weapon not in classes:
        sys.exit(f'{weapon} is not in data/weapons.json: run frosty-weapons.py --write --add {weapon} first')
    identity = next((x for x in json.loads(newest('frosty-weapon-identities').read_text(encoding='utf-8'))['weapons']
                     if x['siteId'] == weapon), None)
    if identity is None:
        sys.exit(f'{weapon} has no row in {newest("frosty-weapon-identities").name}')
    internal = identity['internalId']
    found = [k for k in files.routes if k.endswith(f'/equipment_{internal.lower()}')]
    if len(found) != 1:
        sys.exit(f'{len(found)} Equipment_{internal} files in the capture')
    released = internal.lower() in av.released_weapons(files)[0]
    records = read_weapon(files, found[0].rsplit('/', 1)[0], switches, strings)
    answers = json.loads(args.answers.read_text(encoding='utf-8')) if args.answers else {}
    answers = {k.lower(): v for k, v in answers.items()}
    settled, questions = {}, []
    for route, r in sorted(records.items()):
        name = PurePosixPath(r['route']).name
        if not r['offered'] or r['code'] == 'SCA':
            continue
        if name.lower() in answers:
            answer = answers.pop(name.lower())
            if answer is None:
                continue
            slot, _, site_id = answer.partition(':')
            if slot not in ('mag', 'ammo') and site_id not in {x['id'] for x in catalog.get(CATALOGUES.get(slot), [])}:
                sys.exit(f'{name}: {answer} is not in the site catalogue; add its entry first')
            settled[route] = ((slot, site_id), 'answered')
            continue
        key, why, candidates = index.settle(r, weapon, classes[weapon])
        if key:
            settled[route] = (key, why)
        else:
            questions.append((name, why, candidates, r))
    if answers:
        sys.exit(f'answers for records {weapon} does not offer: {sorted(answers)}')
    choices, unknown = accessories([r for r in records.values() if r['offered']])
    for slot in av.SITE_SLOTS:
        listed = choices if slot == 'accessory' else sorted({k[1] for k, _ in settled.values() if k[0] == slot})
        print(f'  {slot:9} {len(listed):3}  {", ".join(listed)}')
    for route, r in sorted(records.items()):
        if not r['offered']:
            print(f'  left out {PurePosixPath(r["route"]).name}: {r["left out"]}')
    for name, why, candidates, r in questions:
        ui = '; '.join(f'"{n}" (card "{c}")' for n, c in sorted(r['ui'], key=str)) or 'no name found'
        print(f'QUESTION {name}: {ui}, {r["cost"]} points: {why}. '
              f'Candidates: {", ".join(sorted(":".join(k) for k in candidates)) or "none"}')
    for route in unknown:
        print(f'QUESTION {route}: an Optic Accessory of a family this script does not know (ACCESSORY_FAMILIES)')
    print(f'{weapon} = {internal}: {len(settled)} records settled, {len(questions) + len(unknown)} open; '
          + ('released' if released else 'NOT RELEASED: in no loadout menu list of this build'))
    if questions or unknown:
        sys.exit(1)
    if args.write and not released:
        sys.exit('nothing written: the weapon is not released')
    if args.write:
        write(weapon, internal, settled, records, catalog, ammo)


if __name__ == '__main__':
    main()
