"""Download real Rize, Turkey elevation (Mapzen Terrarium DEM) and satellite imagery (ESRI World Imagery)."""
import os
import urllib.request
import concurrent.futures

OUT_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "dem_cache")
os.makedirs(OUT_DIR, exist_ok=True)

ZOOM = 10
XS = range(625, 631)  # 625..630 inclusive (~39.73E .. 41.84E: Of -> Rize -> RZV -> Ardesen -> Hopa/Batumi)
YS = range(382, 386)  # 382..385 inclusive (~41.51N .. 40.45N: Black Sea -> Kackar Mountains)

HEADERS = {"User-Agent": "RizeAC130GameMapBuilder/1.0"}


def download(url, path):
    if os.path.exists(path) and os.path.getsize(path) > 500:
        return (path, "cached", os.path.getsize(path))
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=25) as resp:
        data = resp.read()
    with open(path, "wb") as f:
        f.write(data)
    return (path, "ok", len(data))


def main():
    jobs = []
    for x in XS:
        for y in YS:
            dem_url = f"https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{ZOOM}/{x}/{y}.png"
            dem_path = os.path.join(OUT_DIR, f"dem_{ZOOM}_{x}_{y}.png")
            sat_url = f"https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{ZOOM}/{y}/{x}"
            sat_path = os.path.join(OUT_DIR, f"sat_{ZOOM}_{x}_{y}.jpg")
            jobs.append((dem_url, dem_path))
            jobs.append((sat_url, sat_path))

    ok = 0
    errors = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as ex:
        futs = {ex.submit(download, u, p): (u, p) for u, p in jobs}
        for fut in concurrent.futures.as_completed(futs):
            u, p = futs[fut]
            try:
                path, status, sz = fut.result()
                ok += 1
            except Exception as e:
                errors.append((u, str(e)))

    print(f"Downloaded {ok}/{len(jobs)} tiles into {OUT_DIR}")
    if errors:
        for u, err in errors[:10]:
            print("ERR:", u, err)
        raise SystemExit(1)


if __name__ == "__main__":
    main()
