# Year in motion: build pipeline

A mobile recap page (full-screen cards), a medal with every GPS track of the year overlaid as a luminous heatmap, a final screen where the key tracks morph one into the next, and seven 9:16 Story MP4s.
Data and rendering are separate:

| Stage | Script | Output |
|---|---|---|
| Data | `build_data.py` | `site/data.json` (privacy-trimmed, normalised tracks + all stats) |
| Medal | `medal.py` | `site/medal.png` (2160 px heatmap), `site/medal-share.jpg` (1080x1920), `site/medal-web.png` |
| Stories | `render_stories.js` | `site/story-1.mp4` ... `site/story-7.mp4` |
| All | `build.py` | runs the stages above, copies highlight photos, zips the stories |

## Run it

```bash
# from already processed tracks (Michele's 2026 data)
python3 pipeline/build.py --config pipeline/config.micmer.json --processed data/processed_tracks.json

# from an Intervals.icu activities list saved as JSON
python3 pipeline/build.py --config pipeline/config.other.json --activities activities.json --photos ./photos-src

# straight from Intervals.icu (the key is read from the environment only, never written)
INTERVALS_API_KEY=... python3 pipeline/build.py --config pipeline/config.other.json --athlete i12345 --photos ./photos-src
```

Options: `--site DIR` (output folder, default `site/`), `--skip-stories`, `--stories 3 5` (render only some stories).

Needs Python 3 with Pillow, Node 20+, Google Chrome and ffmpeg.

## Another person

1. Copy `config.micmer.json` to `config.<name>.json` and edit:
   - `name`, `handle`, `year`, `pill`
   - `privacyTrimMeters` (500 m by default: start and end of every track are cut)
   - `exclude.activityIdPrefixes` and `exclude.photoIdPrefixes`
   - `highlights`: the days that slow down, each with `date`, `type`, `title`, `place` and `photo` (path inside the site) or `photoFile` (a file in `--photos`, resized automatically)
   - `moments`: optional marathons and big rides for the "Top moments" screen; `time` can hold an official finish time. If omitted, marathons and the longest rides are picked from the data.
   - `medal.metal`: `gold` or `silver`
2. Run `build.py` with that config.
3. Publish the `site/` folder (static files only).

## Rules kept by the pipeline

- Every number on the page, the medal and the stories comes from `data.json`, which is computed from the activities.
- Tracks are trimmed by `privacyTrimMeters` at both ends before they are stored or drawn.
- Excluded activity and photo ids never enter the output.
- The medal is deterministic: the same `data.json` gives the same PNG, byte for byte.
- No API key or secret is written to any file.

## v3.1 additions

- Medal: all tracks are drawn in one square, each with the same per-track normalisation as the GPS journey screen. The cumulative overlay is engraved into a square plate in the gold disc; overlaps are cut deeper and glow hotter.
- Rituals (story 6 and the rituals screen): `build_geo.py` saves privacy-trimmed geographic tracks, `fetch_streams_private.py` saves time/altitude/longitude streams, and `build_rituals.py` counts ordered climb passes and reads the Sorsi e Bocconi archive. These private files stay outside `site/`.

```bash
python3 pipeline/build_geo.py --config pipeline/config.micmer.json --athlete 0 --out data/geo_tracks_private.json
python3 pipeline/fetch_streams_private.py data/geo_tracks_private.json data/streams_private.json
python3 pipeline/build.py --config pipeline/config.micmer.json --processed data/processed_tracks.json \
  --geo data/geo_tracks_private.json --streams data/streams_private.json --sorsi ../sorsi
```

Climb rules live in `config.<name>.json` under `rituals.climbs` (bottom point, top point, tolerances, minimum altitude gain, optional continuation point).

## v4 additions

- `build_data.py` adds `viz` to `data.json`: a day-by-day calendar (km, elevation, cumulative elevation), start-time minutes, monthly km by sport, and Everest multiples. The page draws them in `viz.js`: a 365-day ring of spokes, the elevation stacked as a mountain with Everest contours, sport bubbles sized by km, a 24 h start-time clock, and monthly km as a flowing stream.
- `build_rituals.py` stores each climb pass's final ascent (`asc`, `ascLen`), drawn as overlaid traces with a dot-per-climb timeline.
- `medal.py` renders a 2160 px luminous heatmap on a dark square plate, with only a faint relief.
- The last screen (`?story=7` for the video) morphs the key tracks one into the next; a tap pauses it on the activity shown.
