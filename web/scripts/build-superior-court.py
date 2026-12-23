#!/usr/bin/env python3
"""
Build public/districts/superior-court.json: Mecklenburg Superior Court
districts (26A to 26H) for on-device lookup.

NCSBE publishes no current Superior Court map, so this joins two of its files:
  - precinct shapes: ShapeFiles/Precinct/SBE_PRECINCTS_<date>.zip
  - the Superior Court district of each precinct: data/ncvoter60.zip
Both are on https://s3.amazonaws.com/dl.ncsbe.gov.

The voter file holds personal records. Only the precinct, voter status and
Superior Court columns are read, only counts are kept, and nothing about a
voter is written.

Usage: build-superior-court.py <precincts.shp> <ncvoter60.zip>
"""
from __future__ import annotations

import collections
import csv
import io
import json
import re
import sys
import zipfile
from pathlib import Path

import shapefile
import shapely
from pyproj import Transformer
from shapely.geometry import mapping, shape
from shapely.ops import transform, unary_union
from shapely.validation import make_valid

OUT = Path(__file__).resolve().parents[1] / "public" / "districts" / "superior-court.json"
MECKLENBURG = 60
# NAD83 NC State Plane, US survey feet -> WGS84
TO_WGS84 = Transformer.from_crs("EPSG:2264", "EPSG:4326", always_xy=True)


def precinct_districts(voter_zip: str) -> dict[str, str]:
    counts: dict[str, collections.Counter] = collections.defaultdict(collections.Counter)
    with zipfile.ZipFile(voter_zip) as z:
        with z.open(z.namelist()[0]) as raw:
            for row in csv.DictReader(io.TextIOWrapper(raw, encoding="latin-1"), delimiter="\t"):
                district = row["super_court_abbrv"].strip()
                if row["voter_status_desc"].strip() in ("ACTIVE", "INACTIVE") and district:
                    counts[row["precinct_abbrv"].strip()][district] += 1
    out = {}
    for precinct, c in counts.items():
        (top, n), total = c.most_common(1)[0], sum(c.values())
        if n < total:
            print(f"  precinct {precinct} is split {dict(c)}; using {top}")
        if n / total < 0.99:
            raise SystemExit(f"precinct {precinct} is split; it needs a real boundary")
        out[precinct] = top
    return out


def main() -> None:
    shp, voters = sys.argv[1:3]
    district_of = precinct_districts(voters)
    reader = shapefile.Reader(shp)
    fields = [f[0] for f in reader.fields[1:]]
    parts: dict[str, list] = collections.defaultdict(list)
    seen = set()
    for sr in reader.shapeRecords():
        p = dict(zip(fields, sr.record))
        if p["county_id"] != MECKLENBURG:
            continue
        seen.add(p["prec_id"])
        parts[district_of[p["prec_id"]]].append(make_valid(shape(sr.shape.__geo_interface__)))
    if seen != set(district_of):
        raise SystemExit(f"precincts differ between files: {sorted(seen ^ set(district_of))}")

    ids = sorted(parts)
    # Simplify as one coverage, in feet, so neighbors keep the same border.
    merged = [unary_union([shapely.set_precision(g, 0.1) for g in parts[d]]) for d in ids]
    merged = list(shapely.coverage_simplify(merged, 40))
    features = []
    for d, geom in zip(ids, merged):
        gj = json.loads(json.dumps(mapping(transform(TO_WGS84.transform, geom))))
        text = re.sub(r"-?\d+\.\d+", lambda m: f"{float(m[0]):.5f}", json.dumps(gj))
        features.append(
            {
                "type": "Feature",
                "properties": {"id": d, "kind": "superiorCourt", "label": f"Superior Court District {d}"},
                "geometry": json.loads(text),
            }
        )
    OUT.write_text(json.dumps({"type": "FeatureCollection", "features": features}, separators=(",", ":")), encoding="utf-8")
    print(f"wrote {OUT.name} {OUT.stat().st_size} bytes, {len(features)} districts: {', '.join(ids)}")


if __name__ == "__main__":
    main()
