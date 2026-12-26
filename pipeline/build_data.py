#!/usr/bin/env python3
"""Data stage: activities -> site/data.json (privacy-trimmed, normalised tracks + stats).

Inputs (see config.example.json):
  * --processed FILE : activities already processed by fetch (list with privacy-trimmed pts), or
  * --activities FILE: Intervals.icu activity list JSON (maps are fetched with the API key), or
  * --athlete ID     : fetch the year's activities from Intervals.icu (API key from $INTERVALS_API_KEY).
The API key is only read from the environment and never written anywhere.
"""
import argparse, base64, datetime as dt, json, math, os, sys, time, urllib.request
from collections import defaultdict

def jround(x):
    return int(math.floor(x + 0.5))


SPORT_GROUP = {"OpenWaterSwim": "Swim"}


def excluded(a, prefixes):
    ids = [str(a.get(k) or "") for k in ("id", "external_id", "strava_id")]
    return any(s.startswith(p) for s in ids for p in prefixes)


def keep(a, prefixes):
    if excluded(a, prefixes):
        return False
    if not a.get("type") or a.get("type") == "Unknown":
        return False
    return (a.get("distance") or 0) > 0 or (a.get("moving_time") or 0) > 0


def haversine(lat1, lon1, lat2, lon2):
    R = 6371000
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dlat = p2 - p1
    dlon = math.radians(lon2 - lon1)
    h = math.sin(dlat / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dlon / 2) ** 2
    return 2 * R * math.atan2(math.sqrt(h), math.sqrt(1 - h))


def process_latlngs(latlngs, trim_m=500, N=96):
    pts = [p for p in latlngs if isinstance(p, (list, tuple)) and len(p) >= 2 and p[0] is not None and p[1] is not None]
    if len(pts) < 10:
        return None
    cum = [0.0]
    for i in range(1, len(pts)):
        cum.append(cum[-1] + haversine(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1]))
    total = cum[-1]
    if total < 300:
        return None
    trim = trim_m if total >= 3 * trim_m else total * 0.25
    if total - 2 * trim < 200:
        return None
    trimmed = [pts[i] for i in range(len(pts)) if trim <= cum[i] <= total - trim]
    if len(trimmed) < 6:
        return None
    c_lat = sum(p[0] for p in trimmed) / len(trimmed)
    c_lng = sum(p[1] for p in trimmed) / len(trimmed)
    coslat = math.cos(math.radians(c_lat))
    xy = [((lo - c_lng) * coslat, -(la - c_lat)) for la, lo in trimmed]
    arc = [0.0]
    for i in range(1, len(xy)):
        arc.append(arc[-1] + math.hypot(xy[i][0] - xy[i - 1][0], xy[i][1] - xy[i - 1][1]))
    if arc[-1] == 0:
        return None
    res, j = [], 0
    for k in range(N):
        target = k / (N - 1) * arc[-1]
        while j < len(arc) - 2 and arc[j + 1] < target:
            j += 1
        seg = arc[j + 1] - arc[j]
        t = (target - arc[j]) / seg if seg > 0 else 0
        res.append((xy[j][0] + t * (xy[j + 1][0] - xy[j][0]), xy[j][1] + t * (xy[j + 1][1] - xy[j][1])))
    xs = [p[0] for p in res]; ys = [p[1] for p in res]
    cx, cy = (min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2
    scale = max(max(xs) - min(xs), max(ys) - min(ys)) / 2 or 1
    out = []
    for x, y in res:
        out += [round((x - cx) / scale * 1000), round((y - cy) / scale * 1000)]
    return out


def start_minute(a):
    s = a.get("start") or ""
    try:
        return int(s[11:13]) * 60 + int(s[14:16])
    except Exception:
        return None


def visuals(cfg, acts):
    """Per-day, per-activity and per-month series for the v4 visualizations (no coordinates)."""
    year = cfg["year"]
    d0 = dt.date(year, 1, 1)
    ndays = (dt.date(year + 1, 1, 1) - d0).days
    days = [{"km": 0.0, "sec": 0, "elev": 0, "n": 0, "types": {}} for _ in range(ndays)]
    for a in acts:
        i = (dt.date.fromisoformat(a["date"]) - d0).days
        if not 0 <= i < ndays:
            continue
        d = days[i]
        d["km"] += a["km"]; d["sec"] += a["sec"]; d["elev"] += a["elev"]; d["n"] += 1
        g = SPORT_GROUP.get(a["type"], a["type"])
        d["types"][g] = d["types"].get(g, 0) + 1
    cal = []
    cum_elev = 0
    for i, d in enumerate(days):
        cum_elev += d["elev"]
        cal.append({"d": (d0 + dt.timedelta(days=i)).isoformat(), "km": round(d["km"], 1), "sec": d["sec"],
                    "elev": round(d["elev"]), "cumElev": round(cum_elev), "n": d["n"],
                    "types": d["types"]})
    clock = [{"d": a["date"], "t": SPORT_GROUP.get(a["type"], a["type"]), "s": start_minute(a),
              "km": round(a["km"], 1)} for a in acts if start_minute(a) is not None]
    groups = []
    for a in acts:
        g = SPORT_GROUP.get(a["type"], a["type"])
        if g not in groups:
            groups.append(g)
    ms = []
    for m in range(1, 13):
        row = {g: 0.0 for g in groups}
        for a in acts:
            if int(a["date"][5:7]) == m:
                row[SPORT_GROUP.get(a["type"], a["type"])] += a["km"]
        ms.append({"m": m, "km": {g: round(v, 1) for g, v in row.items()}})
    everest = cfg.get("everestMeters", 8848.86)
    return {"calendar": cal, "clock": clock, "monthSports": ms,
            "everest": {"meters": everest, "times": round(sum(a["elev"] for a in acts) / everest, 1)}}


class Intervals:
    def __init__(self):
        key = os.environ.get("INTERVALS_API_KEY")
        if not key:
            sys.exit("INTERVALS_API_KEY is not set")
        self.auth = "Basic " + base64.b64encode(("API_KEY:" + key).encode()).decode()

    def get(self, url):
        for attempt in range(5):
            req = urllib.request.Request(url, headers={"Authorization": self.auth})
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


def from_intervals(athlete, year, prefixes, trim_m):
    api = Intervals()
    raw = api.get(f"https://intervals.icu/api/v1/athlete/{athlete}/activities?oldest={year}-01-01&newest={year}-12-31")
    if not isinstance(raw, list):
        sys.exit("could not fetch activities")
    return process_raw(raw, prefixes, trim_m)


def process_raw(raw, prefixes, trim_m):
    api = Intervals()
    kept = sorted([a for a in raw if keep(a, prefixes)], key=lambda a: a.get("start_date_local") or "")
    out = []
    for a in kept:
        pts = None
        if "latlng" in (a.get("stream_types") or []):
            m = api.get(f"https://intervals.icu/api/v1/activity/{a['id']}/map")
            if m and isinstance(m.get("latlngs"), list):
                pts = process_latlngs(m["latlngs"], trim_m)
        out.append({
            "id": a.get("id"), "strava_id": a.get("strava_id"),
            "date": (a.get("start_date_local") or "")[:10], "start": a.get("start_date_local") or "",
            "type": a.get("type"), "name": a.get("name") or "",
            "km": round((a.get("distance") or 0) / 1000, 2), "sec": round(a.get("moving_time") or 0),
            "elev": round(a.get("total_elevation_gain") or 0), "pts": pts,
        })
    return out


def fmt_hms(sec):
    sec = int(round(sec))
    return f"{sec // 3600}:{sec % 3600 // 60:02d}:{sec % 60:02d}"


def build(cfg, acts, base_dir):
    year = cfg["year"]
    acts = [a for a in acts if a["date"].startswith(str(year))]
    acts.sort(key=lambda a: a["start"])
    totals = {
        "activities": len(acts),
        "gpsTracks": sum(1 for a in acts if a.get("pts")),
        "activeDays": len({a["date"] for a in acts}),
        "km": round(sum(a["km"] for a in acts)),
        "hours": round(sum(a["sec"] for a in acts) / 3600),
        "elev": round(sum(a["elev"] for a in acts)),
    }
    sports = defaultdict(lambda: {"count": 0, "km": 0.0, "sec": 0, "elev": 0.0})
    for a in acts:
        s = sports[SPORT_GROUP.get(a["type"], a["type"])]
        s["count"] += 1; s["km"] += a["km"]; s["sec"] += a["sec"]; s["elev"] += a["elev"]
    sports_l = [{"sport": k, "count": v["count"], "km": round(v["km"]), "hours": round(v["sec"] / 3600, 1), "elev": round(v["elev"])}
                for k, v in sports.items()]
    sports_l.sort(key=lambda s: (-s["km"], -s["count"]))

    months = []
    for m in range(1, 13):
        sel = [a for a in acts if int(a["date"][5:7]) == m]
        months.append({"m": m, "km": round(sum(a["km"] for a in sel)), "n": len(sel),
                       "hours": round(sum(a["sec"] for a in sel) / 3600, 1)})

    # longest streak of consecutive active days
    days = sorted({dt.date.fromisoformat(a["date"]) for a in acts})
    best, cur, start, best_start = 1, 1, days[0], days[0]
    for i in range(1, len(days)):
        if (days[i] - days[i - 1]).days == 1:
            cur += 1
            if cur > best:
                best, best_start = cur, start
        else:
            cur, start = 1, days[i]
    streak = {"days": best, "start": best_start.isoformat(), "end": (best_start + dt.timedelta(days=best - 1)).isoformat()}

    # journey items: GPS tracks only, cumulative counters over all activities
    items, ck, ch, cn = [], 0.0, 0.0, 0
    hls = list(cfg.get("highlights", []))
    used = set()
    for a in acts:
        ck += a["km"]; ch += a["sec"]; cn += 1
        if not a.get("pts"):
            continue
        k = None
        for hi, h in enumerate(hls):
            if hi in used:
                continue
            if h["date"] == a["date"] and (not h.get("type") or h["type"] == a["type"]):
                used.add(hi)
                k = {"i": len(used), "title": h["title"], "place": h.get("place", ""), "img": h.get("photo")}
                break
        items.append({"d": a["date"], "t": a["type"], "n": a.get("name") or "", "s": start_minute(a), "km": jround(a["km"] * 10) / 10, "sec": a["sec"], "el": a["elev"],
                      "cKm": jround(ck), "cHr": jround(ch / 3600), "cN": cn, "p": a["pts"], "k": k})
    # renumber highlights in chronological order
    n = 0
    for it in items:
        if it["k"]:
            n += 1; it["k"]["i"] = n
    missing = [h["title"] for hi, h in enumerate(hls) if hi not in used]
    if missing:
        print("WARNING highlights not matched to a GPS track:", missing, file=sys.stderr)

    def find(date, typ=None):
        for a in acts:
            if a["date"] == date and (typ is None or a["type"] == typ):
                return a
        return None

    moments = []
    for m in cfg.get("moments", []) or []:
        a = find(m["date"], m.get("type"))
        if not a:
            print("WARNING moment not found:", m, file=sys.stderr); continue
        moments.append({"kind": m.get("kind", "ride"), "date": a["date"], "type": a["type"], "label": m["label"],
                        "note": m.get("note", ""), "km": round(a["km"], 1), "sec": a["sec"],
                        "time": m.get("time") or fmt_hms(a["sec"]), "elev": a["elev"]})
    if not moments:
        marathons = [a for a in acts if a["type"] == "Run" and 42.0 <= a["km"] <= 43.2]
        for a in sorted(marathons, key=lambda a: a["sec"])[:3]:
            moments.append({"kind": "marathon", "date": a["date"], "type": "Run", "label": a["name"], "note": "",
                            "km": round(a["km"], 1), "sec": a["sec"], "time": fmt_hms(a["sec"]), "elev": a["elev"]})
        rides = sorted([a for a in acts if a["type"] == "Ride"], key=lambda a: -a["km"])[:3]
        for a in rides:
            moments.append({"kind": "ride", "date": a["date"], "type": "Ride", "label": a["name"], "note": "",
                            "km": round(a["km"], 1), "sec": a["sec"], "time": fmt_hms(a["sec"]), "elev": a["elev"]})

    def rec(label, a, value):
        return {"label": label, "date": a["date"], "type": a["type"], "km": round(a["km"], 1), "sec": a["sec"],
                "time": fmt_hms(a["sec"]), "elev": a["elev"], "value": value}
    records = []
    rides = [a for a in acts if a["type"] == "Ride"]
    runs = [a for a in acts if a["type"] == "Run"]
    if rides:
        a = max(rides, key=lambda a: a["km"]); records.append(rec("Longest ride", a, f"{a['km']:.0f} km"))
    if acts:
        a = max(acts, key=lambda a: a["elev"]); records.append(rec("Most climbing", a, f"{a['elev']:,} m"))
    if runs:
        a = max(runs, key=lambda a: a["km"]); records.append(rec("Longest run", a, f"{a['km']:.1f} km"))
    big_month = max(months, key=lambda m: m["km"])

    name = cfg["name"]
    km_s = f"{totals['km']:,}"
    medal = {
        "rimTop": f"{name.upper()} · {year}",
        "rimBottom": f"{km_s} KM · {totals['hours']:,} HOURS · {totals['activities']:,} ACTIVITIES",
        "pill": cfg.get("pill", f"Year in motion {year}").upper(),
        "cardTitle": f"{name} · {year}",
        "cardStats": [{"value": km_s, "label": "kilometres"}, {"value": f"{totals['hours']:,}", "label": "hours"},
                      {"value": f"{totals['elev']:,}", "label": "metres climbed"}],
        "footer": cfg.get("footer", "made from my Strava/Intervals data"),
        "metal": cfg.get("medal", {}).get("metal", "gold"),
        "tracks": totals["gpsTracks"],
    }
    dates = [a["date"] for a in acts]
    return {
        "year": year, "handle": cfg.get("handle", ""), "name": name, "pill": cfg.get("pill", f"Year in motion {year}"),
        "footer": cfg.get("footer", "made from my Strava/Intervals data"),
        "dateRange": {"start": dates[0], "end": dates[-1]},
        "totals": totals, "sports": sports_l, "months": months, "streak": streak,
        "bigMonth": big_month, "records": records, "moments": moments, "items": items, "medal": medal,
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--config", required=True)
    ap.add_argument("--processed")
    ap.add_argument("--activities")
    ap.add_argument("--athlete")
    ap.add_argument("--out", required=True)
    a = ap.parse_args()
    cfg = json.load(open(a.config))
    base = os.path.dirname(os.path.abspath(a.config))
    prefixes = cfg.get("exclude", {}).get("activityIdPrefixes", [])
    trim = cfg.get("privacyTrimMeters", 500)
    if a.processed:
        acts = json.load(open(a.processed))
        acts = [x for x in acts if not excluded(x, prefixes)]
    elif a.activities:
        acts = process_raw(json.load(open(a.activities)), prefixes, trim)
    elif a.athlete:
        acts = from_intervals(a.athlete, cfg["year"], prefixes, trim)
    else:
        src = cfg.get("source", {})
        if src.get("processed"):
            acts = json.load(open(os.path.join(base, src["processed"])))
            acts = [x for x in acts if not excluded(x, prefixes)]
        elif src.get("raw"):
            acts = process_raw(json.load(open(os.path.join(base, src["raw"]))), prefixes, trim)
        else:
            sys.exit("no activity source")
    data = build(cfg, acts, base)
    kept = [a for a in acts if a["date"].startswith(str(cfg["year"]))]
    data["viz"] = visuals(cfg, sorted(kept, key=lambda a: a["start"]))
    os.makedirs(os.path.dirname(os.path.abspath(a.out)), exist_ok=True)
    with open(a.out, "w") as f:
        json.dump(data, f, separators=(",", ":"), ensure_ascii=False)
    print("data.json:", data["totals"], "highlights:", sum(1 for it in data["items"] if it["k"]), "moments:", len(data["moments"]))


if __name__ == "__main__":
    main()
