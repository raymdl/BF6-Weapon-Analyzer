#!/usr/bin/env python3
"""Check muzzle, barrel, ergonomics, grip and light effects, and the shared stat ladders, against the raw capture.

Usage (from the repo root; frosty-check-all.py runs it):
  python scripts/frosty-attachment-effects.py --raw <capture>/raw ... --descriptors <SharedTypeDescriptors.ebx>
      --catalog <asset-catalog.json> ... --check

Each site choice joins to its Attachment_* record through the point-cost mapping. The record's ability
branch gives the selectors, and the effects those selectors reach in the weapon's _WB and GS_ files give the
values. It writes no site data; any difference exits 1.

Rules:
  - An effect file reached through two selectors counts once (BROD 3 Alloy Vertical, confirmed in game;
    docs/ATTACHMENT_BUGS_METHOD.md). Different effect files add up (tier steps) or multiply (factors).
  - Effects that apply only while deployed (Field_b574fa40) are left out, and so are effect lists that need a
    second selector besides the attachment's (the SP_ and MPDarkness_ files: single-player and one game mode).
  - Site deploy, sprint and hip-spread steps have the opposite sign to the source.
  - A site field that is neither compared nor listed in NOT_READ fails the run.
  - A value the site keeps different on purpose is a row in data-src/overrides-effects.json; a row whose source
    value moved (STALE), now equals the site (REDUNDANT) or names no compared value (UNUSED) fails the run.
"""
import argparse
import collections
import importlib.util
import json
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
MAPPING = "frosty-point-cost-mapping-*.json"

STEPS = ["adsRecoilTierMod", "hipRecoilTierMod", "adsRecoilVariationTierMod", "hipRecoilVariationTierMod"]
SMOOTH = ["adsRecoilDecayMult", "hipRecoilDecayMult", "recoilDurationOverride", "recoilDecreaseTimeExponentAdd"]
HANDLING = ["deployTimeTierShift", "sprintRecoveryTierShift", "hipSpreadTierMod"]
SPOT = ["worldSpotMult", "minimapSpotMult"]
ADS_SPREAD = ["adsSpreadIncMult", "adsSpreadFiringDecCoefMult", "adsSpreadFiringDecOffsetMult", "adsSpreadNotFiringDecOffsetMult"]
HIP_SPREAD = ["hipSpreadIncMult", "hipSpreadFiringDecCoefMult", "hipSpreadFiringDecOffsetMult",
              "hipSpreadNotFiringDecOffsetMult", "hipSpreadIdleDecOffsetMult"]
# slot: (catalog, fields compared). The site's neutral value is the source's: 0 for steps, 1 for factors.
SLOTS = {
    "muzzle": ("MUZZLES", STEPS + SMOOTH + HANDLING + SPOT + ["weaponSwayMult"]),
    "barrel": ("BARRELS", STEPS[:2] + HANDLING + SPOT + ADS_SPREAD + ["movingAdsSpreadTierMod", "velMult", "velTierMod"]),
    "ergo": ("ERGOS", HANDLING + ["reloadSpeedMult"]),
    "grip": ("GRIPS", STEPS[:2] + ["hipSpreadTierMod", "weaponSwayMult"]),
    "light": ("LIGHTS", HIP_SPREAD),
    "laser": ("LASERS", HIP_SPREAD),
}
# Fields this script does not read: labels and costs, fields other checks own, and effects it cannot interpret.
NOT_READ = {
    "muzzle": {"id", "name", "pts", "suppressor", "weaponOverrides", "adsSpreadDecayBoost"},
    "barrel": {"id", "name", "pts", "suppressor", "adsTimeTierModByWeapon", "hipSpreadTierModByWeapon",
               "adsRecoilTierModByWeapon", "hipRecoilTierModByWeapon"},
    # Recoil, spread and fire-mode effects here apply in one fire mode only; the selector condition is not read.
    "ergo": {"id", "name", "pts", "utilities", "weaponOverrides", "semiAuto", "visualRecoil", "recoilDurationAdd",
             "setsFireModeAuto", "setsFireModeBurst", "adsSpreadDynOverride", "hipSpreadDynOverride", "autoRpm",
             "recoilDecreaseFactorOverride", "recoilDecreaseTimeExponentOverride", *STEPS, *SMOOTH[:3]},
    "grip": {"id", "name", "pts", "utilities", "deployed", "stanceSway", "frostyModifiers", "adsTimeTierMod",
             "adsMoveSpeedTierShift", "sprintRecoveryTierShift", "deployTimeTierShift", "movingAdsSpreadTierMod"},
    "light": {"id", "name", "pts", "utilities"},
    "laser": {"id", "name", "pts", "utilities", "laserVisible", "frostyModifiers", "movingAdsSpreadTierMod", "hipSpreadTierMod"},
}
# Data sections this check compares, read by frosty-check-all.py --stamp: (file, section, fields).
COVERS = [("data/attachments.json", f"{catalog}[]", list(fields)) for catalog, fields in SLOTS.values()] + [
    ("data/attachments.json", "BARRELS[]", ["hipSpreadTierModByWeapon", "adsRecoilTierModByWeapon", "hipRecoilTierModByWeapon"]),
    ("data/attachments.json", "GRIPS[]", ["frostyModifiers[].adsRecoilTierMod", "frostyModifiers[].hipRecoilTierMod"]),
    ("data/attachments.json", "MUZZLES[]", ["weaponOverrides (recoil, smoothing, hip spread and sway fields)"]),
    ("data/balance_tables.json", "ADS_SPD_TIERS", None), ("data/balance_tables.json", "ADS_MOVE_TIERS", None),
    ("data/balance_tables.json", "DRAW_TIME_TABLES", None), ("data/balance_tables.json", "CONSOLE_RECOIL_MULT", None),
]
# Recovery fields hold the factor in one of two places; only the recovery coefficient uses the second.
SPREAD_FIELDS = [("Inc", "Field_0084b1d1", "Field_5695ee1c"), ("FiringDecCoef", "Field_2ca8533e", "Field_98a799ba"),
                 ("FiringDecOffset", "Field_1b9eef5d", "Field_5695ee1c"), ("NotFiringDecOffset", "Field_4d3f0635", "Field_5695ee1c"),
                 ("IdleDecOffset", "Field_aa558d2b", "Field_5695ee1c")]
AIM = (("ads", "Field_6b84de87"), ("hip", "Field_7b609515"))


def load_module(path, name):
    spec = importlib.util.spec_from_file_location(name, path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def defaults():
    values = collections.defaultdict(int)
    for field in SMOOTH[:2] + SPOT + ADS_SPREAD + HIP_SPREAD + ["weaponSwayMult", "velMult", "reloadSpeedMult"]:
        values[field] = 1
    values["recoilDurationOverride"] = None
    return values


def record_effects(R, wc, record, weapon_files):
    """Every effect object the attachment record reaches, once per effect file object."""
    folder = record.rsplit("/", 1)[0].lower() + "/"
    if folder not in weapon_files:
        names = [k for k in R.held if k.startswith(folder) and "/" not in k[len(folder):]]
        wb = [k for k in names if k.endswith("_wb")]
        gs = [k for k in names if k[len(folder):].startswith("gs_")]
        if len(wb) != 1 or len(gs) != 1:
            raise ValueError(f"{folder}: expected one _WB and one GS_ file")
        wb_objs, gs_objs, missing = R.load(wb[0])[0], R.load(gs[0])[0], []
        branches = collections.defaultdict(list)
        for ability in (k for k in names if k.endswith("_ability")):
            objs = R.load(ability)[0]
            for o in objs:
                if o.get("$class") == "Class_74f6b9e4" and R.imp(o.get("Field_f86e0433")):
                    branches[R.imp(o["Field_f86e0433"])].append((o, objs))
        weapon_files[folder] = (wb_objs, gs_objs, *wc.index_wb_gs(R, wb_objs, gs_objs, missing), branches)
    wb_objs, gs_objs, modifiers, bindings, branches = weapon_files[folder]
    if record.lower() not in R.held:
        raise ValueError(f"{record}: not in the capture")
    root = R.load(record)[0][0]
    programs = {R.imp(p) for p in [root.get("Field_157a7d74"), *(x.get("Field_157a7d74") for x in root.get("Field_f6a09c90") or [])]} - {None}
    found = {}

    def add(route, obj, owner):
        if obj is None:
            raise ValueError(f"{record}: an effect of {owner} is not in the capture")
        found[(route or owner, obj.get("$guid") or id(obj))] = obj

    for program in programs:
        for branch, objs in branches.get(program, []):
            for action in branch.get("Field_ffba60f0") or []:
                _, act = R.deref(action, objs)
                for unlock in (act or {}).get("Field_7e54e22c") or []:
                    selector = R.imp(unlock)
                    if not selector or not selector[0] or "/_weaponmodifiers/" not in selector[0].lower():
                        continue
                    for route, modifier in modifiers.get(selector[1], []):
                        if len(modifier.get("Field_819acc98") or []) > 1:
                            continue
                        source = wb_objs if route is None else R.load(route)[0]
                        for effect in modifier.get("Field_9690d604") or []:
                            er, eo = R.deref(effect, source)
                            add(er or route, eo, "_WB")
                    for binding in bindings.get(selector[1], []):
                        gr, go = R.deref(binding["Field_2f0e5b83"], gs_objs)
                        add(gr, go, "GS_")
    return found


def values_of(effects):
    v = defaults()
    for (route, _), o in effects.items():
        kind, name = o["$class"], route.rsplit("/", 1)[-1].lower()
        if o.get("Field_b574fa40"):
            continue
        if kind == "Class_bb838ff6":                     # recoil
            for aim, key in AIM:
                part = o[key]
                v[f"{aim}RecoilTierMod"] += part["Field_22ce7cf3"]["Field_4692836a"]
                v[f"{aim}RecoilVariationTierMod"] += part["Field_02433593"]["Field_4692836a"]
                v[f"{aim}RecoilDecayMult"] *= part["Field_28df1cde"]["Field_5695ee1c"]
            duration, exponent = o[AIM[0][1]]["Field_5a02dd65"], o[AIM[0][1]]["Field_1d04f0f6"]
            if duration["Field_bbffe8bc"]:
                v["recoilDurationOverride"] = duration["Field_bbbfe9cc"]
            v["recoilDecreaseTimeExponentAdd"] += exponent["Field_4692836a"]
        elif kind == "Class_743a3ce0":                   # spread table steps
            step = o["Field_9540bd8e"]["Field_4692836a"]
            if "hipdispersion" in name:
                v["hipSpreadTierMod"] -= step
            elif "adsmovedispersion" in name:
                v["movingAdsSpreadTierMod"] += step
            else:
                raise ValueError(f"unknown spread table effect {route}")
        elif kind == "Class_5e5631ff":                   # spread per shot and its recovery
            for aim, key in AIM:
                for label, field, place in SPREAD_FIELDS:
                    v[f"{aim}Spread{label}Mult"] = (v[f"{aim}Spread{label}Mult"] or 1) * o[key]["Field_0a160c57"][field][place]
        elif kind == "Class_03db7a68":
            v["sprintRecoveryTierShift"] -= o["Field_9540bd8e"]
        elif kind == "Class_4aac041b":
            v["deployTimeTierShift"] -= o["Field_9540bd8e"]
        elif kind == "Class_2fea847d":                   # weapon sway; camera sway is not shown
            v["weaponSwayMult"] *= o["Field_90fd0310"]
        elif kind == "Class_3e93759b":
            v["velMult"] *= o["Field_6a5c4efd"]
        elif kind == "Class_9705264b":
            v["reloadSpeedMult"] *= o["Field_348b8cd1"]
        elif kind == "Class_0045e7fa":
            v["worldSpotMult"] *= o["Field_6f8d5f40"]
            v["minimapSpotMult"] *= o["Field_d98b0371"]
    v["velTierMod"] = {0.8: -1, 1: 0, 1.25: 1}.get(round(v["velMult"], 6), "unknown velocity step")
    return v


def site_value(entry, weapon, field, neutral):
    for holder in ("weaponOverrides", "frostyModifiers"):
        own = (entry.get(holder) or {}).get(weapon) or {}
        if field in own:
            return own[field]
    by_weapon = entry.get(field + "ByWeapon") or {}
    return by_weapon.get(weapon, entry.get(field, neutral))


def equal(a, b, tolerance=1e-5):
    if isinstance(a, (int, float)) and isinstance(b, (int, float)):
        return abs(a - b) <= tolerance
    return a == b


def check_tables(R, tables):
    """Differences between balance_tables.json and the shared array files."""
    def load(suffix):
        found = [k for k in R.held if k.endswith(suffix)]
        if len(found) != 1:
            raise ValueError(f"expected one file ending {suffix}, found {len(found)}")
        return R.load(found[0])[0]

    def milliseconds(rows, field):
        return [row[field] * 1000 for row in rows]

    sprint_objs = load("/sprintsettings/ssa_weapons")
    draw, sidearm = load("/arrays/deploy/dta_weapons")[0]["Field_70fd8f5f"], load("/arrays/deploy/dta_sidearms")[0]["Field_70fd8f5f"]
    console = load("/grm_recoil_controller_03")[0]
    site = tables["DRAW_TIME_TABLES"]
    rows = [
        ("ADS_SPD_TIERS", tables["ADS_SPD_TIERS"], [load(f"/fztt_general_01_t{i}")[0]["Field_cb21304a"] * 1000 for i in range(8)]),
        ("ADS_MOVE_TIERS", tables["ADS_MOVE_TIERS"], load("/movespeed/msa_ads_weapons")[0]["Field_913ca3be"]),
        ("DRAW primary.deploy", site["primary"]["deploy"], milliseconds(draw, "Field_ada3e7d9")),
        ("DRAW primary.undeploy", site["primary"]["undeploy"], milliseconds(draw, "Field_6225d335")),
        ("DRAW sidearm.deploy", site["sidearm"]["deploy"], milliseconds(sidearm, "Field_ada3e7d9")),
        ("DRAW sidearm.undeploy", site["sidearm"]["undeploy"], milliseconds(sidearm, "Field_6225d335")),
        ("DRAW sprint", site["sprint"], milliseconds([R.deref(x, sprint_objs)[1] for x in sprint_objs[0]["Field_25b57f30"]], "Field_0eb3af2f")),
        ("CONSOLE_RECOIL_MULT", [tables["CONSOLE_RECOIL_MULT"]] * 2, [console[key]["Field_b7e27231"][0]["Field_bbbfe9cc"] for _, key in AIM]),
    ]
    cells = sum(len(site_row) for _, site_row, _ in rows)
    return cells, [f"{name}: site {a} source {b}" for name, a, b in rows
                   if len(a) != len(b) or not all(equal(x, y, 1e-3 if max(b) > 10 else 1e-5) for x, y in zip(a, b))]


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--raw", type=Path, action="append", required=True)
    ap.add_argument("--descriptors", type=Path, required=True)
    ap.add_argument("--catalog", type=Path, action="append", required=True)
    ap.add_argument("--site", type=Path, default=ROOT, help="folder holding data/ (default: this repository)")
    ap.add_argument("--overrides", type=Path, default=ROOT / "data-src/overrides-effects.json")
    ap.add_argument("--check", action="store_true", help="accepted for frosty-check-all.py; the script only checks")
    a = ap.parse_args()
    wc = load_module(ROOT / "scripts/frosty-attachment-wiring-check.py", "wiring")
    R = wc.Raw(a.raw, a.descriptors, a.catalog[0])
    for catalog in a.catalog[1:]:                        # the first catalog that lists a GUID decides it
        for row in json.loads(catalog.read_text(encoding="utf-8"))["assets"]:
            R.byguid.setdefault(str(row["guid"]).lower(), row["path"])
    data = json.loads((a.site / "data/attachments.json").read_text(encoding="utf-8"))
    tables = json.loads((a.site / "data/balance_tables.json").read_text(encoding="utf-8"))
    mapping = json.loads(sorted((ROOT / "reference-data/provenance").glob(MAPPING))[-1].read_text(encoding="utf-8-sig"))

    problems, equal_count, weapon_files = [], collections.Counter(), {}
    entries = {slot: {e["id"]: e for e in data[catalog]} for slot, (catalog, _) in SLOTS.items()}
    for slot, (catalog, fields) in SLOTS.items():
        for entry in data[catalog]:
            own = {k for holder in ("weaponOverrides", "frostyModifiers") for o in (entry.get(holder) or {}).values()
                   if isinstance(o, dict) for k in o}
            for key in sorted((set(entry) | own) - set(fields) - NOT_READ[slot]):
                problems.append(f"{slot} {entry['id']}: field {key} is neither compared nor listed in NOT_READ")
    neutral = defaults()
    overrides = {(o["weapon"], o["slot"], o["id"], o["field"]): o
                 for o in json.loads(a.overrides.read_text(encoding="utf-8"))["overrides"]}
    used = set()
    for row in mapping["rows"]:
        slot = row["slot"]
        if slot not in SLOTS or row["id"] == "none":
            continue
        for record in row["records"]:
            try:
                source = values_of(record_effects(R, wc, record, weapon_files))
            except (KeyError, ValueError) as error:
                problems.append(f"{row['weapon']} {slot} {row['id']}: {error!r}")
                continue
            for field in SLOTS[slot][1]:
                site = site_value(entries[slot][row["id"]], row["weapon"], field, neutral[field])
                key = (row["weapon"], slot, row["id"], field)
                if key in overrides:
                    used.add(key)
                    kept = overrides[key]
                    if equal(site, source[field]):
                        problems.append(f"REDUNDANT override {kept['overrideId']}")
                    elif not equal(source[field], kept["sourceValue"]) or not equal(site, kept["siteValue"]):
                        problems.append(f"STALE override {kept['overrideId']}: site {site} source {source[field]}")
                elif equal(site, source[field]):
                    equal_count[slot] += 1
                else:
                    problems.append(f"{row['weapon']} {slot} {row['id']} {field}: site {site} source {source[field]} ({record.rsplit('/', 1)[-1]})")
    problems += [f"UNUSED override {o['overrideId']}" for key, o in overrides.items() if key not in used]
    cells, table_problems = check_tables(R, tables)
    problems += table_problems
    for line in problems:
        print("DIFFERENT", line)
    print(f"equal values: {dict(equal_count)}; {cells} ladder cells read; "
          f"{len(used)} reviewed differences; {len(problems)} problems")
    if not sum(equal_count.values()):
        sys.exit("nothing was compared")
    sys.exit(1 if problems else 0)


if __name__ == "__main__":
    main()
