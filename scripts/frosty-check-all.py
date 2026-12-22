#!/usr/bin/env python3
"""Check the site data against a build's game files, or write what the generators own.

  python scripts/frosty-check-all.py --build <datamining>/builds/<build> --research <BF6 Frosty Research>
      [--write | --write-all] [--stamp] [--raw <extra capture raw folder> ...] [--out <folder for logs and reports>]

Without --write nothing but the logs is written. The checks read the build side by side; the ones that need
another check's output wait for it. Exits 0 only when every check exits 0 and every data section has a check or
a written reason for having none. A game update is "run this on the new build and review what it reports"
(docs/GAME_UPDATE_GUIDE.md).

--write runs the checks, then the writer of every step whose check failed, in STEPS order, then the checks
again; what still fails is written once more. The rosters (availability) have no writer: a difference there is a decision (a new choice, a removed
one) and is listed for one. Reviewed differences in data-src/overrides*.json are kept by the writers. Read
`git diff data` afterwards: it is the update's value changes. --write-all runs every writer, changed or not.

--stamp writes data/provenance/data-status.json: one row per data file section. The sections each
check compares come from that check script's COVERS list, and the sections no check reads from the
NOT_COVERED lists, each with its reason. A top-level key or an entry field no list names fails the run:
give it a check, or a reason in NOT_COVERED. A covered row whose checks (and
the checks they take input from) exited 0 gets verifiedThrough = the build of --build/BUILD.json,
verifiedClient and verifiedOn. Rows no check covers, and rows whose check failed, keep what they had
(an uncovered row is never stamped). With --write, a row whose writer ran gets generatedFrom = the build.
A stamp that would move any label to an older build is refused before the checks run.
"""
import argparse
import concurrent.futures
import datetime
import importlib.util
import json
import re
import subprocess
import sys
import tempfile
from pathlib import Path

from identity_files import PROVENANCE, newest

ROOT = Path(__file__).resolve().parent.parent
STATUS = ROOT / "data/provenance/data-status.json"
# Top-level keys that label or describe a file rather than hold its values.
LABEL_KEYS = {"$schema", "schemaVersion", "source", "_comment", "counts", "provenance", "generatedFrom", "generatedNote"}
RULE = ("generatedFrom: the build whose game files produced the values, recorded when frosty-check-all.py --write "
        "wrote them; null = no single build recorded (values integrated by hand across updates; per-value "
        "provenance applies, or the file's own generatedFrom where generatedNote says so). verifiedThrough: the "
        "latest build on which the row's check passed with zero unexplained differences, written only by "
        "frosty-check-all.py --stamp. A row with no check cannot be stamped and keeps verifiedThrough null.")


def version(build):
    try:
        return tuple(int(part) for part in build.split("."))
    except (AttributeError, ValueError):
        sys.exit(f"cannot order build label {build!r}")


def coverage(steps):
    """(file, section, fields, checks, reason) rows declared by the check scripts. A research script finds its own
    modules because main() has put its folder on the path."""
    rows = []
    for name, step in steps.items():
        if str(step.script).startswith("build-screenshot-import"):   # vendor files, made from the site data itself
            continue
        spec = importlib.util.spec_from_file_location(name.replace("-", "_"), ROOT / "scripts" / step.script)
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        rows += [(f, s, fields, (name,), None) for f, s, fields in module.COVERS]
        rows += [(f, s, fields, (), why) for f, s, fields, why in getattr(module, "NOT_COVERED", [])]
    return rows


def section_parts(section):
    name = section.split(" (")[0]
    return name.split("[")[0], name.count("[]")


def entries(value, depth):
    items = [value]
    for _ in range(depth):
        items = [v for item in items if isinstance(item, (dict, list))
                 for v in (item.values() if isinstance(item, dict) else item)]
    return [item for item in items if isinstance(item, dict)]


# Entry fields that hold a table of entries themselves: a choice or a weapon -> its values.
NESTED = ("mags", "frostyModifiers", "weaponOverrides")


def nested_fields(items, named):
    """The fields inside a NESTED table that no row names. Such an entry may also carry the fields of its parent;
    a check names its own as "mags[].x" or "mags (x, y)"."""
    found = set()
    for table in NESTED:
        inner = {x[len(table) + 3:].split(" (")[0] for x in named if x.startswith(table + "[].")}
        inner |= {y.strip() for x in named if x.startswith(table + " (") for y in x[len(table) + 2:-1].split(",")}
        if not inner:
            continue
        held = {k for e in items for v in (e.get(table) or {}).values() if isinstance(v, dict) for k in v}
        found |= {f"{table}[].{k}" for k in held - inner - {x.split(" (")[0] for x in named}}
    return found


def build_rows(declared):
    """Merge declared rows and add the sections no check names, file by file."""
    merged = {}
    for f, s, fields, checks, why in declared:
        row = merged.setdefault((f, s, checks, why), {"file": f, "section": s, "fields": [] if fields else None,
                                                      "checks": list(checks), "reason": why})
        if fields:
            row["fields"] += [x for x in fields if x not in row["fields"]]
    rows = list(merged.values())
    for path in sorted((ROOT / "data").glob("*.json")):
        f = f"data/{path.name}"
        doc = json.loads(path.read_text(encoding="utf-8"))
        own = [r for r in rows if r["file"] == f]
        if any(r["section"] == "whole file" for r in own):
            continue
        keys = [""] if isinstance(doc, list) else [k for k in doc if k not in LABEL_KEYS]
        for key in keys:
            named = [r for r in own if section_parts(r["section"])[0] == key]
            if not named:
                rows.append({"file": f, "section": key, "fields": None, "checks": [], "reason": None})
                continue
            for section in dict.fromkeys(r["section"] for r in named if r["fields"]):
                if any(r["section"] == section.split("[")[0] and r["fields"] is None for r in named):
                    continue
                classified = {x.split(" (")[0] for r in named if r["section"] == section for x in r["fields"]}
                items = entries(doc if key == "" else doc[key], section_parts(section)[1])
                rest = sorted({k for e in items for k in e} - classified - {"id"}
                              | nested_fields(items, [x for r in named if r["section"] == section for x in r["fields"]]))
                if rest:
                    rows.append({"file": f, "section": section + " other fields", "fields": rest,
                                 "checks": [], "reason": None})
    return sorted(rows, key=lambda r: r["file"])


def row_key(row):
    """Identity of a row across stamps: a covered row by its checks, a declared uncovered row by its
    fields, a computed one (whole key, other fields) by its section alone."""
    if row["checks"]:
        return row["file"], row["section"], tuple(row["checks"])
    if row.get("fields") is None or row["section"].endswith(" other fields"):
        return row["file"], row["section"]
    return row["file"], row["section"], tuple(row["fields"])


def dump(status):
    rows = ",\n".join("    " + json.dumps(r, ensure_ascii=False) for r in status["sections"])
    head = {k: v for k, v in status.items() if k != "sections"}
    text = json.dumps(head, indent=2, ensure_ascii=False)
    return text[:-2] + ',\n  "sections": [\n' + rows + "\n  ]\n}\n"


def unexplained(steps):
    """The data sections with neither a check nor a written reason."""
    return [f"{r['file']} {r['section']} {', '.join(r['fields'] or [])}".strip()
            for r in build_rows(coverage(steps)) if not r["checks"] and not r["reason"]]


def stamp(steps, codes, build_doc, wrote, unread):
    build = build_doc["build"]
    client = (build_doc.get("clients") or [{}])[-1]
    today = datetime.date.today().isoformat()
    old = json.loads(STATUS.read_text(encoding="utf-8")) if STATUS.exists() else {}
    previous = {row_key(r): r for r in old.get("sections", [])}
    passed = {n for n, s in steps.items() if codes[n] == 0 and all(codes[i] == 0 for i in s.needs)}
    rows = []
    for row in build_rows(coverage(steps)):
        before = previous.pop(row_key(row), {})
        row = {**row, "generatedFrom": before.get("generatedFrom"), "generatedNote": before.get("generatedNote"),
               "verifiedThrough": before.get("verifiedThrough"), "verifiedClient": before.get("verifiedClient"),
               "verifiedOn": before.get("verifiedOn")}
        if not row["checks"]:
            row["reason"] = row["reason"] or "UNCHECKED: no check and no written reason"
        else:
            del row["reason"]
            if all(c in passed for c in row["checks"]):
                row.update(verifiedThrough=build, verifiedClient=client.get("label", build), verifiedOn=today)
                if set(row["checks"]) <= wrote:
                    row["generatedFrom"] = build
                    row["generatedNote"] = None
        if row["fields"] is None:
            del row["fields"]
        rows.append({k: v for k, v in row.items() if v is not None or k in ("generatedFrom", "verifiedThrough")})
    for key in previous:
        print(f"dropped row no check or data key now declares: {key[0]} {key[1]}")
    status = {"schemaVersion": 1, "generatedBy": "scripts/frosty-check-all.py --stamp", "rule": RULE,
              "lastStamp": {"build": build, "client": client.get("label", build),
                            "exeSha256": client.get("exeSha256"), "on": today,
                            "passed": [n for n in steps if n in passed],
                            "failed": [n for n in steps if n not in passed]},
              "allChecksPassed": old.get("allChecksPassed")}
    if len(passed) == len(steps) and not unread:
        status["allChecksPassed"] = {"build": build, "client": client.get("label", build), "verifiedOn": today}
        # The page footer repeats this record; validate-data.mjs fails CI when the two differ.
        page = ROOT / "index.html"
        d = datetime.date.today()
        month = "JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC".split()[d.month - 1]
        with open(page, encoding="utf-8", newline="") as f:
            text = f.read()
        new = re.sub(r'(id="footer-data-status">)[^<]*',
                     lambda m: f"{m.group(1)}Frosty v{build} (reviewed {d.day:02d} {month} {d.year})",
                     text, count=1)
        if new != text:
            with open(page, "w", encoding="utf-8", newline="") as f:
                f.write(new)
            print("footer-data-status in index.html updated: update the header date in the same commit")
    status["sections"] = rows
    STATUS.write_text(dump(status), encoding="utf-8", newline="\n")
    print(f"stamped {sum(r.get('verifiedOn') == today and r['checks'] != [] for r in rows)} of {len(rows)} sections "
          f"through {build}: {STATUS.relative_to(ROOT)}")


def refuse_backwards(build):
    if not STATUS.exists():
        return
    old = json.loads(STATUS.read_text(encoding="utf-8"))
    labels = [r.get("verifiedThrough") for r in old.get("sections", [])]
    labels += [(old.get("allChecksPassed") or {}).get("build"), (old.get("lastStamp") or {}).get("build")]
    newer = sorted({b for b in labels if b and version(b) > version(build)}, key=version)
    if newer:
        sys.exit(f"refused: {STATUS.relative_to(ROOT)} already holds build {newer[-1]}, newer than {build}")


class Step:
    """One generator script: its arguments, the steps whose output it reads, and how it writes site data.

    write: extra arguments for writing (None = it only checks). after: steps that must be written again once
    this one has written, because they fill fields it resets."""

    def __init__(self, script, args, needs=(), write=None, after=()):
        self.script, self.args, self.needs, self.write, self.after = script, args, needs, write, after


def build_steps(build, research, raw, strings, out):
    """Every step, in writing order. The files are looked up again on each call: writing adds a dated one."""
    t, om, av, cp = (str(out / n) for n in ("tooltips.json", "optic-mapping.json", "availability.json", "compatibility.json"))
    optics = str(newest("frosty-individual-optics"))
    optics_out = str(PROVENANCE / f"frosty-individual-optics-{datetime.date.today().isoformat()}.json")
    return {
        "availability": Step("frosty-availability.py", [*raw, *strings, "--report-out", av]),
        "compatibility": Step("frosty-attachment-compatibility.py", [*raw, "--report-out", cp], write=[], after=["tooltips", "individual-optics", "importer-data"]),
        # After compatibility: a new weapon has no grip, laser or light text until its slots are written.
        "tooltips": Step("frosty-attachment-tooltips.py", ["Common/Hardware/Weapons", t, *raw, *strings, "--optic-mapping-json", om],
                         write=["--names-out", "data/attachment-names.json"]),
        "individual-optics": Step("frosty-individual-optics.py",
                                  ["--optic-mapping", om, "--compatibility", cp, "--availability", av],
                                  needs=("tooltips", "availability", "compatibility"),
                                  write=["--report-out", optics_out], after=["optic-tooltips", "point-costs"]),
        "optic-tooltips": Step("optic-tooltips.py", ["--tooltips", t, "--mapping", om, "--individual", optics],
                               needs=("tooltips", "individual-optics"), write=["--out", "data/attachment-tooltips.json"]),
        "point-costs": Step("frosty-point-costs.py", raw, write=[]),
        # Before handling: a grip's deployed values create the per-weapon entry that handling completes.
        "catalog-values": Step("frosty-catalog-values.py", raw, write=["--write"]),
        "effects": Step("frosty-attachment-effects.py", raw, write=["--write"], after=["handling"]),
        "handling": Step("frosty-attachment-handling.py", raw, write=[]),
        "barrel-ads": Step("frosty-barrel-ads.py", raw, write=[]),
        "weapons": Step("frosty-weapons.py", [*raw, *strings], write=["--write"]),
        "ammo": Step("frosty-ammo.py", raw, write=["--write", "--lifetimes-out", "data/projectile-lifetimes.json"]),
        "material-grids": Step(research / "scripts/frosty-material-grid-read.py", ["--build", str(build), "--site", str(ROOT)],
                               write=["--write"]),
        # The screenshot importer's lookup files, made from the site data the steps above wrote.
        "importer-data": Step("build-screenshot-import-data.mjs", ["--research", str(research)], write=[], after=["importer-icons"]),
        "importer-icons": Step("build-screenshot-import-icons.py", ["--build", str(build), "--research", str(research)], write=[]),
    }


def run_step(name, step, out, extra, tag=""):
    log = out / f"{name}{tag}.log"
    with open(log, "w", encoding="utf-8") as fh:
        runner = "node" if str(step.script).endswith(".mjs") else sys.executable
        code = subprocess.run([runner, str(ROOT / "scripts" / step.script), *step.args, *extra],
                              cwd=ROOT, stdout=fh, stderr=subprocess.STDOUT).returncode
    return code, log


def check(steps, out, jobs):
    """Run every check, each as soon as the checks it reads from are done. Returns {step: exit code}."""
    codes, waiting, running = {}, dict(steps), {}
    with concurrent.futures.ThreadPoolExecutor(max_workers=jobs) as pool:
        while waiting or running:
            for name in [n for n, s in waiting.items() if all(i in codes for i in s.needs)]:
                running[pool.submit(run_step, name, waiting.pop(name), out, ["--check"])] = name
            for done in concurrent.futures.wait(running, return_when=concurrent.futures.FIRST_COMPLETED).done:
                name = running.pop(done)
                codes[name], log = done.result()
                print(f"{'ok  ' if codes[name] == 0 else 'FAIL'} {name:18} exit {codes[name]}  {log}", flush=True)
    return codes


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--build", required=True, type=Path)
    ap.add_argument("--research", required=True, type=Path)
    ap.add_argument("--raw", action="append", default=[], type=Path)
    ap.add_argument("--out", type=Path)
    ap.add_argument("--jobs", type=int, default=6, help="checks run side by side (each holds a build in memory)")
    ap.add_argument("--write", action="store_true", help="write the data of every step whose check failed, then check again")
    ap.add_argument("--write-all", action="store_true", help="run every writer, then check again")
    ap.add_argument("--stamp", action="store_true",
                    help="write verifiedThrough to data/provenance/data-status.json for the sections whose check passed")
    args = ap.parse_args()

    build_doc = None
    if args.stamp:
        build_doc = json.loads((args.build / "BUILD.json").read_text(encoding="utf-8"))
        version(build_doc["build"])
        refuse_backwards(build_doc["build"])
    # The build's capture folders and catalogs in the one reading order every update script uses
    # (buildpaths.py in the research repository), a later folder replacing an earlier one.
    spec = importlib.util.spec_from_file_location("buildpaths", args.research / "scripts" / "buildpaths.py")
    buildpaths = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(buildpaths)
    sys.path.insert(1, str((args.research / "scripts").resolve()))
    raw = []
    for folder in [*buildpaths.raw_roots(args.build), *args.raw]:
        if not folder.exists():
            sys.exit(f"missing: {folder}")
        raw += ["--raw", str(folder)]
    raw += ["--descriptors", str(buildpaths.descriptors(args.build))]
    catalogs = buildpaths.catalogs(args.build)
    if args.build / "capture/collection/asset-catalog.json" not in catalogs:
        sys.exit(f"missing: {args.build / 'capture/collection/asset-catalog.json'}")
    for catalog in catalogs:
        raw += ["--catalog", str(catalog)]
    strings = ["--strings", str(buildpaths.strings(args.build))]
    out = args.out or Path(tempfile.mkdtemp(prefix="frosty-check-all-"))
    out.mkdir(parents=True, exist_ok=True)

    steps = build_steps(args.build.resolve(), args.research.resolve(), raw, strings, out)
    codes, wrote = check(steps, out, args.jobs), set()
    if args.write_all or (args.write and any(codes.values())):
        # One at a time and in order: several steps own parts of the same file.
        due, tag = {n for n in steps if args.write_all or codes[n]}, "-write"
        while due:
            for name in steps:
                steps = build_steps(args.build.resolve(), args.research.resolve(), raw, strings, out)
                if name not in due or steps[name].write is None:
                    continue
                code, log = run_step(name, steps[name], out, steps[name].write, tag=tag)
                print(f"{'wrote' if code == 0 else 'NOT ALL WRITTEN'} {name:18} exit {code}  {log}", flush=True)
                if code == 0:
                    wrote.add(name)
                due.update(steps[name].after)   # also after exit 1: a writer that leaves a decision has written the rest
            steps = build_steps(args.build.resolve(), args.research.resolve(), raw, strings, out)
            codes = check(steps, out, args.jobs)
            # Steps read what later steps write (a new weapon's accessory rules need its sights), so what still
            # fails is written once more.
            due, tag = {n for n in steps if codes[n] and steps[n].write is not None and tag == "-write"}, "-write-2"
        for name in (n for n, c in codes.items() if c and steps[n].write is None):
            print(f"{name}: no writer; each difference in its log is a decision (site data by hand, or a reviewed override)")
    failed = [n for n in steps if codes[n]]
    unread = unexplained(steps)
    for section in unread:
        print(f"UNCHECKED {section}: no check compares it and no NOT_COVERED list gives a reason")
    print("all checks pass" if not failed else "failed: " + ", ".join(failed))
    if args.stamp:
        stamp(steps, codes, build_doc, wrote, unread)
    sys.exit(1 if failed or unread else 0)


if __name__ == "__main__":
    main()
