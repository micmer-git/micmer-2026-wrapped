#!/usr/bin/env python3
"""Rituals stage: climb passes and coffee stops -> data["rituals"] inside site/data.json.

Inputs (private, never published):
  --geo      privacy-trimmed geographic tracks (build_geo.py)
  --streams  time/altitude/latlng streams (fetch_streams_private.py)
  --sorsi    clone of micmer-git/sorsi (reads tools/uscite.json and public/forme.json)
Only aggregate counts, dates and times are written to data.json; no coordinates.
"""
import argparse, json, math, os, sys
from collections import Counter

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rituals import climb_passes, continues_to

MONTHS = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"]


def fmt_ms(sec):
    sec = int(round(sec))
    return f"{sec // 60}:{sec % 60:02d}"


def hav(a, b, c_, d):
    import math
    R = 6371000
    p1, p2 = math.radians(a), math.radians(c_)
    h = math.sin((p2 - p1) / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(math.radians(d - b) / 2) ** 2
    return 2 * R * math.asin(math.sqrt(h))


def pass_profile(stream, p, n=48, step=10.0):
    """Altitude profile of the final ascent of one climb pass.
    The pass (bottom -> top) is resampled every `step` metres along distance. From the top we walk
    back to the last point where the altitude was at or below (top altitude - gain), which is the
    foot of the final climb. The ascent is resampled to n points; 'asc' is metres above the foot,
    'ascLen' its length in metres. No coordinates are kept."""
    lat, lng, alt = stream["latlng"], stream["lng"], stream["altitude"]
    idx = [i for i in range(p["i0"], p["i1"] + 1) if lat[i] is not None and lng[i] is not None and alt[i] is not None]
    if len(idx) < 3:
        return None
    dist = [0.0]
    for a, b in zip(idx, idx[1:]):
        dist.append(dist[-1] + hav(lat[a], lng[a], lat[b], lng[b]))
    total = dist[-1]
    if total <= 0:
        return None
    m = max(n, int(total / step) + 1)
    fine, j = [], 0
    for k in range(m):
        target = k / (m - 1) * total
        while j < len(dist) - 2 and dist[j + 1] < target:
            j += 1
        seg = dist[j + 1] - dist[j]
        f = (target - dist[j]) / seg if seg > 0 else 0
        fine.append(alt[idx[j]] + f * (alt[idx[j + 1]] - alt[idx[j]]))
    # light smoothing (3-sample moving average)
    sm = [fine[0]] + [(fine[k - 1] + fine[k] + fine[k + 1]) / 3 for k in range(1, m - 1)] + [fine[-1]]
    top = sm[-1]
    gain = p.get("gain") or (top - min(sm))
    thr = top - 0.9 * gain
    k0 = 0
    for k in range(m - 1, -1, -1):
        if sm[k] <= thr:
            k0 = k
            break
    seg = sm[k0:]
    if len(seg) < 2:
        seg = sm[-2:]
        k0 = m - 2
    asc = []
    for k in range(n):
        x = (len(seg) - 1) * k / (n - 1)
        j0 = int(math.floor(x)); j1 = min(len(seg) - 1, j0 + 1); f = x - j0
        asc.append(seg[j0] + f * (seg[j1] - seg[j0]))
    b0 = asc[0]
    return {"len": int(round(total)), "ascLen": int(round(total * (m - 1 - k0) / (m - 1))),
            "asc": [int(round(v - b0)) for v in asc]}


def climb_summary(geo, streams, c, trim_m, types=("Run", "Ride")):
    rows = []
    for x in geo:
        if x["type"] not in types or x["id"] not in streams:
            continue
        for p in climb_passes(streams[x["id"]], c, trim_m):
            rows.append((x, p))
    by = Counter(x["type"] for x, _ in rows)
    acts = Counter()
    seen = set()
    for x, _ in rows:
        if x["id"] not in seen:
            seen.add(x["id"]); acts[x["type"]] += 1
    best = {}
    for t in ("Run", "Ride"):
        cand = sorted((p["sec"], x["date"]) for x, p in rows if x["type"] == t and p["sec"])
        if cand:
            best[t] = {"sec": cand[0][0], "time": fmt_ms(cand[0][0]), "date": cand[0][1]}
    gains = [p["gain"] for _, p in rows]
    out = {
        "passes": len(rows),
        "runs": by.get("Run", 0),
        "rides": by.get("Ride", 0),
        "activities": len(seen),
        "activitiesRun": acts.get("Run", 0),
        "activitiesRide": acts.get("Ride", 0),
        "first": min(x["date"] for x, _ in rows) if rows else None,
        "last": max(x["date"] for x, _ in rows) if rows else None,
        "best": best,
        "elevTotal": int(sum(gains)),
        "elevMedian": int(sorted(gains)[len(gains) // 2]) if gains else None,
        "months": [sum(1 for x, _ in rows if int(x["date"][5:7]) == m) for m in range(1, 13)],
    }
    plist = []
    for x, p in rows:
        pr = pass_profile(streams[x["id"]], p)
        e = {"d": x["date"], "t": x["type"], "gain": p["gain"], "sec": p["sec"]}
        if pr:
            e.update(pr)
        if c.get("continueTo") and continues_to(streams[x["id"]], p, c["continueTo"]["point"],
                                              c["continueTo"].get("tol", 300), c["continueTo"].get("minGain", 150)):
            e["cont"] = True
        plist.append(e)
    plist.sort(key=lambda e: e["d"])
    out["passList"] = plist
    if c.get("continueTo"):
        gp = [(x, p) for x, p in rows if continues_to(streams[x["id"]], p, c["continueTo"]["point"],
                                                     c["continueTo"].get("tol", 300), c["continueTo"].get("minGain", 150))]
        out["continued"] = {"passes": len(gp), "runs": sum(1 for x, _ in gp if x["type"] == "Run"),
                            "rides": sum(1 for x, _ in gp if x["type"] == "Ride"),
                            "activities": len({x["id"] for x, _ in gp}), "label": c["continueTo"].get("label", "")}
    return out


def sorsi_summary(repo, year):
    usc = json.load(open(os.path.join(repo, "tools", "uscite.json")))
    forme = json.load(open(os.path.join(repo, "public", "forme.json")))["forme"]
    ids = sorted(k for k in usc if k[1:5] == str(year))
    dates = sorted({k[1:9] for k in ids})
    published = sorted(f["data"] for f in forme if f.get("data", "").startswith(str(year)))
    # photos the extraction step rejected, as documented in the repo README
    sweets_only = sorted({k[1:9] for k in ids if "Lasagne" in (usc[k].get("nome") or "")})
    coffee_dates = [d for d in dates if d not in sweets_only]
    fmt = lambda d: f"{d[:4]}-{d[4:6]}-{d[6:]}"
    return {
        "place": "Sorsi e Bocconi",
        "photos": len(ids),
        "dates": len(dates),
        "coffeeStopDays": len(coffee_dates),
        "sweetsOnlyDays": len(sweets_only),
        "publishedCups": len(published),
        "first": fmt(dates[0]) if dates else None,
        "last": fmt(dates[-1]) if dates else None,
        "days": [{"date": fmt(d), "photos": sum(1 for k in ids if k[1:9] == d),
                  "kind": "sweets" if d in sweets_only else "coffee",
                  "published": fmt(d) in published} for d in dates],
        "cappuccinoField": False,
        "placesField": False,
        "source": "micmer-git/sorsi tools/uscite.json + public/forme.json",
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--config", required=True)
    ap.add_argument("--data", required=True)
    ap.add_argument("--geo", required=True)
    ap.add_argument("--streams", required=True)
    ap.add_argument("--sorsi")
    a = ap.parse_args()
    cfg = json.load(open(a.config))
    data = json.load(open(a.data))
    geo = json.load(open(a.geo))
    streams = json.load(open(a.streams))
    trim = cfg.get("privacyTrimMeters", 500)
    climbs = []
    for c in cfg.get("rituals", {}).get("climbs", []):
        s = climb_summary(geo, streams, c, trim)
        s["name"] = c["name"]
        s["sub"] = c.get("sub", "")
        climbs.append(s)
    rituals = {"climbs": climbs}
    if a.sorsi:
        rituals["sorsi"] = sorsi_summary(a.sorsi, cfg["year"])
    data["rituals"] = rituals
    json.dump(data, open(a.data, "w"), separators=(",", ":"), ensure_ascii=False)
    print(json.dumps(rituals, ensure_ascii=False)[:1500])


if __name__ == "__main__":
    main()
