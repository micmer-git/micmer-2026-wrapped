#!/usr/bin/env python3
"""Private helper: time/altitude/latlng streams for ritual climb detection. Never publish the output."""
import os, sys, json, base64, time, urllib.request, urllib.error
key = os.environ["INTERVALS_API_KEY"]
auth = "Basic " + base64.b64encode(("API_KEY:" + key).encode()).decode()
g = json.load(open(sys.argv[1]))
out = {}
for i, a in enumerate(g):
    u = f"https://intervals.icu/api/v1/activity/{a['id']}/streams.json?types=time,altitude,latlng"
    for attempt in range(5):
        try:
            req = urllib.request.Request(u, headers={"Authorization": auth, "User-Agent": "curl/8"})
            with urllib.request.urlopen(req, timeout=60) as r:
                d = json.load(r)
            out[a['id']] = {s['type']: s.get('data') for s in d}
            out[a['id']]['lng'] = next((s.get('data2') for s in d if s['type'] == 'latlng'), None)
            break
        except urllib.error.HTTPError as e:
            if e.code == 429 or e.code >= 500:
                time.sleep(1 + attempt); continue
            print('fail', a['id'], e.code, file=sys.stderr); break
        except Exception as e:
            time.sleep(1 + attempt)
    if i % 50 == 0:
        print(i, file=sys.stderr, flush=True)
json.dump(out, open(sys.argv[2], 'w'), separators=(',', ':'))
print('streams', len(out), file=sys.stderr)
