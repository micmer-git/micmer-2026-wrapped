#!/usr/bin/env python3
"""Ritual climbs: count ordered passes (bottom -> top) on privacy-trimmed GPS streams.

A pass is counted when the track comes within `tolBottom` m of the bottom point and later,
before coming back near the bottom, within `tolTop` m of the top point, AND the altitude
rises by at least `minGain` m between those two moments. Streams are trimmed by
privacyTrimMeters at both ends before detection, like every other track.
"""
import json, math

def hav(a, b, c, d):
    R = 6371000
    p1, p2 = math.radians(a), math.radians(c)
    h = math.sin((p2 - p1) / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(math.radians(d - b) / 2) ** 2
    return 2 * R * math.asin(math.sqrt(h))

def trimmed_indices(lat, lng, trim_m):
    idx = [i for i in range(len(lat)) if lat[i] is not None and lng[i] is not None]
    if len(idx) < 10:
        return []
    cum = [0.0]
    for k in range(1, len(idx)):
        a, b = idx[k - 1], idx[k]
        cum.append(cum[-1] + hav(lat[a], lng[a], lat[b], lng[b]))
    total = cum[-1]
    if total < 300:
        return []
    trim = trim_m if total >= 3 * trim_m else total * 0.25
    if total - 2 * trim < 200:
        return []
    return [idx[k] for k in range(len(idx)) if trim <= cum[k] <= total - trim]

def climb_passes(stream, climb, trim_m=500):
    lat, lng, alt, tim = stream.get("latlng"), stream.get("lng"), stream.get("altitude"), stream.get("time")
    if not lat or not lng:
        return []
    idx = trimmed_indices(lat, lng, trim_m)
    if not idx:
        return []
    b, t = climb["bottom"], climb["top"]
    tb, tt = climb.get("tolBottom", 300), climb.get("tolTop", 300)
    min_gain = climb.get("minGain", 0)
    passes = []
    start = None  # index of current bottom visit (closest point)
    start_d = None
    for i in idx:
        db = hav(b[0], b[1], lat[i], lng[i])
        dt = hav(t[0], t[1], lat[i], lng[i])
        if db < tb:
            if start is None or db < start_d:
                if start is None or True:
                    # keep closest point of this bottom visit; a new visit after leaving resets
                    if start is None:
                        start, start_d = i, db
                    elif db < start_d:
                        start, start_d = i, db
            continue
        if start is not None and dt < tt:
            a0, a1 = alt[start], alt[i]
            gain = (a1 - a0) if (a0 is not None and a1 is not None) else None
            if gain is not None and gain >= min_gain:
                passes.append({"i0": start, "i1": i, "gain": round(gain), "sec": (tim[i] - tim[start]) if tim else None,
                               "alt0": a0, "alt1": a1})
            start, start_d = None, None
            continue
    return passes

def continues_to(stream, p, point, tol, min_alt_gain=0):
    lat, lng, alt = stream["latlng"], stream["lng"], stream["altitude"]
    for i in range(p["i1"], len(lat)):
        if lat[i] is None or lng[i] is None:
            continue
        if hav(point[0], point[1], lat[i], lng[i]) < tol:
            if alt[i] is not None and p["alt1"] is not None and alt[i] - p["alt1"] >= min_alt_gain:
                return True
    return False
