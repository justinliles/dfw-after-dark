"""Extract North Texas counties from the U.S. Census 2025 county 500k shapefile ZIP."""
import json, struct, sys, zipfile
from pathlib import Path

COUNTIES = set("Collin Cooke Dallas Denton Ellis Erath Grayson Hood Hunt Johnson Kaufman Navarro Palo_Pinto Parker Rockwall Somervell Tarrant Wise".split())
COUNTIES = {name.replace("_", " ") for name in COUNTIES}
with zipfile.ZipFile(sys.argv[1]) as archive:
    db = archive.read(next(n for n in archive.namelist() if n.endswith(".dbf")))
    shp = archive.read(next(n for n in archive.namelist() if n.endswith(".shp")))
count, first, size = struct.unpack_from("<IHH", db, 4)
fields = {}
position = 1
for i in range(32, first - 1, 32):
    name = db[i:i+11].split(b"\0")[0].decode()
    width = db[i+16]
    fields[name] = (position, position + width)
    position += width
def field(row, name):
    return row[slice(*fields[name])].decode().strip()
out = {}
p = 100
for i in range(count):
    _, length = struct.unpack_from(">II", shp, p)
    record = shp[p+8:p+8+length*2]
    p += 8+length*2
    row = db[first+i*size:first+(i+1)*size]
    name = field(row, "NAME")
    if field(row, "STATEFP") != "48" or name not in COUNTIES:
        continue
    shape, west, south, east, north, parts, points = struct.unpack_from("<i4d2i", record)
    assert shape == 5
    offsets = (*struct.unpack_from(f"<{parts}i", record, 44), points)
    coords = list(struct.iter_unpack("<2d", record[44+parts*4:]))
    out[name] = {
        "bounds": [round(v, 6) for v in (west, south, east, north)],
        "rings": [[[round(x, 6), round(y, 6)] for x,y in coords[a:b]] for a,b in zip(offsets, offsets[1:])]
    }
assert set(out) == COUNTIES
Path("data/north-texas-counties.json").write_text(json.dumps(dict(sorted(out.items())), separators=(",", ":"))+"\n")
