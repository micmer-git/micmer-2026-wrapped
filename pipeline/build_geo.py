#!/usr/bin/env python3
"""Private geo stage for the medal map: privacy-trimmed GPS tracks in real geographic position.

Writes a JSON list of {id, date, type, pts: [[lat, lng], ...]} where each track has had
privacyTrimMeters cut from its start and end (same rule as the journey tracks).
The file is private input for medal.py and must never be copied into the published site.
Sources: Intervals.icu activity maps (--athlete, key from $INTERVALS_API_KEY) or a local
Strava export folder (--strava-export DIR, matched by Strava activity id).
"""
import argparse, base64, csv, gzip, json, math, os, sys, time, urllib.request, urllib.error
import xml.etree.ElementTree as ET

def haversine(a, b):
    R = 6371000
    p1, p2 = math.radians(a[0]), math.radians(b[0])
    dlat = p2 - p1
    dlon = math.radians(b[1] - a[1])
    h = math.sin(dlat / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dlon / 2) ** 2
    return 2 * R * math.atan2(math.sqrt(h), math.sqrt(1 - h))

def trim_track(pts, trim_m):
    pts = [p for p in pts if p and p[0] is not None and p[1] is not None]
    if len(pts) < 10:
        return None
    cum = [0.0]
    for i in range(1, len(pts)):
        cum.append(cum[-1] + haversine(pts[i - 1], pts[i]))
    total = cum[-1]
    if total < 300:
        return None
    trim = trim_m if total >= 3 * trim_m else total * 0.25
    if total - 2 * trim < 200:
        return None
    out = [pts[i] for i in range(len(pts)) if trim <= cum[i] <= total - trim]
    if len(out) < 6:
        return None
    # drop points closer than 8 m to keep the file small, keep endpoints
    res = [out[0]]
    for p in out[1:-1]:
        if haversine(res[-1], p) >= 8:
            res.append(p)
    res.append(out[-1])
    return [[round(p[0], 5), round(p[1], 5)] for p in res]

class Intervals:
    def __init__(self):
        key = os.environ.get("INTERVALS_API_KEY")
        if not key:
            sys.exit("INTERVALS_API_KEY is not set")
        self.auth = "Basic " + base64.b64encode(("API_KEY:" + key).encode()).decode()
    def get(self, url):
        for attempt in range(5):
            req = urllib.request.Request(url, headers={"Authorization": self.auth, "User-Agent": "curl/8"})
            try:
                with urllib.request.urlopen(req, timeout=60) as r:
                    return json.load(r)
            except urllib.error.HTTPError as e:
                if e.code == 429 or e.code >= 500:
                    time.sleep(0.8 * (attempt + 1)); continue
                return None
            except Exception:
                time.sleep(0.8 * (attempt + 1))
        return None

def excluded(a, prefixes):
    ids = [str(a.get(k) or "") for k in ("id", "external_id", "strava_id")]
    return any(s.startswith(p) for s in ids for p in prefixes)

def keep(a, prefixes):
    if excluded(a, prefixes) or not a.get("type") or a.get("type") == "Unknown":
        return False
    return (a.get("distance") or 0) > 0 or (a.get("moving_time") or 0) > 0

def from_intervals(athlete, year, prefixes, trim_m):
    api = Intervals()
    raw = api.get(f"https://intervals.icu/api/v1/athlete/{athlete}/activities?oldest={year}-01-01&newest={year}-12-31")
    if not isinstance(raw, list):
        sys.exit("could not fetch activities")
    kept = sorted([a for a in raw if keep(a, prefixes)], key=lambda a: a.get("start_date_local") or "")
    out, fail = [], 0
    for a in kept:
        if "latlng" not in (a.get("stream_types") or []):
            continue
        m = api.get(f"https://intervals.icu/api/v1/activity/{a['id']}/map")
        pts = trim_track(m["latlngs"], trim_m) if m and isinstance(m.get("latlngs"), list) else None
        if not pts:
            fail += 1
            continue
        out.append({"id": a["id"], "date": (a.get("start_date_local") or "")[:10], "type": a.get("type"), "pts": pts})
    print(f"geo tracks: {len(out)} (skipped {fail})", file=sys.stderr)
    return out

def read_fit(path):
    import fitdecode
    pts = []
    op = gzip.open if path.endswith(".gz") else open
    with op(path, "rb") as fh, fitdecode.FitReader(fh) as fr:
        for frame in fr:
            if isinstance(frame, fitdecode.FitDataMessage) and frame.name == "record":
                la, lo = frame.get_value("position_lat", fallback=None), frame.get_value("position_long", fallback=None)
                if la is not None and lo is not None:
                    pts.append([la * 180 / 2**31, lo * 180 / 2**31])
    return pts

def read_gpx(path):
    op = gzip.open if path.endswith(".gz") else open
    with op(path, "rb") as fh:
        root = ET.parse(fh).getroot()
    return [[float(p.get("lat")), float(p.get("lon"))] for p in root.iter() if p.tag.endswith("trkpt")]

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--config", required=True)
    ap.add_argument("--athlete")
    ap.add_argument("--out", required=True)
    a = ap.parse_args()
    cfg = json.load(open(a.config))
    prefixes = cfg.get("exclude", {}).get("activityIdPrefixes", [])
    trim = cfg.get("privacyTrimMeters", 500)
    if not a.athlete:
        sys.exit("--athlete is required")
    out = from_intervals(a.athlete, cfg["year"], prefixes, trim)
    json.dump(out, open(a.out, "w"), separators=(",", ":"))

if __name__ == "__main__":
    main()
