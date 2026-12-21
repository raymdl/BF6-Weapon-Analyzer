"""The newest dated file of a reviewed identity or report family in reference-data/provenance.

A new weapon, attachment or optic gets its row in a new dated copy of its family; every generator
finds that copy by itself, so adding one needs no script edit.
"""
import re
from pathlib import Path

PROVENANCE = Path(__file__).resolve().parents[1] / 'reference-data/provenance'


def newest(family):
    """The latest <family>-<yyyy-mm-dd>.json."""
    found = sorted(p for p in PROVENANCE.glob(f'{family}-*.json')
                   if re.fullmatch(re.escape(family) + r'-\d{4}-\d{2}-\d{2}\.json', p.name))
    if not found:
        raise SystemExit(f'no {family}-<date>.json in {PROVENANCE}')
    return found[-1]
