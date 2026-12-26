#!/usr/bin/env python3
"""Rituals stage: climb passes and coffee stops -> data["rituals"] inside site/data.json.

Inputs (private, never published):
  --geo      privacy-trimmed geographic tracks (build_geo.py)
  --streams  time/altitude/latlng streams (fetch_streams_private.py)
  --sorsi    clone of micmer-git/sorsi (reads tools/uscite.json and public/forme.json)
Only aggregate counts, dates and times are written to data.json; no coordinates.
"""
import argparse, json, os, sys
from collections import Counter

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from rituals import climb_passes, continues_to

MONTHS = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"]


def fmt_ms(sec):
    sec = int(round(sec))
    return f"{sec // 60}:{sec % 60:02d}"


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
