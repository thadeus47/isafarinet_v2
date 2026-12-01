"""Bake the Kenya terrain and imagery the page renders.

Sources (all open):
  elevation  Mapzen / AWS Terrain Tiles, terrarium encoding (SRTM, GMTED, ETOPO1 ...)
  imagery    Sentinel-2 cloudless 2016 by EOX IT Services GmbH, CC BY 4.0
  border     Natural Earth 1:50m admin-0, public domain

Everything is resampled from Web Mercator tiles onto a plain lat/lon grid, so
the page can place any point with lon/lat arithmetic alone.

Run:  python3 scripts/terrain/build_data.py   (cache in scripts/terrain/cache, output in public/terrain)
      python3 scripts/terrain/build_data.py --detail   (only re-plan the detail patches, after places change)
"""
import io, json, math, os, struct, sys, time, urllib.request
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
CACHE = os.path.join(ROOT, "scripts", "terrain", "cache")
OUT = os.path.join(ROOT, "public", "terrain")
os.makedirs(CACHE, exist_ok=True)
os.makedirs(OUT, exist_ok=True)

DEM_URL = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"
S2_URL = "https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg"
NE_URL = "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_admin_0_countries.geojson"

# The country frame. Every coordinate on the page is relative to this box.
BBOX = dict(w=33.6, e=42.2, s=-5.2, n=5.4)
# The southern corridor every launch region sits in, imaged one zoom sharper.
CORRIDOR = dict(w=34.4, e=40.2, s=-4.9, n=0.7)

REGIONS = [
    # id, centre lat, lon, half-size in degrees
    ("coast",    -4.17, 39.58, 0.34),
    ("tsavo",    -3.36, 38.48, 0.36),
    ("nairobi",  -1.33, 36.83, 0.30),
    ("mtkenya",  -0.10, 37.20, 0.34),
    ("naivasha", -0.80, 36.40, 0.32),
    ("mara",     -1.45, 35.08, 0.34),
]
# Where each pin stands, for the elevation readout.
POINTS = {
    "coast":    ("Diani Beach", -4.316, 39.586),
    "tsavo":    ("Voi", -3.396, 38.556),
    "nairobi":  ("Nairobi National Park", -1.373, 36.858),
    "mtkenya":  ("Nanyuki", 0.006, 37.073),
    "naivasha": ("Lake Naivasha, south shore", -0.833, 36.352),
    "mara":     ("Maasai Mara, Talek", -1.444, 35.211),
}


def fetch(url, path):
    if os.path.exists(path) and os.path.getsize(path) > 0:
        return path
    for attempt in range(4):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "safarinet-terrain-bake/1.0"})
            with urllib.request.urlopen(req, timeout=40) as r:
                data = r.read()
            with open(path, "wb") as f:
                f.write(data)
            return path
        except Exception as e:  # network hiccup: back off and retry
            if attempt == 3:
                raise
            time.sleep(1.5 * (attempt + 1))


def lon2x(lon, z):
    return (lon + 180.0) / 360.0 * (2 ** z)


def lat2y(lat, z):
    r = math.radians(lat)
    return (1 - math.log(math.tan(r) + 1 / math.cos(r)) / math.pi) / 2 * (2 ** z)


def mosaic(kind, z, box):
    """Stitch the tiles covering box. Returns (array, x0, y0) in tile units."""
    x0, x1 = int(math.floor(lon2x(box["w"], z))), int(math.floor(lon2x(box["e"], z)))
    y0, y1 = int(math.floor(lat2y(box["n"], z))), int(math.floor(lat2y(box["s"], z)))
    nx, ny = x1 - x0 + 1, y1 - y0 + 1
    chans = 3
    canvas = np.zeros((ny * 256, nx * 256, chans), np.uint8)
    d = os.path.join(CACHE, f"{kind}{z}")
    os.makedirs(d, exist_ok=True)
    total = nx * ny
    for j in range(ny):
        for i in range(nx):
            x, y = x0 + i, y0 + j
            url = (DEM_URL if kind == "dem" else S2_URL).format(z=z, x=x, y=y)
            p = fetch(url, os.path.join(d, f"{x}_{y}.{'png' if kind == 'dem' else 'jpg'}"))
            im = Image.open(p).convert("RGB")
            canvas[j * 256:(j + 1) * 256, i * 256:(i + 1) * 256] = np.asarray(im)
        sys.stdout.write(f"\r  {kind} z{z}: {(j + 1) * nx}/{total} tiles")
        sys.stdout.flush()
    print()
    return canvas, x0, y0


def sample_grid(img, x0, y0, z, box, W, H):
    """Bilinear-resample a mercator mosaic onto a regular lat/lon grid W x H.
    Grid cell centres run from the box's NW corner to its SE corner inclusive."""
    lons = np.linspace(box["w"], box["e"], W)
    lats = np.linspace(box["n"], box["s"], H)
    px = (np.array([lon2x(l, z) for l in lons]) - x0) * 256 - 0.5
    py = (np.array([lat2y(l, z) for l in lats]) - y0) * 256 - 0.5
    img = img.astype(np.float32)
    ix0 = np.clip(np.floor(px).astype(int), 0, img.shape[1] - 2)
    iy0 = np.clip(np.floor(py).astype(int), 0, img.shape[0] - 2)
    fx = np.clip(px - ix0, 0, 1)[None, :, None]
    fy = np.clip(py - iy0, 0, 1)[:, None, None]
    a = img[iy0][:, ix0]
    b = img[iy0][:, ix0 + 1]
    c = img[iy0 + 1][:, ix0]
    d = img[iy0 + 1][:, ix0 + 1]
    return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy


def terrarium(rgb):
    return rgb[..., 0] * 256.0 + rgb[..., 1] + rgb[..., 2] / 256.0 - 32768.0


def dem_grid(z, box, W, H):
    m, x0, y0 = mosaic("dem", z, box)
    # Decode BEFORE resampling: interpolating encoded bytes across a G wrap is garbage.
    h = terrarium(m.astype(np.float32))[..., None]
    lons = np.linspace(box["w"], box["e"], W)
    lats = np.linspace(box["n"], box["s"], H)
    px = (np.array([lon2x(l, z) for l in lons]) - x0) * 256 - 0.5
    py = (np.array([lat2y(l, z) for l in lats]) - y0) * 256 - 0.5
    ix0 = np.clip(np.floor(px).astype(int), 0, h.shape[1] - 2)
    iy0 = np.clip(np.floor(py).astype(int), 0, h.shape[0] - 2)
    fx = np.clip(px - ix0, 0, 1)[None, :]
    fy = np.clip(py - iy0, 0, 1)[:, None]
    h = h[..., 0]
    a, b = h[iy0][:, ix0], h[iy0][:, ix0 + 1]
    c, d = h[iy0 + 1][:, ix0], h[iy0 + 1][:, ix0 + 1]
    return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy


def save_heights(h, name):
    h = np.clip(np.round(h), -500, 6000).astype("<i2")
    with open(os.path.join(OUT, name), "wb") as f:
        f.write(h.tobytes())


def save_jpg(arr, name, q=82):
    Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8)).save(
        os.path.join(OUT, name), quality=q, optimize=True, progressive=True)


def kenya_rings():
    p = fetch(NE_URL, os.path.join(CACHE, "ne_50m_admin_0_countries.geojson"))
    with open(p) as f:
        gj = json.load(f)
    for feat in gj["features"]:
        pr = feat["properties"]
        if pr.get("ADM0_A3") == "KEN" or pr.get("ISO_A3") == "KEN":
            g = feat["geometry"]
            polys = g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]]
            return [poly[0] for poly in polys]
    raise SystemExit("Kenya not found in Natural Earth file")


def main():
    meta = {"bbox": BBOX, "corridor": CORRIDOR, "regions": {}, "sources": {
        "elevation": "Terrain Tiles (Mapzen / AWS Open Data): SRTM, GMTED2010, ETOPO1 and others",
        "imagery": "Sentinel-2 cloudless 2016 by EOX IT Services GmbH (contains modified Copernicus Sentinel data 2016), CC BY 4.0",
        "border": "Natural Earth 1:50m, public domain",
    }}

    # ---- country heightfield --------------------------------------------
    W = 640
    H = int(round(W * (BBOX["n"] - BBOX["s"]) / (BBOX["e"] - BBOX["w"])))
    print(f"country grid {W}x{H}")
    hc = dem_grid(8, BBOX, W, H)
    save_heights(hc, "country-h.bin")
    meta["country"] = {"w": W, "h": H}

    # ---- country imagery (whole frame, z8) -------------------------------
    s2, x0, y0 = mosaic("s2", 8, BBOX)
    CW = 1600
    CH = int(round(CW * (BBOX["n"] - BBOX["s"]) / (BBOX["e"] - BBOX["w"])))
    col = sample_grid(s2, x0, y0, 8, BBOX, CW, CH)
    save_jpg(col, "country-c.jpg", 80)
    meta["country"]["tex"] = [CW, CH]

    # ---- Kenya mask --------------------------------------------------------
    MW, MH = 800, int(round(800 * CH / CW))
    mask = Image.new("L", (MW, MH), 0)
    dr = ImageDraw.Draw(mask)
    for ring in kenya_rings():
        pts = [((lon - BBOX["w"]) / (BBOX["e"] - BBOX["w"]) * (MW - 1),
                (BBOX["n"] - lat) / (BBOX["n"] - BBOX["s"]) * (MH - 1)) for lon, lat in ring]
        dr.polygon(pts, fill=255)
    # Border line drawn separately so the page can ink it.
    edge = Image.new("L", (MW, MH), 0)
    de = ImageDraw.Draw(edge)
    for ring in kenya_rings():
        pts = [((lon - BBOX["w"]) / (BBOX["e"] - BBOX["w"]) * (MW - 1),
                (BBOX["n"] - lat) / (BBOX["n"] - BBOX["s"]) * (MH - 1)) for lon, lat in ring]
        de.line(pts + [pts[0]], fill=255, width=1)
    soft = mask.filter(ImageFilter.GaussianBlur(2.2))
    rgb = Image.merge("RGB", (soft, edge.filter(ImageFilter.GaussianBlur(0.6)), Image.new("L", (MW, MH), 0)))
    rgb.save(os.path.join(OUT, "kenya-mask.png"), optimize=True)
    # Ring for the page, simplified a little.
    rings = kenya_rings()
    meta["border"] = [[[round(a, 3), round(b, 3)] for a, b in r[::2]] for r in rings if len(r) > 20]

    # ---- corridor imagery (z9) --------------------------------------------
    s2c, cx0, cy0 = mosaic("s2", 9, CORRIDOR)
    KW = 2048
    KH = int(round(KW * (CORRIDOR["n"] - CORRIDOR["s"]) / (CORRIDOR["e"] - CORRIDOR["w"])))
    save_jpg(sample_grid(s2c, cx0, cy0, 9, CORRIDOR, KW, KH), "corridor-c.jpg", 78)
    meta["corridorTex"] = [KW, KH]

    # ---- regions (z11) ------------------------------------------------------
    for rid, lat, lon, hs in REGIONS:
        box = dict(w=lon - hs, e=lon + hs, s=lat - hs, n=lat + hs)
        print(f"region {rid}")
        G = 352
        hr = dem_grid(11, box, G, G)
        save_heights(hr, f"r-{rid}-h.bin")
        s2r, rx0, ry0 = mosaic("s2", 12, box)
        save_jpg(sample_grid(s2r, rx0, ry0, 12, box, 1280, 1280), f"r-{rid}-c.jpg", 80)
        name, plat, plon = POINTS[rid]
        # Elevation at the pin, read from the z11 grid.
        gx = (plon - box["w"]) / (box["e"] - box["w"]) * (G - 1)
        gy = (box["n"] - plat) / (box["n"] - box["s"]) * (G - 1)
        ix, iy = int(gx), int(gy)
        fx, fy = gx - ix, gy - iy
        e = (hr[iy, ix] * (1 - fx) + hr[iy, ix + 1] * fx) * (1 - fy) + (hr[iy + 1, ix] * (1 - fx) + hr[iy + 1, ix + 1] * fx) * fy
        meta["regions"][rid] = {"box": box, "grid": G, "tex": 1280,
                                "pin": {"name": name, "lat": plat, "lon": plon, "elev": int(round(float(e)))},
                                "maxElev": int(round(float(hr.max()))), "minElev": int(round(float(hr.min())))}
        print(f"  pin {name}: {meta['regions'][rid]['pin']['elev']} m, patch range {meta['regions'][rid]['minElev']}..{meta['regions'][rid]['maxElev']} m")

    detail(meta)
    with open(os.path.join(OUT, "meta.json"), "w") as f:
        json.dump(meta, f, separators=(",", ":"))
    print("done")


# ---- detail patches -------------------------------------------------------
# The explore map flies to every hub and destination. Places the six launch
# regions miss get their own z12 patch, loaded by the page only when needed.
PLACES = os.path.join(ROOT, "lib", "catalog", "places.ts")
DETAIL_MARGIN = 0.10   # listings sit up to ~11 km out, and the view needs room around them
DETAIL_REACH = 0.30    # places this close to a seed share its patch


def catalog_points():
    import re
    with open(PLACES) as f:
        src = f.read()
    pat = re.compile(r'(?:id|slug): "([^"]+)"[^\n]*?lat: (-?[\d.]+), lon: (-?[\d.]+)')
    return [(k, float(la), float(lo)) for k, la, lo in pat.findall(src)]


def covered(lat, lon, boxes, m):
    return any(b["w"] + m <= lon <= b["e"] - m and b["s"] + m <= lat <= b["n"] - m for b in boxes)


def plan_detail(boxes):
    todo = sorted({(la, lo, k) for k, la, lo in catalog_points() if not covered(la, lo, boxes, DETAIL_MARGIN)})
    plans = []
    while todo:
        la0, lo0, k0 = todo[0]
        grp = [p for p in todo if abs(p[0] - la0) <= DETAIL_REACH and abs(p[1] - lo0) <= DETAIL_REACH]
        s, n = min(p[0] for p in grp), max(p[0] for p in grp)
        w, e = min(p[1] for p in grp), max(p[1] for p in grp)
        hs = max((n - s) / 2, (e - w) / 2) + DETAIL_MARGIN + 0.04
        hs = round(max(hs, 0.22), 3)
        lat, lon = round((s + n) / 2, 3), round((w + e) / 2, 3)
        box = dict(w=lon - hs, e=lon + hs, s=lat - hs, n=lat + hs)
        plans.append((k0, box))
        boxes = boxes + [box]
        todo = [p for p in todo if not covered(p[0], p[1], boxes, DETAIL_MARGIN)]
    return plans


def detail(meta):
    boxes = [r["box"] for r in meta["regions"].values()]
    meta["detail"] = []
    for did, box in plan_detail(boxes):
        hs = (box["e"] - box["w"]) / 2
        # Close to native z12 resolution, capped where phones still upload it comfortably.
        tex = min(2048, int(math.ceil(2 * hs * 256 * 2 ** 12 / 360 / 256)) * 256)
        G = 352
        print(f"detail {did}: {box['s']:.2f}..{box['n']:.2f} S, {box['w']:.2f}..{box['e']:.2f} E, tex {tex}")
        save_heights(dem_grid(11, box, G, G), f"d-{did}-h.bin")
        s2d, dx0, dy0 = mosaic("s2", 12, box)
        save_jpg(sample_grid(s2d, dx0, dy0, 12, box, tex, tex), f"d-{did}-c.jpg", 80)
        meta["detail"].append({"id": did, "box": box, "grid": G, "tex": tex})


def detail_only():
    """Re-plan and re-bake only the detail patches, leaving everything else as built."""
    p = os.path.join(OUT, "meta.json")
    with open(p) as f:
        meta = json.load(f)
    for old in meta.get("detail", []):
        for suffix in ("h.bin", "c.jpg"):
            q = os.path.join(OUT, f"d-{old['id']}-{suffix}")
            if os.path.exists(q):
                os.remove(q)
    detail(meta)
    with open(p, "w") as f:
        json.dump(meta, f, separators=(",", ":"))
    print("done")


if __name__ == "__main__":
    detail_only() if "--detail" in sys.argv else main()
