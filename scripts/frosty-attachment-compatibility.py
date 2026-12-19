"""Generate physical mount slots and attachment dependencies from Frosty XML.

Reviewed identities map source assets to site choices; slot assignments and
dependency operands are read afresh. Unmapped choices are retained in evidence.
"""
import argparse
from collections import defaultdict
import hashlib
import importlib.util
import json
from pathlib import Path
import re

REPO = Path(__file__).resolve().parents[1]
MOUNTS = ('grip', 'laser', 'light')
# Data sections this check compares, read by frosty-check-all.py --stamp (data/provenance/data-status.json):
# (file, section, fields); fields None = the whole section.
COVERS = [
    ('data/attachments.json', 'WEAPON_ATTS[]', ['slots', 'dependencies']),
    ('data/attachments.json', 'WEAPON_ACCESSORY', None),
    ('data/attachments.json', 'ACCESSORIES[]', ['pts']),
]
# Source Optic Accessory families grouped into site choices. On the site the
# canted/offset reflexes and magnifiers differ only by name.
ACCESSORY_FAMILIES = {
    'CantedIronSights': 'canted_irons', 'AGCoating': 'ag_coating',
    **{f: 'secondary_optic' for f in ('CantedReflex', 'CantedReflexSlanted', 'OffsetRedDot',
                                      'G43Magnifier', 'Variable2x', 'Variable3x', 'Variable4x')},
}
# Optic Accessory families the game holds but does not offer (kill switch on), so they have no
# site choice. frosty-availability.py fails if a record of an unknown family is ever offered.
NOT_OFFERED_FAMILIES = {
    'CantedFML19': '"Canted Thermal", kill switch on since 2.1.3.0 (KST_CH2_S1_Weapons)',
}
# Physical rail slot categories and the site's name for each; the game labels an empty rail RIGHT ACCESSORY,
# UNDERBARREL and so on. An unknown category stops the generator rather than going unnamed.
RAILS = {'SC_BottomRail': 'bottom', 'SC_LeftRail': 'left', 'SC_RightRail': 'right', 'SC_TopRail': 'top'}


def rail_name(physical):
    stem = Path(physical).stem
    if stem not in RAILS:
        raise SystemExit(f'Unknown rail slot category: {physical}')
    return RAILS[stem]


EXTERNAL = re.compile(r'\[Ebx\] (.+) \[([0-9a-f-]{36})\]', re.I)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    spec = importlib.util.spec_from_file_location('raw_tree', REPO / 'scripts/frosty-raw-tree.py')
    raw_tree = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(raw_tree)
    parser.add_argument('--root', type=Path)
    raw_tree.add_raw_arguments(parser)
    provenance = REPO / 'reference-data/provenance'
    spec = importlib.util.spec_from_file_location('tooltips', REPO / 'scripts/frosty-attachment-tooltips.py')
    tooltips = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(tooltips)
    parser.add_argument('--identity-mapping', type=Path, default=tooltips.IDENTITY_MAPPING,
                        help='Dated identity mapping whose rows supply the attachment identities')
    parser.add_argument('--weapon-identities', type=Path, default=tooltips.WEAPON_MAPPING,
                        help='Dated file whose identities (or weapons) list maps site ids to internal ids')
    parser.add_argument('--identity-audit', type=Path,
                        help='Legacy: research full-pass audit (with --barrel-mapping) in place of --identity-mapping')
    parser.add_argument('--barrel-mapping', type=Path, help='Legacy: reviewed barrel identity rows')
    parser.add_argument('--individual-optics', type=Path,
                        default=sorted(provenance.glob('frosty-individual-optics-*.json'))[-1],
                        help='Individual-optics report whose optic sources name the sight choices')
    parser.add_argument('--out', type=Path, default=REPO / 'data/attachments.json',
                        help='Where to write the regenerated attachment catalog')
    parser.add_argument('--report-out', type=Path,
                        help='Where to write the slot and dependency evidence (the input of '
                             'frosty-individual-optics.py --compatibility); written with --check too when given. '
                             'Default without --check: reference-data/provenance/frosty-attachment-compatibility.json')
    parser.add_argument('--check', action='store_true',
                        help='Write nothing; exit 1 on any difference from the committed catalog')
    args = parser.parse_args()
    export = raw_tree.open_input(parser, args, args.root)
    args.root = export.root
    if args.identity_audit:
        sources, reviews = tooltips.reviewed_identities(args.identity_audit, args.barrel_mapping or 'frosty-barrel-ads-2026-09-13.json')
    else:
        # Individual optics are not slot or dependency choices here (the Optic Accessory step
        # below names them); the iron sight is, as in the earlier audit.
        sources, reviews = tooltips.mapped_identities(args.identity_mapping, export)
        for key in [k for k in sources if k[1] == 'sight' and k[2] != 'iron']:
            del sources[key]
    offered = {(c['weapon'], c['slot'], c['attachment']) for c in tooltips.current_choices()}
    identity_path = args.weapon_identities
    identities = {w['siteId']: w['internalId'] for w in tooltips.weapon_identities(identity_path)}
    reviews[identity_path.name] = hashlib.sha256(identity_path.read_bytes()).hexdigest()
    catalog_path = REPO / 'data/attachments.json'
    original_bytes = catalog_path.read_bytes().decode('utf-8')
    original = original_bytes.replace('\r\n', '\n')
    catalog = json.loads(original)
    ammo = json.loads((REPO / 'data/ammo.json').read_text(encoding='utf-8'))
    cache, hashes = {}, {}

    def read(path):
        path = Path(path).as_posix()
        if path not in cache:
            cache[path], hashes[path] = export.load(path)
        return cache[path]

    def reference(raw):
        match = EXTERNAL.fullmatch(raw or '')
        if not match:
            raise ValueError(f'Expected external reference: {raw}')
        return match[1] + '.xml', match[2].lower()

    def selected(key):
        weapon, slot, item = key
        wa = catalog['WEAPON_ATTS'].get(weapon)
        if wa is None:
            return False
        if slot == 'mag':
            return item in catalog['WEAPON_MAG'].get(weapon, {}).get('mags', {})
        if slot == 'ergo':
            return item in catalog['WEAPON_ERGO'].get(weapon, {}).get('avail', [])
        if slot == 'ammo':
            return item in ammo['WEAPON_AMMO'].get(weapon, {}).get('ammo', {})
        if slot == 'sight' and slot not in wa:
            return any(a['id'] == item for a in catalog['SIGHTS'])
        return item in wa.get(slot, [])

    by_path = defaultdict(set)
    for key, paths in sources.items():
        if selected(key):
            for path in paths:
                by_path[path.lower()].add(key)

    slot_rows, dependency_rows, unresolved = [], [], []
    accessories = {}
    # Slot definitions are generated only with complete, unambiguous coverage.
    for weapon, wa in catalog['WEAPON_ATTS'].items():
        categories = defaultdict(set)
        complete = True
        for slot in MOUNTS:
            for item in wa.get(slot, []):
                if item == 'none':
                    continue
                key = (weapon, slot, item)
                item_slots = set()
                for path in sources.get(key, {}):
                    if '#' in path:
                        ability_path, branch_guid = path.split('#')
                        branch = next(n for n in read(ability_path) if n.get('Guid') == branch_guid)
                        progression = branch.findtext('Field_f86e0433')
                    else:
                        attachment = read(path)[0]
                        progression = attachment.findtext('Field_157a7d74')
                        ability_path = (Path(path).parent / f'{identities[weapon]}_Ability.xml').as_posix()
                    ability = read(ability_path)
                    active = {n.text.split()[-1] for n in ability[0].findall('Field_d7605aab/member')}
                    for branch in ability:
                        if branch.get('Guid') not in active or branch.findtext('Field_f86e0433') != progression:
                            continue
                        physical, _ = reference(branch.findtext('Field_64ef48eb'))
                        item_slots.add(physical)
                        slot_rows.append(dict(weapon=weapon, slot=slot, attachment=item,
                            sourceAttachment=path, abilityXml=ability_path,
                            branchGuid=branch.get('Guid'), physicalSlot=physical))
                if len(item_slots) != 1:
                    complete = False
                    unresolved.append(dict(weapon=weapon, slot=slot, attachment=item,
                        reason='missing or ambiguous physical slot', physicalSlots=sorted(item_slots)))
                categories[slot].update(item_slots)
        if any(len(v) > 1 for v in categories.values()):
            complete = False
            unresolved.append(dict(weapon=weapon, reason='one attachment type spans multiple physical slots'))
        if not complete:
            continue
        groups = defaultdict(list)
        for slot in MOUNTS:
            if categories[slot]:
                groups[next(iter(categories[slot]))].append(slot)
        if sum(len(types) > 1 for types in groups.values()) > 1:
            raise ValueError(f'Multiple shared rails are not supported: {weapon}')
        # Keep empty category rows as before; they do not offer attachments. Each row that offers attachments
        # names its physical rail ("mount"): the game labels an empty rail by it (screenshot import reads that).
        slots = {slot: {'accepts': [slot]} for slot in MOUNTS}
        for physical, types in groups.items():
            mount = rail_name(physical)
            if len(types) > 1:
                for slot in types:
                    del slots[slot]
                slots['rail'] = {'accepts': types, 'mount': mount}
            else:
                slots[types[0]]['mount'] = mount
        wa['slots'] = slots

    if unresolved:
        raise SystemExit('Cannot generate complete slot data: ' + json.dumps(unresolved))

    generated = defaultdict(list)
    for equipment in sorted((args.root / 'Common/Hardware/Weapons').rglob('Equipment_*.xml')):
        path = equipment.relative_to(args.root).as_posix()
        entries = read(path)[0].findall('Field_e70ce6be/member/Struct_4f9523cc')
        if not entries:
            continue
        ids = defaultdict(list)
        for asset in sorted(equipment.parent.glob('Attachment_*.xml')):
            relative = asset.relative_to(args.root).as_posix()
            ids[read(relative)[0].findtext('Field_de6f63b3')].append(relative)
        for index, entry in enumerate(entries):
            source, _ = reference(entry.findtext('Field_399fae20/Struct_490b9894/Field_d28dfb00'))
            raw_ids = [e.text for e in entry.findall('Field_f4142987/member')]
            row = dict(equipmentXml=path, entryIndex=index, sourceAttachment=source,
                requiredSourceIds=raw_ids, requiredSourceAttachments=[ids.get(h, []) for h in raw_ids])
            keys = sorted(by_path.get(source.lower(), set()))
            row['siteChoices'] = [dict(weapon=w, slot=s, attachment=a) for w, s, a in keys]
            if not keys:
                row['status'] = 'not offered or no reviewed identity'
                dependency_rows.append(row)
                continue
            for weapon, slot, item in keys:
                alternatives = set()
                permitted_paths = set()
                for raw_id in raw_ids:
                    if len(ids[raw_id]) != 1:
                        raise ValueError(f'Unresolved dependency ID: {path}: {raw_id}')
                    permitted_paths.add(ids[raw_id][0].lower())
                    mapped = {k for k in by_path[ids[raw_id][0].lower()] if k[0] == weapon}
                    if not mapped:
                        row.setdefault('unofferedAlternatives', []).append(ids[raw_id][0])
                        continue
                    if len(mapped) != 1:
                        raise ValueError(f'Ambiguous dependency: {source}: {raw_id}')
                    _, required_slot, required_item = mapped.pop()
                    alternatives.add((required_slot, required_item))
                if not alternatives:
                    raise ValueError(f'Empty dependency: {source}')
                # An unoffered source option can be omitted only when every
                # offered choice in the prerequisite category has known identity.
                domains = {s for s, _ in alternatives}
                for key in offered:
                    if key[0] != weapon or key[1] not in domains:
                        continue
                    paths = {p.lower() for p in sources.get(key, {})}
                    if not paths or len({p in permitted_paths for p in paths}) != 1:
                        raise ValueError(f'Incomplete or conflicting dependency identity: {key}')
                rule = dict(slot=slot, attachment=item,
                    requiresAny=[dict(slot=s, attachment=a) for s, a in sorted(alternatives)])
                if rule not in generated[weapon]:
                    generated[weapon].append(rule)
            row['status'] = 'generated'
            dependency_rows.append(row)
    # Optic Accessory (SCA) choices. Their prerequisites name individual optics,
    # which are site sight choices (scripts/frosty-individual-optics.py).
    optic_path = args.individual_optics
    reviews[optic_path.name] = hashlib.sha256(optic_path.read_bytes()).hexdigest()
    optic_by_path = {re.sub(r'\.xml$', '', o['source'].lower()): (weapon, o['id'])
                     for weapon, rows in json.loads(optic_path.read_text(encoding='utf-8'))['weapons'].items()
                     for o in rows}
    # Display order, as frosty-individual-optics.py writes it: low-end magnification, then name.
    sight_order = {s['id']: ((s.get('magnificationRange') or [s.get('magnification')])[0], s['name'].lower())
                   for s in catalog['SIGHTS']}
    permitted_optics = defaultdict(set)
    for row in dependency_rows:
        family = re.search(r'_SCA_(\w+)\.xml$', row['sourceAttachment'])
        if not family:
            continue
        if family[1] not in ACCESSORY_FAMILIES:
            if family[1] in NOT_OFFERED_FAMILIES:
                row['status'] = f'not offered: {NOT_OFFERED_FAMILIES[family[1]]}'
                continue
            raise ValueError(f'Unknown Optic Accessory family: {row["sourceAttachment"]}')
        accessory = ACCESSORY_FAMILIES[family[1]]
        pts = int(read(row['sourceAttachment'])[0].findtext('Field_6ee865a5'), 16)
        expected = next(a['pts'] for a in catalog['ACCESSORIES'] if a['id'] == accessory)
        if pts != expected:
            raise ValueError(f'{row["sourceAttachment"]}: cost {pts}, site {expected}')
        weapons = set()
        for paths in row['requiredSourceAttachments']:
            for path in paths:
                owner = optic_by_path.get(re.sub(r'\.xml$', '', path.lower()))
                if owner:
                    permitted_optics[owner[0], accessory].add(owner[1])
                    weapons.add(owner[0])
        row['siteChoices'] = [dict(weapon=w, slot='accessory', attachment=accessory) for w in sorted(weapons)]
        row['status'] = 'generated' if weapons else 'not offered or no reviewed identity'
    for (weapon, accessory), permitted in sorted(permitted_optics.items()):
        wa = catalog['WEAPON_ATTS'].get(weapon)
        if wa is None:
            continue
        generated[weapon].append(dict(slot='accessory', attachment=accessory,
            requiresAny=[dict(slot='sight', attachment=i) for i in sorted(permitted, key=sight_order.get)]))
        accessories.setdefault(weapon, {}).setdefault('avail', []).append(accessory)
    for weapon, wa in catalog['WEAPON_ATTS'].items():
        # Replace in place so the key keeps its committed position; a new list goes last.
        if generated[weapon]:
            wa['dependencies'] = sorted(generated[weapon], key=lambda r: (r['slot'], r['attachment']))
        else:
            wa.pop('dependencies', None)

    order = [a['id'] for a in catalog['ACCESSORIES']]
    for entry in accessories.values():
        entry['avail'].sort(key=order.index)
    # Committed weapon order; weapons new to the list follow, sorted.
    stored = list(catalog.get('WEAPON_ACCESSORY') or {})
    catalog['WEAPON_ACCESSORY'] = {w: accessories[w] for w in
        [w for w in stored if w in accessories] + sorted(set(accessories) - set(stored))}

    output = json.dumps(catalog, indent=2, ensure_ascii=False) + '\n'
    report = dict(schemaVersion=1, source='Frosty ability slot categories and equipment dependency IDs',
        semantics='requiresAny lists permitted selected attachments; validated against PP-19 30/53-round UI evidence',
        scope='Only reviewed site identities; unavailable secondary sights remain in evidence. No native enum semantics inferred.',
        identitySources=reviews, sourceFiles=hashes, physicalSlots=slot_rows,
        dependencies=dependency_rows, unresolvedSlots=unresolved,
        counts=dict(slotChoices=len({(r['weapon'], r['slot'], r['attachment']) for r in slot_rows}),
            dependencyEntries=len(dependency_rows), generatedRules=sum(map(len, generated.values())),
            weaponsWithDependencies=sum(bool(v) for v in generated.values())))
    report_text = json.dumps(export.mark(report), indent=2, ensure_ascii=False) + '\n'
    print(json.dumps(report['counts']))
    committed = json.loads(original)
    differences = []
    for weapon in sorted(set(committed['WEAPON_ATTS']) | set(catalog['WEAPON_ATTS'])):
        old, new = committed['WEAPON_ATTS'].get(weapon, {}), catalog['WEAPON_ATTS'].get(weapon, {})
        for field in ('slots', 'dependencies'):
            if old.get(field) != new.get(field):
                differences.append((f'WEAPON_ATTS.{weapon}.{field}', old.get(field), new.get(field)))
    if committed.get('WEAPON_ACCESSORY') != catalog.get('WEAPON_ACCESSORY'):
        for weapon in sorted(set(committed.get('WEAPON_ACCESSORY', {})) | set(catalog['WEAPON_ACCESSORY'])):
            old, new = committed.get('WEAPON_ACCESSORY', {}).get(weapon), catalog['WEAPON_ACCESSORY'].get(weapon)
            if old != new:
                differences.append((f'WEAPON_ACCESSORY.{weapon}', old, new))
    for path, old, new in differences:
        if isinstance(old, list) and isinstance(new, list):
            old_rules = [json.dumps(r, sort_keys=True) for r in old]
            new_rules = [json.dumps(r, sort_keys=True) for r in new]
            print(f'DIFF {path}: removed {[r for r in old_rules if r not in new_rules]} '
                  f'added {[r for r in new_rules if r not in old_rules]}')
        else:
            print(f'DIFF {path}: site {json.dumps(old)} -> generated {json.dumps(new)}')
    if output != original and not differences:
        print('Storage differs (order or fields outside slots, dependencies and WEAPON_ACCESSORY)')
    if args.report_out or not args.check:
        args.report_out = args.report_out or provenance / 'frosty-attachment-compatibility.json'
        args.report_out.parent.mkdir(parents=True, exist_ok=True)
        args.report_out.write_text(report_text, encoding='utf-8', newline='\n')
    if args.check:
        if output != original:
            raise SystemExit(1)
        return
    newline = '\r\n' if '\r\n' in original_bytes else '\n'
    args.out.write_text(output, encoding='utf-8', newline=newline)


if __name__ == '__main__':
    main()
