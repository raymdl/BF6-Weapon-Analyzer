#!/usr/bin/env python3
"""Check (or write) the values no other generator reads: magazines, mounted and fire-mode effects, shared tables, Precision tables.

Usage (from the repo root; frosty-check-all.py runs it):
  python scripts/frosty-catalog-values.py --raw <capture>/raw ... --descriptors <SharedTypeDescriptors.ebx>
      --catalog <asset-catalog.json> ... [--check | --write]

Each site choice joins to its Attachment_* record through the point-cost mapping, and the record to its effect
objects as in frosty-attachment-effects.py (record_effects). Where each value comes from:

  WEAPON_MAG mags[].mag          the number in the magazine's in-game name (data/attachment-names.json, two tubes on
                                 the DB-12), which must be the stored MagazineCapacity less the chambered round
  WEAPON_MAG mags[].projectileOverride  the bullet the magazine package swaps in, and that bullet's damage curve
  WEAPON_MAG def                 the default preset of Equipment_<weapon>
  WEAPON_MAG deployTimeTable     the deploy array the _WB imports (DTA_Weapons, DTA_Sidearms)
  GRIPS deployed                 the effects that apply while deployed (Field_b574fa40)
  ERGOS                          the effects of the record, and those its fire-mode condition (Class_10713bed) selects
  MUZZLES adsSpreadDecayBoost    zoomed firing recovery offset factor - 1
  HIP_SPREAD_TABLE               HDA_Weapons, every column
  MOVING_ACC_TIERS               ZDA_Moving_Weapons
  HEALTH_REGEN_DELAY_S           GRX_Glacier_Soldier RegenerationDelay
  weapon_attributes.json tables  Precision tables in GlacierGameConfiguration/settings (Class_fe5894b1), matched to a
                                 weapon by value: a match needs two agreeing fields more than any other weapon has
  weapon_attributes.json shotgunDispersion  the _WB firing dispersion angle of the weapons that fire pellets

--write puts the game's value over every difference. A difference it cannot write is printed as LEFT and needs a
decision. A value the site keeps different is a row in data-src/overrides-catalog.json (family and where as this
script prints them, sourceValue, siteValue, kind, reason; kinds as in overrides-weapons.json): --write leaves it
alone, and a row whose values moved (STALE), now agree (REDUNDANT) or name nothing compared (UNUSED) fails --check.
"""
import argparse
import collections
import importlib.util
import json
from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parents[1]
F = lambda h: "Field_" + h
AIM = (("ads", F("6b84de87")), ("hip", F("7b609515")))
STATIONARY = F("0a160c57")
FIRE = "Class_35259f6b"
OVERRIDES = ROOT / "data-src/overrides-catalog.json"
SETTINGS = "common/gamesetup/gameconfigurations/glaciergameconfiguration/settings"
# Precision table objects (Class_0fd27406): the fields that identify a weapon, and the row fields.
OBJECT = {"rpm": "5bd8006c", "adsRecoilAmount": "22810b21", "adsRecoilAmountMult": "50b8fd5b", "adsRecoilDecrease": "28df1cde",
          "adsMinAngle": "ac3cfd53", "recoilDuration": "5a02dd65", "bulletVelocity": "e5bb1946", "tacticalReload": "85ff24a0",
          "damage": "91bb7b5f", "magazine": "7f22bfb4"}
ROW = {"amountSum": "b521b248", "variationSum": "303e9335", "rpm": "14c4a054", "minAngle": "ac3cfd53",
       "duration": "5a02dd65", "decrease": "28df1cde", "panel": "aee62a28"}
ROW_FLAGS = ("5d2f3411", "b2922d79", "dfde0349", "1c1c4149", "d55c6d70", "9aefcaf4")
SPREAD = {"inc": "0084b1d1", "idleTime": "af333987", "idleCoef": "66d08b86", "idleExp": "0b26c028", "idleOffset": "aa558d2b",
          "firingCoef": "2ca8533e", "firingExp": "f37351e6", "firingOffset": "1b9eef5d", "notFiringCoef": "b5ee0f41",
          "notFiringExp": "0f79aaed", "notFiringOffset": "4d3f0635", "firstShotMul": "bf650805", "distExp": "94efea57"}
ERGO = {"adsRecoilTierMod": 0, "hipRecoilTierMod": 0, "adsRecoilVariationTierMod": 0, "hipRecoilVariationTierMod": 0,
        "adsRecoilDecayMult": 1, "hipRecoilDecayMult": 1, "recoilDurationOverride": None, "recoilDurationAdd": 0,
        "recoilDecreaseFactorOverride": None, "recoilDecreaseTimeExponentOverride": None, "adsSpreadDynOverride": None,
        "hipSpreadDynOverride": None}
SEMI = {"adsRecoilTierMod": 0, "hipRecoilTierMod": 0, "recoilDecreaseFactorMult": 1, "spreadIncMult": 1}
DEPLOYED = {"recoilTierMod": 0, "adsSpreadK": 1, "hipSpreadTierMod": 0}
LABEL = "label shown on the site; frosty-attachment-tooltips.py checks the in-game name in attachment-names.json"
COVERS = [
    ("data/attachments.json", "WEAPON_MAG[]", ["mags[].mag", "mags[].projectileOverride", "def", "deployTimeTable"]),
    ("data/attachments.json", "GRIPS[]", ["deployed", "frostyModifiers[].deployed"]),
    ("data/attachments.json", "MUZZLES[]", ["adsSpreadDecayBoost"]),
    ("data/attachments.json", "ERGOS[]", [*ERGO, "semiAuto", "setsFireModeAuto", "setsFireModeBurst", "autoRpm", "weaponOverrides"]),
    ("data/balance_tables.json", "HIP_SPREAD_TABLE", None),
    ("data/balance_tables.json", "HEALTH_REGEN_DELAY_S", None),
    ("data/balance_tables.json", "MOVING_ACC_TIERS", None),
    ("data/weapon_attributes.json", "tables", None),
    ("data/weapon_attributes.json", "shotgunDispersion", None),
]
NOT_COVERED = [
    *(("data/attachments.json", f"{catalog}[]", ["name"], LABEL)
      for catalog in ("MUZZLES", "BARRELS", "GRIPS", "LASERS", "LIGHTS", "ERGOS", "ACCESSORIES")),
    ("data/attachments.json", "WEAPON_MAG[]", ["mags[].name"], LABEL),
    *(("data/attachments.json", f"{catalog}[]", ["suppressor"], "marks the suppressors for the menus; their effects are checked")
      for catalog in ("MUZZLES", "BARRELS")),
    *(("data/attachments.json", f"{catalog}[]", ["utilities"], "text for effects that change no number (docs/ATTACHMENT_MODEL.md)")
      for catalog in ("GRIPS", "LASERS", "LIGHTS", "ERGOS")),
    ("data/attachments.json", "LASERS[]", ["laserVisible"], "seen in game: whether others see the beam"),
    ("data/attachments.json", "WEAPON_ATTS[]", ["barrelDef"], "site rule, not the game's default: Basic when offered, so weapons compare on the same "
     "barrel, else Heavy; scripts/validate-data.mjs checks it"),
    ("data/attachments.json", "GRIPS[]", ["stanceSway"], "seen in game recordings: text, no value"),
    ("data/attachments.json", "ERGOS[]", ["visualRecoil"], "display step for the camera and model recoil curves of WPM_ERG_Buffer, "
     "which hold no single number"),
    ("data/attachments.json", "ACCESSORIES[]", ["description", "scopeGlint"], "text and a menu mark, no value"),
    ("data/attachments.json", "GAME_BUGS", None, "reviewed bug notes the site shows (docs/ATTACHMENT_BUGS.md)"),
    ("data/balance_tables.json", "HIP_SPREAD_BASE_INDEX_OVERRIDES", None, "empty; a reviewed exception to HIP_SPREAD_BASE_INDEX"),
    *(("data/sight-previews.json", key, None, "sight drawings: list and size, no game value") for key in ("width", "height", "optics", "irons")),
    ("data/attachments.json", "WEAPON_MAG[]", ["mags[].descriptionMismatch", "mags[].suspectedGameBug"], "reviewed observation (docs/ATTACHMENT_BUGS.md)"),
]


def load_module(name, file):
    spec = importlib.util.spec_from_file_location(name, ROOT / "scripts" / file)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def signed(v):
    v = int(v)
    return v - (1 << 32) if v >= 1 << 31 else v


def operand(part, name):
    """(set value or None, added, factor) of one modifier operand. The factor is held in either of two places."""
    x = part.get(F(name)) or {}
    return (x.get(F("bbbfe9cc")) if x.get(F("bbffe8bc")) else None, x.get(F("4692836a")) or 0,
            x.get(F("5695ee1c"), 1) * x.get(F("98a799ba"), 1))


def effects_of(objects):
    """Recoil and spread values of a set of effect objects, by the site's ergonomics field names."""
    v = {**ERGO, "recoilDecreaseFactorMult": 1, "spreadIncMult": 1, "adsSpreadDecayBoost": 0, "hipSpreadStep": 0}
    for (route, _), o in objects.items():
        if o["$class"] == "Class_bb838ff6":
            for aim, key in AIM:
                part = o.get(key) or {}
                v[f"{aim}RecoilTierMod"] += operand(part, "22ce7cf3")[1]
                v[f"{aim}RecoilVariationTierMod"] += operand(part, "02433593")[1]
                fixed, _, factor = operand(part, "28df1cde")
                v[f"{aim}RecoilDecayMult"] *= factor
                if aim == "ads":
                    v["recoilDecreaseFactorMult"] *= factor
                    v["recoilDecreaseFactorOverride"] = fixed if fixed is not None else v["recoilDecreaseFactorOverride"]
                    fixed, added, _ = operand(part, "5a02dd65")
                    v["recoilDurationOverride"] = fixed if fixed is not None else v["recoilDurationOverride"]
                    v["recoilDurationAdd"] += added
                    fixed = operand(part, "1d04f0f6")[0]
                    v["recoilDecreaseTimeExponentOverride"] = fixed if fixed is not None else v["recoilDecreaseTimeExponentOverride"]
        elif o["$class"] == "Class_5e5631ff":
            for aim, key in AIM:
                part = (o.get(key) or {}).get(STATIONARY) or {}
                sets = {name: operand(part, h)[0] for name, h in SPREAD.items() if operand(part, h)[0] is not None}
                if sets:
                    v[f"{aim}SpreadDynOverride"] = {**(v[f"{aim}SpreadDynOverride"] or {}), **sets}
                if aim == "ads":
                    v["spreadIncMult"] *= operand(part, "0084b1d1")[2]
                    v["adsSpreadDecayBoost"] += operand(part, "1b9eef5d")[2] - 1
        elif o["$class"] == "Class_743a3ce0" and "hipdispersion" in route.lower():
            v["hipSpreadStep"] += operand(o, "9540bd8e")[1]
    return v


class Check:
    """Compares site values with the game's; keeps how to write each difference."""
    def __init__(self, f32):
        self.f32, self.count, self.diffs, self.compared, self.problems = f32, collections.Counter(), [], set(), []

    def short(self, v):
        if isinstance(v, dict):
            return {k: self.short(x) for k, x in v.items()}
        return [self.short(x) for x in v] if isinstance(v, (list, tuple)) else self.f32(v)

    def same(self, a, b):
        if isinstance(a, dict) and isinstance(b, dict):
            return set(a) == set(b) and all(self.same(a[k], b[k]) for k in a)
        if isinstance(a, list) and isinstance(b, list):
            return len(a) == len(b) and all(self.same(x, y) for x, y in zip(a, b))
        numbers = all(isinstance(x, (int, float)) and not isinstance(x, bool) for x in (a, b))
        return self.f32(float(a)) == self.f32(float(b)) if numbers else a == b

    def value(self, family, where, site, source, put=None):
        """put(value) writes the source value; without it the difference is left for a decision."""
        source = self.short(source)
        self.count[family] += 1
        self.compared.add((family, where))
        if not self.same(site, source):
            self.diffs.append((family, where, site, source, put))


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--raw", type=Path, action="append", required=True)
    ap.add_argument("--descriptors", type=Path, required=True)
    ap.add_argument("--catalog", type=Path, action="append", required=True)
    ap.add_argument("--check", action="store_true", help="exit 1 on any difference")
    ap.add_argument("--write", action="store_true", help="write the game's value over every difference")
    a = ap.parse_args()
    fx, wc = load_module("effects", "frosty-attachment-effects.py"), load_module("wiring", "frosty-attachment-wiring-check.py")
    weapons_script = load_module("weapons_script", "frosty-weapons.py")
    R = wc.Raw(a.raw, a.descriptors, a.catalog[0])
    for catalog in a.catalog[1:]:                        # the first catalog that lists a GUID decides it
        for row in json.loads(catalog.read_text(encoding="utf-8"))["assets"]:
            R.byguid.setdefault(str(row["guid"]).lower(), row["path"])

    paths = {n: ROOT / "data" / f"{n}.json" for n in ("attachments", "balance_tables", "weapon_attributes")}
    texts = {n: p.read_bytes().decode("utf-8") for n, p in paths.items()}
    docs = {n: json.loads(t) for n, t in texts.items()}
    data, tables, attributes = docs["attachments"], docs["balance_tables"], docs["weapon_attributes"]
    weapons = {w["id"]: w for w in json.loads((ROOT / "data/weapons.json").read_text(encoding="utf-8"))}
    names = json.loads((ROOT / "data/attachment-names.json").read_text(encoding="utf-8"))["byWeapon"]
    mapping = json.loads(sorted((ROOT / "reference-data/provenance").glob(fx.MAPPING))[-1].read_text(encoding="utf-8-sig"))["rows"]
    entry = {slot: {e["id"]: e for e in data[catalog]} for slot, catalog in
             (("grip", "GRIPS"), ("ergo", "ERGOS"), ("muzzle", "MUZZLES"))}
    check, files = Check(weapons_script.f32), {}

    # --- values of one attachment choice
    folders, defaults, by_record = {}, {}, {}
    for row in mapping:
        folders.setdefault(row["weapon"], row["records"][0].rsplit("/", 1)[0].lower() + "/")
    for weapon, folder in folders.items():
        ids = []
        for route in (k for k in R.held if k.startswith(folder + "equipment_") and "/" not in k[len(folder):]):
            for preset in R.load(route)[0][0].get(F("6780584d")) or []:
                if preset.get(F("b656da95")):
                    ids += [x.get(F("c1ad37da")) for x in preset.get(F("6bf3cb97")) or []] or \
                           [(x.get(F("5bed6412")) or {}).get(F("c1ad37da")) for x in preset.get(F("3538f6ad")) or []]
        defaults[weapon] = set(ids)

    def modified(slot, choice, weapon):
        """The catalogue entry with the weapon's own values over it."""
        e = entry[slot][choice]
        return {**e, **((e.get("weaponOverrides") or e.get("frostyModifiers") or {}).get(weapon) or {})}

    def put_modified(slot, choice, weapon, field, neutral):
        holder = "frostyModifiers" if slot == "grip" else "weaponOverrides"

        def put(value):
            e = entry[slot][choice]
            own = e.setdefault(holder, {}).setdefault(weapon, {})
            if check.same(e.get(field, neutral), value):
                own.pop(field, None)
            else:
                own[field] = value
            if not own:
                del e[holder][weapon]
            written.add((slot, choice, field))
        return put

    def share(slot, choice, field, neutral=None):
        """A value most weapons now have goes on the choice itself; the other weapons keep their own."""
        e, holder = entry[slot][choice], "frostyModifiers" if slot == "grip" else "weaponOverrides"
        users = {r["weapon"] for r in mapping if r["slot"] == slot and r["id"] == choice}
        now = {w: modified(slot, choice, w).get(field, neutral) for w in users}
        text, count = collections.Counter(json.dumps(v, sort_keys=True) for v in now.values()).most_common(1)[0]
        if count * 2 <= len(users):
            return
        shared = next(v for v in now.values() if json.dumps(v, sort_keys=True) == text)
        if shared == neutral:
            e.pop(field, None)
        else:
            e[field] = shared
        for w, value in now.items():
            own = e.setdefault(holder, {}).setdefault(w, {})
            if json.dumps(value, sort_keys=True) == text:
                own.pop(field, None)
            else:
                own[field] = value
            if not own:
                del e[holder][w]
        if not e[holder]:
            del e[holder]

    written, found_default = set(), collections.defaultdict(set)
    for row in mapping:
        weapon, slot, choice = row["weapon"], row["slot"], row["id"]
        if slot not in ("mag", "grip", "ergo", "muzzle") or choice == "none":
            continue
        for record in row["records"]:
            where = f"{weapon} {slot} {choice}"
            try:
                objects = fx.record_effects(R, wc, record, files)
            except (KeyError, ValueError) as error:
                check.problems.append(f"{where}: {error!r}")
                continue
            if slot == "mag":
                if R.load(record)[0][0].get(F("de6f63b3")) in defaults[weapon]:
                    found_default[weapon].add(choice)
                magazine(check, R, data, weapons, names, weapon, choice, where, objects)
            elif slot == "grip":
                on = {k: o for k, o in objects.items() if o.get(F("b574fa40"))}
                v = effects_of(on)
                if v["adsRecoilTierMod"] != v["hipRecoilTierMod"]:
                    check.problems.append(f"{where}: deployed ADS and hip recoil steps differ; the site stores one")
                source = {"recoilTierMod": v["adsRecoilTierMod"], "adsSpreadK": v["spreadIncMult"], "hipSpreadTierMod": -v["hipSpreadStep"]}
                source = check.short({k: x for k, x in source.items() if not check.same(x, DEPLOYED[k])})
                check.value("GRIPS deployed", where, modified(slot, choice, weapon).get("deployed") or {}, source,
                            put_modified(slot, choice, weapon, "deployed", {}))
            elif slot == "muzzle":
                check.value("MUZZLES adsSpreadDecayBoost", where, modified(slot, choice, weapon).get("adsSpreadDecayBoost", 0),
                            effects_of(objects)["adsSpreadDecayBoost"], put_modified(slot, choice, weapon, "adsSpreadDecayBoost", 0))
            elif slot == "ergo":
                ergonomic(check, fx, R, files, folders, weapons, modified, put_modified, weapon, choice, where, objects)

    for weapon in data["WEAPON_MAG"]:
        got = sorted(found_default[weapon])
        check.value("default magazine", weapon, data["WEAPON_MAG"][weapon].get("def"), got[0] if len(got) == 1 else got,
                    (lambda v, w=weapon: data["WEAPON_MAG"][w].__setitem__("def", v)) if len(got) == 1 else None)
        if weapon not in folders:
            check.problems.append(f"{weapon}: no mapping row")
            continue
        wb = files[folders[weapon]][0]
        arrays = {R.imp(o[F("5b9b2235")])[0].rsplit("/", 1)[-1].lower() for o in wb if o["$class"] == "Class_01419c76" and R.imp(o.get(F("5b9b2235")))}
        kind = {"dta_weapons": "primary", "dta_sidearms": "sidearm"}.get(next(iter(arrays), None)) if len(arrays) == 1 else sorted(arrays)
        check.value("deployTimeTable", weapon, data["WEAPON_MAG"][weapon].get("deployTimeTable"), kind,
                    lambda v, w=weapon: data["WEAPON_MAG"][w].__setitem__("deployTimeTable", v))
        # Pellet weapons: one angle for every aim state, minimum and maximum.
        if (weapons[weapon].get("pellets") or 1) > 1:
            fire = next(o for o in wb if o["$class"] == FIRE)
            angles = {check.f32(x[F(h)]) for x in fire[F("f40a1d28")].values() if isinstance(x, dict) for h in ("7baf4297", "60e4e484") if F(h) in x}
            check.value("shotgunDispersion", weapon, attributes["shotgunDispersion"].get(weapon), next(iter(angles)) if len(angles) == 1 else sorted(angles),
                        (lambda v, w=weapon: attributes["shotgunDispersion"].__setitem__(w, v)) if len(angles) == 1 else None)

    # --- shared tables
    hda = next(k for k in R.held if k.endswith("/dispersionhip/hda_weapons"))
    objs = R.load(hda)[0]
    rows = [R.deref(x, objs)[1] for x in objs[0][F("d37c6521")]]
    rename = {F("1867639b"): "hipStand", F("c5401fc2"): "hipMove"}
    rows = [{rename.get(k, k): v for k, v in row.items() if isinstance(v, float)} for row in rows]
    check.value("HIP_SPREAD_TABLE rows", "count", len(tables["HIP_SPREAD_TABLE"]), len(rows))
    for i, (site, row) in enumerate(zip(tables["HIP_SPREAD_TABLE"], rows)):
        check.value("HIP_SPREAD_TABLE", f"row {i}", site, row, lambda v, s=site: s.update(v))
    zda = R.load(next(k for k in R.held if k.endswith("/zda_moving_weapons")))[0]
    moving = [R.deref(x, zda)[1][F("6c73f45b")] for x in zda[0][F("ed5a92bf")]]
    check.value("MOVING_ACC_TIERS", "", tables["MOVING_ACC_TIERS"], moving, lambda v: tables.__setitem__("MOVING_ACC_TIERS", v))
    soldier = R.load(next(k for k in R.held if k.endswith("/grx_glacier_soldier")))[0]
    delay = [o[F("42c8b257")] for o in soldier if o.get(F("0c59fa06")) == "RegenerationDelay"]
    delay = [d.get("value", d) if isinstance(d, dict) else d for d in delay]
    check.value("HEALTH_REGEN_DELAY_S", "", tables["HEALTH_REGEN_DELAY_S"], delay[0] if len(delay) == 1 else delay,
                lambda v: tables.__setitem__("HEALTH_REGEN_DELAY_S", v))
    precision(check, R, weapons, attributes["tables"])

    # --- reviewed differences
    reviewed, applied = json.loads(OVERRIDES.read_text(encoding="utf-8"))["overrides"], set()
    found = {(d[0], d[1]): d for d in check.diffs}
    for o in reviewed:
        key, d = (o["family"], o["where"]), found.get((o["family"], o["where"]))
        status = "applied" if d and check.same(d[2], o["siteValue"]) and check.same(d[3], o["sourceValue"]) else \
            "STALE" if d else "REDUNDANT" if key in check.compared else "UNUSED"
        if status == "applied":
            applied.add(key)
            print(f"KEPT {o['overrideId']} {o['kind']} {key[0]} {key[1]}: site {json.dumps(d[2])} game {json.dumps(d[3])}")
        else:
            check.problems.append(f"override {status}: {o['overrideId']} {key[0]} {key[1]}")
    check.diffs = [d for d in check.diffs if (d[0], d[1]) not in applied]

    # --- report, write
    print("compared: " + ", ".join(f"{k} {n}" for k, n in check.count.items()))
    for family, where, site, source, _ in check.diffs:
        text = lambda v: (json.dumps(v)[:240] if not (isinstance(v, dict) and "rows" in v) else f"table of {len(v['rows'])} rows")
        print(f"DIFF {family} {where}: site {text(site)} game {text(source)}")
    for p in check.problems:
        print(f"PROBLEM {p}")
    print(f"{len(check.diffs)} differences, {len(check.problems)} problems")
    if a.write:
        if check.problems:
            sys.exit("nothing written: see the PROBLEM lines")
        left = [d for d in check.diffs if d[4] is None]
        for _, _, _, source, put in check.diffs:
            if put:
                put(source)
        for item in sorted(written):
            share(*item)
        for name, doc in docs.items():
            compact = name == "weapon_attributes"
            text = json.dumps(doc, ensure_ascii=False, **({"separators": (",", ":")} if compact else {"indent": 2})) + "\n"
            if text != texts[name].replace("\r\n", "\n"):
                paths[name].write_text(text, encoding="utf-8", newline="\r\n" if "\r\n" in texts[name] else "\n")
                print(f"WROTE data/{name}.json")
        for d in left:
            print(f"LEFT {d[0]} {d[1]}: game {json.dumps(d[3])[:200]}")
    elif a.check and (check.diffs or check.problems):
        sys.exit(1)


def magazine(check, R, data, weapons, names, weapon, choice, where, objects):
    mag = data["WEAPON_MAG"][weapon]["mags"].get(choice)
    if mag is None:
        check.problems.append(f"{where}: not in WEAPON_MAG")
        return
    stored = [o[F("7f22bfb4")] for o in objects.values() if o["$class"] == "Class_e7d2410a" and o.get(F("7f22bfb4")) not in (None, -1, 0)]
    capacity = stored[0] if len(stored) == 1 else weapons[weapon]["mag"]
    name = names.get(weapon, {}).get("mag", {}).get(choice, "")
    number, tubes = re.search(r"\d+", name), 2 if "dual tube" in name.lower() else 1
    rounds = int(number.group()) * tubes if number else 1 if name.lower() == "single shot" else None
    if rounds is None:
        check.problems.append(f"{where}: no round count in the in-game name {name!r}")
        return
    if len(stored) > 1 or capacity - rounds not in (0, tubes):
        check.problems.append(f"{where}: the in-game name says {rounds} rounds, the files hold {stored or capacity}")
    check.value("magazine rounds", where, mag.get("mag"), rounds, lambda v: mag.__setitem__("mag", v))
    swaps = {R.imp(o[F("808dd66c")])[0] for o in objects.values() if R.imp(o.get(F("808dd66c"))) and R.imp(o[F("808dd66c")])[0]}
    override = mag.get("projectileOverride")
    check.value("magazine projectile", where, override and override["route"], next(iter(swaps), None) if len(swaps) < 2 else sorted(swaps))
    if override and len(swaps) == 1:
        curve = next(c for o in R.load(next(iter(swaps)))[0] if (c := bullet_curve(R, next(iter(swaps)), o)))
        site = [[p["r"], p["d"]] for p in override["dmg"]]
        check.value("magazine projectile damage", where, site, curve,
                    lambda v: override.__setitem__("dmg", [{"r": r, "d": d, "source": "Frosty"} for r, d in v]))


def bullet_curve(R, route, o):
    """The damage curve of a bullet object: its registry row, else its own points."""
    if F("2ad7e688") not in o:
        return None
    objs = R.load(route)[0]
    name = (objs[0].get(F("0c59fa06")) or route).rsplit("/", 1)[-1] + ".BulletEntityData.TweakableDamageCurve.XYValues"
    for row in R.load("common/gamesetup/tweakables/gameremixer/grx_weapons")[0]:
        if row.get(F("0c59fa06")) == name:
            flat = (row.get(F("42c8b257")) or row).get(F("ffba60f0")) if isinstance(row.get(F("42c8b257")), dict) else row.get(F("ffba60f0"))
            if flat:
                return [[flat[i], flat[i + 1]] for i in range(0, len(flat) - 1, 2)]
    _, c = R.deref(o[F("2ad7e688")], objs)
    flat = (c or {}).get(F("5279388d")) or []
    return [[p[F("3901db14")], p[F("42fc0f5e")]] for p in (c or {}).get(F("edfc6df6")) or []] or \
           [[flat[i], flat[i + 1]] for i in range(0, len(flat) - 1, 2)]


def ergonomic(check, fx, R, files, folders, weapons, modified, put_modified, weapon, choice, where, objects):
    wb, gs, _, bindings, _ = files[folders[weapon]]
    conditional = {}
    for o in [o for o in objects.values() if o["$class"] == "Class_10713bed"]:
        _, group = R.deref(o[F("238b47d7")], wb)
        for member in group[F("4287ef66")]:
            _, condition = R.deref(member, wb)
            if condition["$class"] != "Class_9dfbb158":      # the fire-mode condition; the others are stance and state
                continue
            for binding in bindings.get(str(condition[F("6d011165")]).lower(), []):
                route, effect = R.deref(binding[F("2f0e5b83")], gs)
                if effect is None:
                    raise ValueError(f"{where}: a fire-mode effect is not in the capture")
                conditional[(route, effect.get("$guid"))] = effect
    site = modified("ergo", choice, weapon)
    modes = [o[F("7313f5d3")] for o in objects.values() if o["$class"] == "Class_032c7d25"]
    for field, mode in (("setsFireModeAuto", 2), ("setsFireModeBurst", 3)):
        check.value("ERGOS fire mode", f"{where} {field}", bool(site.get(field)), mode in modes, put_modified("ergo", choice, weapon, field, False))
    # A mode the part itself sets always meets its condition, so those effects are the part's own.
    own = effects_of({**objects, **conditional} if modes else objects)
    for field, neutral in ERGO.items():
        check.value("ERGOS effects", f"{where} {field}", site.get(field, neutral), own[field], put_modified("ergo", choice, weapon, field, neutral))
    semi = effects_of({} if modes else conditional)
    source = {k: semi[k] for k in SEMI}
    check.value("ERGOS semi-auto effects", where, {**SEMI, **(site.get("semiAuto") or {})}, source,
                put_modified("ergo", choice, weapon, "semiAuto", None))
    if "autoRpm" in site:
        check.value("ERGOS autoRpm", where, site["autoRpm"], weapons[weapon]["fireModes"]["auto"]["rpm"], put_modified("ergo", choice, weapon, "autoRpm", None))


def precision(check, R, weapons, tables):
    objs = R.load(SETTINGS)[0]
    parent, = [o for o in objs if o["$class"] == "Class_fe5894b1"]
    identity = {}
    for w in weapons.values():
        ads = w["recoil"]["ads"]
        identity[w["id"]] = {"rpm": w["rpm"], "adsRecoilAmount": ads["amount"], "adsRecoilAmountMult": ads["amountMult"],
                             "adsRecoilDecrease": ads["decFactor"], "adsMinAngle": w["recoilIncAds"], "recoilDuration": ads["duration"],
                             "bulletVelocity": w["bulletVel"], "tacticalReload": w["tacRld"], "damage": w["dmg"][0]["d"], "magazine": w["mag"]}
    assigned, short = {}, check.f32
    for ref in parent[F("d0874615")]:
        _, o = R.deref(ref, objs)
        source = {k: signed(o[F(h)]) if k == "magazine" else o[F(h)] for k, h in OBJECT.items()}
        ranked = sorted(((sum(abs(v - site[k]) <= max(1e-3, abs(v) * 2e-3) for k, v in source.items()), w) for w, site in identity.items()), reverse=True)
        (score, weapon), (runner, _) = ranked[:2]
        if score - runner < 2 or weapon in assigned:
            # The settings file keeps tables of weapons the site does not have; only a missing site table is a problem.
            continue
        rows = [{**{k: signed(r[F(h)]) if k.endswith("Sum") else short(r[F(h)]) for k, h in ROW.items()},
                 "valid": any(r[F(f)] is True for f in ROW_FLAGS)} for r in o[F("4da34085")][F("f028b424")][F("59491962")]]
        assigned[weapon] = {"base": {"amountSum": signed(o[F("22ce7cf3")]), "variationSum": signed(o[F("303e9335")]),
                                     "rpm": short(o[F(OBJECT["rpm"])]), "minAngle": short(o[F(OBJECT["adsMinAngle"])]),
                                     "duration": short(o[F(OBJECT["recoilDuration"])]), "decrease": short(o[F(OBJECT["adsRecoilDecrease"])])}, "rows": rows}
    for weapon in weapons:
        if weapon not in assigned:
            check.problems.append(f"{weapon}: no Precision table in the settings file matches the weapon's values")
        else:
            check.value("Precision table", weapon, tables.get(weapon), assigned[weapon], lambda v, w=weapon: tables.__setitem__(w, v))


if __name__ == "__main__":
    main()
