#!/usr/bin/env python3
"""Check or write muzzle, barrel, ergonomics, grip, laser, light and sight effects, the shared stat ladders
and the soldier class numbers from the raw capture.

Usage (from the repo root; frosty-check-all.py runs it):
  python scripts/frosty-attachment-effects.py --raw <capture>/raw ... --descriptors <SharedTypeDescriptors.ebx>
      --catalog <asset-catalog.json> ... --check | --write

Each site choice joins to its Attachment_* record through data-src/attachment-identities.json. The record's ability
branch gives the selectors, and the effects those selectors reach in the weapon's _WB and GS_ files give the
values. --check writes nothing and exits 1 on any difference. --write puts the game's values into
data/attachments.json and data/balance_tables.json: into the attachment when most weapons that offer it changed,
into the weapon's own entry otherwise. A field the site cannot hold per weapon is printed as LEFT. Nothing is
written when a record cannot be read, and a weapon with a reviewed difference keeps its value.

Rules:
  - An effect file reached through two selectors counts once (BROD 3 Alloy Vertical, confirmed in game;
    docs/ATTACHMENT_BUGS_METHOD.md). Different effect files add up (tier steps) or multiply (factors).
  - Effects that apply only while deployed (Field_b574fa40) are left out, and so are effect lists that need a
    second selector besides the attachment's (the SP_ and MPDarkness_ files: single-player and one game mode).
  - A sight's effects hang on its own part files, not only on the shared modifier files, so every selector of a sight
    is followed. Its sway counts only from a shared WME_ file: the factor each optic part and each weapon's iron
    sights hold themselves is an optic setting whose use in game is not known (research L94), and the site leaves it out.
  - Site deploy, sprint and hip-spread steps have the opposite sign to the source.
  - A laser is visible to others when its effect names a laser beam for other players (Field_b2ec59f7) besides the
    one for its own user (Field_3ebc21d9). A light and laser combo holds a second effect for the flashlight.
  - A soldier class number is what the class's own selector reaches in the weapon files (SOLDIER). The effect must
    be the same on every weapon of the class's type and on no other weapon, or the run stops for a look. Recon's
    faster bolt is the exception: each bolt-action rifle stores its own speed, so the rate is kept per weapon.
  - A site field that is neither compared nor listed in NOT_READ fails the run.
  - A value the site keeps different on purpose is a row in data-src/overrides-effects.json; a row whose source
    value moved (STALE), now equals the site (REDUNDANT) or names no compared value (UNUSED) fails the run.
"""
import argparse
import collections
import importlib.util
import json
from pathlib import Path
import struct
import sys

from attachment_identities import identity_rows

ROOT = Path(__file__).resolve().parents[1]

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
    "laser": ("LASERS", HIP_SPREAD + ["laserVisible"]),
    "sight": ("SIGHTS", ["adsMoveSpeedTierShift", "weaponSwayMult"]),
}
# Fields this script does not read: labels and costs, fields other checks own, and effects it cannot interpret.
NOT_READ = {
    "muzzle": {"id", "name", "pts", "suppressor", "weaponOverrides", "adsSpreadDecayBoost"},
    "barrel": {"id", "name", "pts", "suppressor", "adsTimeTierModByWeapon"},
    # Recoil, spread and fire-mode effects here apply in one fire mode only; the selector condition is not read.
    "ergo": {"id", "name", "pts", "utilities", "weaponOverrides", "semiAuto", "visualRecoil", "recoilDurationAdd",
             "setsFireModeAuto", "setsFireModeBurst", "adsSpreadDynOverride", "hipSpreadDynOverride", "autoRpm",
             "recoilDecreaseFactorOverride", "recoilDecreaseTimeExponentOverride", *STEPS, *SMOOTH[:3]},
    "grip": {"id", "name", "pts", "utilities", "deployed", "stanceSway", "frostyModifiers", "adsTimeTierMod",
             "adsMoveSpeedTierShift", "sprintRecoveryTierShift", "deployTimeTierShift", "movingAdsSpreadTierMod"},
    "light": {"id", "name", "pts", "utilities"},
    "laser": {"id", "name", "pts", "utilities", "frostyModifiers", "movingAdsSpreadTierMod", "hipSpreadTierMod"},
    "sight": {"id", "name", "pts", "magnification", "magnificationRange", "category", "noEffect", "legacy", "weaponOverrides"},
}
# Data sections this check compares, read by frosty-check-all.py --stamp: (file, section, fields).
COVERS = [("data/attachments.json", f"{catalog}[]", list(fields)) for catalog, fields in SLOTS.values()] + [
    ("data/attachments.json", "BARRELS[]", ["hipSpreadTierModByWeapon", "adsRecoilTierModByWeapon", "hipRecoilTierModByWeapon"]),
    ("data/attachments.json", "SIGHTS[]", ["weaponSwayMultByWeapon"]),
    ("data/attachments.json", "GRIPS[]", ["frostyModifiers[].adsRecoilTierMod", "frostyModifiers[].hipRecoilTierMod"]),
    ("data/attachments.json", "MUZZLES[]", ["weaponOverrides (recoil, smoothing, hip spread and sway fields)"]),
    ("data/balance_tables.json", "ADS_SPD_TIERS", None), ("data/balance_tables.json", "ADS_MOVE_TIERS", None),
    ("data/balance_tables.json", "DRAW_TIME_TABLES", None), ("data/balance_tables.json", "CONSOLE_RECOIL_MULT", None),
    ("data/balance_tables.json", "VELOCITY_LADDER", None), ("data/balance_tables.json", "SOLDIER_EFFECTS", None),
]
# SOLDIER_EFFECTS key: (weapon type it applies to, None for all; file whose first object is its selector).
IN_ROUND = "common/gameplay/inroundprogression/"
SOLDIER = {
    "assault": ("Assault Rifle", IN_ROUND + "weapontraits/assault/u_ability_assaulttrait"),
    "engineer": ("SMG", IN_ROUND + "weapontraits/engineer/u_ability_engineertrait"),
    "support": ("LMG", IN_ROUND + "weapontraits/support/u_ability_supporttrait"),
    "recon": ("Sniper Rifle", IN_ROUND + "weapontraits/recon/u_ability_recontrait"),
    "steadyAim": (None, IN_ROUND + "mountedplus/u_ability_mountedplus"),
}
SWAY_PENALTY = IN_ROUND + "weapontraits/recon/wpm_swaypenalty"
# What the site model reads of a class's weapon trait (sim/applyAttachments.js).
TRAIT_FIELDS = ("sprintRecoveryTierShift", "deployTimeTierShift", "hipSpreadTierMod", "adsTimeTierMod", "weaponSwayMult")
# Effect kinds a class selector reaches that the site shows no number for.
SOLDIER_NOT_SHOWN = {
    "Class_28d25398": "camera sway", "Class_d2f4fec8": "a flag without a number",
    "Class_bfd4f199": "Steady Aim: weapon motion", "Class_83584c75": "Steady Aim: weapon motion", "Class_daaa7328": "Steady Aim: weapon motion",
}
FIRE_OVERRIDE = "Class_582cbe36"        # replaces fire-rate and bolt values of the weapon; read by cycle_rpm
SOLDIER_READ = {FIRE_OVERRIDE, "Class_bb838ff6", "Class_743a3ce0", "Class_03db7a68", "Class_4aac041b", "Class_2fea847d"}   # by values_of
# Recovery fields hold the factor in one of two places; only the recovery coefficient uses the second.
SPREAD_FIELDS = [("Inc", "Field_0084b1d1", "Field_5695ee1c"), ("FiringDecCoef", "Field_2ca8533e", "Field_98a799ba"),
                 ("FiringDecOffset", "Field_1b9eef5d", "Field_5695ee1c"), ("NotFiringDecOffset", "Field_4d3f0635", "Field_5695ee1c"),
                 ("IdleDecOffset", "Field_aa558d2b", "Field_5695ee1c")]
# ADS time steps of a class trait: the weapon's animation and zoom, and the same step in its GS_ file.
ADS_TIME = {
    "Class_016623ac": lambda o: [o["Field_9540bd8e"]], "Class_104c2294": lambda o: [o["Field_9540bd8e"]],
    "Class_bb7f4ea1": lambda o: [o["Field_78e680a6"]["Field_4692836a"], o["Field_003a3ed7"]["Field_4692836a"]],
}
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
    values["recoilDurationOverride"] = values["laserVisible"] = None
    return values


def weapon_file(R, wc, folder, weapon_files):
    """(_WB objects, GS_ objects, modifiers by selector, bindings by selector, ability branches) of a weapon folder."""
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
    return weapon_files[folder]


def selector_effects(R, files, selector, label, most_selectors=1):
    """{(file, object): effect} that one selector reaches in a weapon's _WB and GS_ files."""
    wb_objs, gs_objs, modifiers, bindings, _ = files
    found = {}

    def add(route, obj, owner):
        if obj is None:
            raise ValueError(f"{label}: an effect of {owner} is not in the capture")
        found[(route or owner, obj.get("$guid") or id(obj))] = obj

    for route, modifier in modifiers.get(selector, []):
        if len(modifier.get("Field_819acc98") or []) > most_selectors:
            continue
        source = wb_objs if route is None else R.load(route)[0]
        for effect in modifier.get("Field_9690d604") or []:
            er, eo = R.deref(effect, source)
            if eo and eo["$class"] == "Class_98c02a2b":            # laser or flashlight: its beams are one object further
                beam = R.deref(eo["Field_5c15b40c"], R.load(er)[0] if er else source)[1]
                eo = {**eo, "beams": [str((R.imp(beam[k]) or [None])[0]).lower() for k in ("Field_3ebc21d9", "Field_b2ec59f7")]}
            add(er or route, eo, "_WB")
    for binding in bindings.get(selector, []):
        gr, go = R.deref(binding["Field_2f0e5b83"], gs_objs)
        add(gr, go, "GS_")
    return found


def record_effects(R, wc, record, weapon_files, every_selector=False):
    """Every effect object the attachment record reaches, once per effect file object. every_selector: follow the
    selectors of the part's own files too, not only those of the shared modifier files."""
    files = weapon_file(R, wc, record.rsplit("/", 1)[0].lower() + "/", weapon_files)
    if record.lower() not in R.held:
        raise ValueError(f"{record}: not in the capture")
    root = R.load(record)[0][0]
    programs = {R.imp(p) for p in [root.get("Field_157a7d74"), *(x.get("Field_157a7d74") for x in root.get("Field_f6a09c90") or [])]} - {None}
    found = {}
    for program in programs:
        for branch, objs in files[4].get(program, []):
            for action in branch.get("Field_ffba60f0") or []:
                _, act = R.deref(action, objs)
                for unlock in (act or {}).get("Field_7e54e22c") or []:
                    selector = R.imp(unlock)
                    if selector and selector[0] and (every_selector or "/_weaponmodifiers/" in selector[0].lower()):
                        found.update(selector_effects(R, files, selector[1], record))
    return found


def values_of(effects, ladder, slot=None):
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
        elif kind == "Class_303a33cc":
            v["adsMoveSpeedTierShift"] -= o["Field_c427eabf"]
        elif kind == "Class_2fea847d" and (slot != "sight" or name.startswith("wme_")):   # camera sway is not shown
            v["weaponSwayMult"] *= o["Field_90fd0310"]
        elif kind == "Class_3e93759b":
            v["velMult"] *= o["Field_6a5c4efd"]
        elif kind == "Class_9705264b":
            v["reloadSpeedMult"] *= o["Field_348b8cd1"]
        elif kind == "Class_98c02a2b" and "lasersight" in o["beams"][0]:      # not the flashlight of a combo
            v["laserVisible"] = bool(v["laserVisible"]) or "lasersight" in o["beams"][1]
        elif kind == "Class_0045e7fa":
            v["worldSpotMult"] *= o["Field_6f8d5f40"]
            v["minimapSpotMult"] *= o["Field_d98b0371"]
    v["velTierMod"] = {ladder: -1, 1: 0, round(1 / ladder, 6): 1}.get(round(v["velMult"], 6), "unknown velocity step")
    return v


def site_value(entry, weapon, field, neutral):
    for holder in ("weaponOverrides", "frostyModifiers"):
        own = (entry.get(holder) or {}).get(weapon) or {}
        if field in own:
            return own[field]
    by_weapon = entry.get(field + "ByWeapon") or {}
    return by_weapon.get(weapon, entry.get(field, neutral))


# Where the site model reads a weapon's own value from (sim/applyAttachments.js, sim/loadout.js).
OWN = {"muzzle": "weaponOverrides", "ergo": "weaponOverrides", "grip": "frostyModifiers", "laser": "frostyModifiers"}
OWN_FIELD = {"barrel": {"hipSpreadTierMod", "adsRecoilTierMod", "hipRecoilTierMod"}, "sight": {"weaponSwayMult"}}
NO_SHARED = {("sight", "weaponSwayMult")}      # the site model reads only the weapon's own value


def shortest(value):
    """The shortest decimal that is the same 32-bit float, as the site stores the game's numbers."""
    if not isinstance(value, float):
        return value
    single = struct.unpack("<f", struct.pack("<f", value))[0]
    text = next(f"{single:.{n}g}" for n in range(6, 10) if struct.pack("<f", float(f"{single:.{n}g}")) == struct.pack("<f", single))
    return int(float(text)) if float(text).is_integer() else float(text)


def write_effects(entries, read, different, neutral, kept):
    """Write the values of `different` {(slot, id, field): weapons}. read: {(slot, id, field): {weapon: source}}.
    kept: the same shape, the site values of the weapons with a reviewed difference, which must not move.
    Returns the ones the site has no place for."""
    left = []
    for (slot, item, field), weapons in different.items():
        entry, sources = entries[slot][item], read[slot, item, field]
        shared, count = collections.Counter(shortest(v) for v in sources.values()).most_common(1)[0]
        if len(weapons) * 2 > len(sources) and count * 2 > len(sources) and not isinstance(shared, str) \
                and (slot, field) not in NO_SHARED:
            if shared is None:
                entry.pop(field, None)
            else:
                entry[field] = shared
        for weapon, source in {**sources, **kept.get((slot, item, field), {})}.items():
            if equal(site_value(entry, weapon, field, neutral[field]), source):
                continue
            if source is None or isinstance(source, str):
                left.append(f"{weapon} {slot} {item} {field}: source {source}")
            elif slot in OWN:
                own = entry.setdefault(OWN[slot], {}).setdefault(weapon, {})
                if equal(site_value({**entry, OWN[slot]: {}}, weapon, field, neutral[field]), source):
                    own.pop(field, None)   # the shared value is right again: no leftover of its own
                    if not own:
                        del entry[OWN[slot]][weapon]
                else:
                    own[field] = shortest(source)
            elif field in OWN_FIELD.get(slot, ()):
                entry.setdefault(field + "ByWeapon", {})[weapon] = shortest(source)
            else:
                left.append(f"{weapon} {slot} {item} {field}: the site holds one value for all weapons, wanted {source}")
    return left


def equal(a, b, tolerance=1e-5):
    if isinstance(a, (int, float)) and isinstance(b, (int, float)):
        return abs(a - b) <= tolerance
    return a == b


def check_tables(R, tables, write=False):
    """Differences between balance_tables.json and the shared array files. write: put the game's rows in `tables`."""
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
    different = [(name, a, b) for name, a, b in rows
                 if len(a) != len(b) or not all(equal(x, y, 1e-3 if max(b) > 10 else 1e-5) for x, y in zip(a, b))]
    problems = [f"{name}: site {a} source {b}" for name, a, b in different]
    for name, a, b in different if write else []:
        if name != "CONSOLE_RECOIL_MULT":
            # `a` is the site's own list; a cell that already agrees keeps its digits.
            tolerance = 1e-3 if max(b) > 10 else 1e-5
            a[:] = [shortest(y) if i >= len(a) or not equal(a[i], y, tolerance) else a[i] for i, y in enumerate(b)]
        elif equal(b[0], b[1]):
            tables[name] = shortest(b[0])
    return cells, problems


def cycle_rpm(wb_objs, override):
    """Shots per minute of a bolt-action weapon under a class's fire override: the arithmetic of a weapon's own rate in
    frosty-weapons.py (bolt time / bolt speed + delay + the single-fire interval). -1 keeps the weapon's own value."""
    logic = next(o for o in wb_objs if o["$class"] == "Class_35259f6b")["Field_f8822efa"]
    own = {**logic, **logic["Field_eebe0fd8"]}
    if logic["Field_16e6fa59"] != 1:
        raise ValueError("a fire override on a weapon that is not bolt-action")
    # Automatic and burst rates, two factors and a second delay: no class changes them, and the site would not read them.
    if [override[f"Field_{k}"] for k in ("14c4a054", "5bd8006c", "9e0fcbc7", "681db7bb", "19b2eed9")] != [-1, -1, 1, 1, -1]:
        raise ValueError("a fire override changes a value the site does not read")
    rate, delay, time, speed = (shortest(own[k] if override[k] == -1 else override[k]) for k in ("Field_be31b12d", "Field_caf2ace0", "Field_a1abbce8", "Field_1c57216a"))
    return 60.0 / (time / speed + delay + 60.0 / rate)


def soldier_effects(R, wc, weapon_types, folders, weapon_files, ladder):
    """({SOLDIER_EFFECTS key: values}, problems) from the weapon files."""
    neutral, problems = defaults(), []

    def numbers(key, found, wb_objs):
        """The site's fields for one weapon's effects under one selector."""
        for (route, _), o in found.items():
            if o["$class"] not in SOLDIER_READ and o["$class"] not in SOLDIER_NOT_SHOWN and o["$class"] not in ADS_TIME:
                raise ValueError(f"SOLDIER_EFFECTS {key}: effect {o['$class']} in {route} is not read")
        if key == "steadyAim":       # one GS_ effect per way of mounting; only one applies at a time
            states = [values_of({k: o}, ladder) for k, o in found.items() if o["$class"] == "Class_bb838ff6"]
            steps = {v[f"{aim}RecoilTierMod"] for v in states for aim, _ in AIM} or {0}
            if len(steps) != 1:
                raise ValueError(f"SOLDIER_EFFECTS {key}: recoil steps differ by state: {sorted(steps)}")
            # The variation steps are left out, as for the bipods (applyDeployedState in sim/applyAttachments.js).
            return {"mountedRecoilTierMod": steps.pop()}
        v = values_of(found, ladder)
        ads = {step for o in found.values() if o["$class"] in ADS_TIME for step in ADS_TIME[o["$class"]](o)} or {0}
        if len(ads) != 1:
            raise ValueError(f"SOLDIER_EFFECTS {key}: ADS steps differ: {sorted(ads)}")
        v["adsTimeTierMod"] = ads.pop()
        changed = {field: value for field, value in v.items() if value != neutral[field]}
        if set(changed) - set(TRAIT_FIELDS):
            raise ValueError(f"SOLDIER_EFFECTS {key}: the site model does not read {sorted(set(changed) - set(TRAIT_FIELDS))}")
        fields = {field: shortest(changed[field]) for field in TRAIT_FIELDS if field in changed}
        rpm = {cycle_rpm(wb_objs, o) for o in found.values() if o["$class"] == FIRE_OVERRIDE}
        if len(rpm) > 1:
            raise ValueError(f"SOLDIER_EFFECTS {key}: more than one fire override")
        return {**fields, **({"rpm": rpm.pop()} if rpm else {})}

    result = {}
    files = {weapon: weapon_file(R, wc, folders[weapon], weapon_files) for weapon in weapon_types}
    sway, rpm_by_weapon = {}, {}
    for weapon, (wb_objs, *_) in files.items():
        sway[weapon] = 1
        if SWAY_PENALTY in {route.lower() for route in R.imports(wb_objs)}:
            modifier = next(o for o in R.load(SWAY_PENALTY)[0] if "Field_9690d604" in o)
            if modifier.get("Field_819acc98"):
                problems.append("SOLDIER_EFFECTS sniperSwayPenalty: it now has a selector")
            effects = [R.deref(x, R.load(SWAY_PENALTY)[0])[1] for x in modifier["Field_9690d604"]]
            sway[weapon] = values_of({(SWAY_PENALTY, i): o for i, o in enumerate(effects)}, ladder)["weaponSwayMult"]
    rows = [("sniperSwayPenalty", "Sniper Rifle", sway, 1)]
    for key, (weapon_type, route) in SOLDIER.items():
        selector = R.load(route)[0][0]["$guid"].lower()
        try:
            values = {weapon: numbers(key, selector_effects(R, files[weapon], selector, f"{weapon} {key}", 2 if key == "steadyAim" else 1),
                                      files[weapon][0])
                      for weapon in weapon_types}
        except ValueError as error:
            problems.append(str(error))
            continue
        # Each rifle stores its own faster bolt, so the resulting rate is kept per weapon.
        own_rpm = {weapon: v.pop("rpm") for weapon, v in values.items() if "rpm" in v}
        if own_rpm and set(own_rpm) != {w for w, t in weapon_types.items() if t == weapon_type}:
            problems.append(f"SOLDIER_EFFECTS {key}: the fire override is not on every {weapon_type} and only there: {', '.join(sorted(own_rpm))}")
        rpm_by_weapon[key] = own_rpm
        rows.append((key, weapon_type, values, {}))
    for key, weapon_type, values, nothing in rows:
        own = [v for w, v in values.items() if weapon_type in (None, weapon_types[w])]
        odd = sorted(w for w, v in values.items() if v != (own[0] if weapon_type in (None, weapon_types[w]) else nothing))
        if odd:
            problems.append(f"SOLDIER_EFFECTS {key}: not the same on every {weapon_type or 'weapon'} and only there: {', '.join(odd)}")
        else:
            result[key] = shortest(own[0]) if key == "sniperSwayPenalty" else \
                {**own[0], **({"rpmByWeapon": rpm_by_weapon[key]} if rpm_by_weapon[key] else {})}
    return result, problems


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--raw", type=Path, action="append", required=True)
    ap.add_argument("--descriptors", type=Path, required=True)
    ap.add_argument("--catalog", type=Path, action="append", required=True)
    ap.add_argument("--site", type=Path, default=ROOT, help="folder holding data/ (default: this repository)")
    ap.add_argument("--overrides", type=Path, default=ROOT / "data-src/overrides-effects.json")
    mode = ap.add_mutually_exclusive_group(required=True)
    mode.add_argument("--check", action="store_true")
    mode.add_argument("--write", action="store_true")
    a = ap.parse_args()
    wc = load_module(ROOT / "scripts/frosty-attachment-wiring-check.py", "wiring")
    R = wc.Raw(a.raw, a.descriptors, a.catalog[0])
    for catalog in a.catalog[1:]:                        # the first catalog that lists a GUID decides it
        for row in json.loads(catalog.read_text(encoding="utf-8"))["assets"]:
            R.byguid.setdefault(str(row["guid"]).lower(), row["path"])
    paths = [a.site / "data/attachments.json", a.site / "data/balance_tables.json"]
    texts = [p.read_bytes().decode("utf-8") for p in paths]
    data, tables = map(json.loads, texts)
    identities = identity_rows(R.proper.values())

    problems, equal_count, weapon_files = [], collections.Counter(), {}
    entries = {slot: {e["id"]: e for e in data[catalog]} for slot, (catalog, _) in SLOTS.items()}
    for slot, (catalog, fields) in SLOTS.items():
        for entry in data[catalog]:
            own = {k for holder in ("weaponOverrides", "frostyModifiers") for o in (entry.get(holder) or {}).values()
                   if isinstance(o, dict) for k in o}
            by_weapon = {f"{field}ByWeapon" for field in OWN_FIELD.get(slot, ())}
            for key in sorted((set(entry) | own) - set(fields) - by_weapon - NOT_READ[slot]):
                problems.append(f"{slot} {entry['id']}: field {key} is neither compared nor listed in NOT_READ")
    neutral = defaults()
    overrides = {(o["weapon"], o["slot"], o["id"], o["field"]): o
                 for o in json.loads(a.overrides.read_text(encoding="utf-8"))["overrides"]}
    used, read, different, reviewed = set(), collections.defaultdict(dict), collections.defaultdict(set), collections.defaultdict(dict)
    unreadable = 0
    for row in identities:
        slot = row["slot"]
        if slot not in SLOTS or row["id"] == "none":
            continue
        for record in row["records"]:
            try:
                source = values_of(record_effects(R, wc, record, weapon_files, slot == "sight"), tables["VELOCITY_LADDER"], slot)
            except (KeyError, ValueError) as error:
                problems.append(f"{row['weapon']} {slot} {row['id']}: {error!r}")
                unreadable += 1
                continue
            for field in SLOTS[slot][1]:
                site = site_value(entries[slot][row["id"]], row["weapon"], field, neutral[field])
                key = (row["weapon"], slot, row["id"], field)
                if key in overrides:
                    used.add(key)
                    reviewed[slot, row["id"], field][row["weapon"]] = site
                    kept = overrides[key]
                    if equal(site, source[field]):
                        problems.append(f"REDUNDANT override {kept['overrideId']}")
                    elif not equal(source[field], kept["sourceValue"]) or not equal(site, kept["siteValue"]):
                        problems.append(f"STALE override {kept['overrideId']}: site {site} source {source[field]}")
                    continue
                read[slot, row["id"], field][row["weapon"]] = source[field]
                if equal(site, source[field]):
                    equal_count[slot] += 1
                else:
                    different[slot, row["id"], field].add(row["weapon"])
                    problems.append(f"{row['weapon']} {slot} {row['id']} {field}: site {site} source {source[field]} ({record.rsplit('/', 1)[-1]})")
    problems += [f"UNUSED override {o['overrideId']}" for key, o in overrides.items() if key not in used]
    cells, table_problems = check_tables(R, tables, a.write)
    problems += table_problems
    weapons = json.loads((a.site / "data/weapons.json").read_text(encoding="utf-8"))
    folders = {row["weapon"]: row["records"][0].rsplit("/", 1)[0].lower() + "/" for row in identities}
    soldier, unread = soldier_effects(R, wc, {w["id"]: w["cls"] for w in weapons}, folders, weapon_files, tables["VELOCITY_LADDER"])
    problems += unread
    held = tables.get("SOLDIER_EFFECTS") or {}
    for key, source in soldier.items():
        if held.get(key) != source:
            problems.append(f"SOLDIER_EFFECTS {key}: site {held.get(key)} source {source}")
    if a.write and soldier != held:
        tables["SOLDIER_EFFECTS"] = {**held, **soldier}
    for line in problems:
        print("DIFFERENT", line)
    print(f"equal values: {dict(equal_count)}; {cells} ladder cells and {len(soldier)} soldier class entries read; "
          f"{len(used)} reviewed differences; {len(problems)} problems")
    if not sum(equal_count.values()):
        sys.exit("nothing was compared")
    if not a.write:
        sys.exit(1 if problems else 0)
    if unreadable:
        sys.exit(f"nothing written: {unreadable} records could not be read")
    left = write_effects(entries, read, different, neutral, reviewed) + unread
    for line in left:
        print("LEFT", line)
    for path, text, value in zip(paths, texts, (data, tables)):
        new = json.dumps(value, ensure_ascii=False, indent=2) + "\n"
        if new != text.replace("\r\n", "\n"):
            path.write_text(new, encoding="utf-8", newline="\r\n" if "\r\n" in text else "\n")
            print("WROTE", path.name)
    # The other problems (an override to review, a field no rule reads) are for the check that follows.
    sys.exit(1 if left else 0)


if __name__ == "__main__":
    main()
