#!/usr/bin/env python3
"""Build a year-in-motion recap for one person: data.json, medal, share card and 5 Story MP4s.

  python3 pipeline/build.py --config pipeline/config.micmer.json --processed data/processed_tracks.json
  INTERVALS_API_KEY=... python3 pipeline/build.py --config config.json --athlete i12345
  python3 pipeline/build.py --config config.json --activities activities.json

Stages: data (build_data.py) -> photos -> medal (medal.py) -> stories (render_stories.js) -> zip.
The Intervals API key is read only from $INTERVALS_API_KEY and is never written to disk.
"""
import argparse, http.server, json, os, shutil, socket, subprocess, sys, threading, zipfile
from functools import partial
from PIL import Image, ImageOps

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)


def run(cmd, **kw):
    print("+", " ".join(cmd), flush=True)
    subprocess.run(cmd, check=True, **kw)


def prepare_photos(cfg, cfg_dir, photos_dir, site):
    """Copy highlight photos into site/photos. A highlight may name a file in photos_dir
    ("photoFile"); it is resized to 1400 px on the long side and saved as JPEG."""
    out = os.path.join(site, "photos")
    os.makedirs(out, exist_ok=True)
    excluded = cfg.get("exclude", {}).get("photoIdPrefixes", [])
    for i, h in enumerate(cfg.get("highlights", []), 1):
        src = h.get("photoFile")
        if not src:
            continue
        src = src if os.path.isabs(src) else os.path.join(photos_dir or cfg_dir, src)
        if any(p in os.path.basename(src) for p in excluded):
            sys.exit("refusing excluded photo: " + os.path.basename(src))
        dst = os.path.join(site, h.get("photo") or f"photos/k{i:02d}.jpg")
        im = ImageOps.exif_transpose(Image.open(src)).convert("RGB")
        im.thumbnail((1400, 1400))
        im.save(dst, quality=82, optimize=True, progressive=True)
        print("photo", os.path.basename(dst))


def serve(site):
    s = socket.socket(); s.bind(("127.0.0.1", 0)); port = s.getsockname()[1]; s.close()
    handler = partial(http.server.SimpleHTTPRequestHandler, directory=site)
    handler.log_message = lambda *a, **k: None
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", port), handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, port


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--config", required=True, help="person config JSON (name, year, highlights, exclusions)")
    src = ap.add_mutually_exclusive_group(required=True)
    src.add_argument("--processed", help="already processed tracks JSON (privacy-trimmed)")
    src.add_argument("--activities", help="Intervals.icu activities list JSON")
    src.add_argument("--athlete", help="Intervals.icu athlete id, e.g. i12345 (key from $INTERVALS_API_KEY)")
    ap.add_argument("--site", default=os.path.join(ROOT, "site"), help="output folder served as the page")
    ap.add_argument("--photos", help="folder holding highlight photo files named in the config")
    ap.add_argument("--skip-stories", action="store_true", help="do not render the 5 Story MP4s")
    ap.add_argument("--stories", nargs="*", type=int, help="render only these story numbers")
    ap.add_argument("--geo", help="private privacy-trimmed geographic tracks (build_geo.py), for the rituals")
    ap.add_argument("--streams", help="private time/altitude/latlng streams (fetch_streams_private.py), for the rituals")
    ap.add_argument("--sorsi", help="read-only clone of the Sorsi e Bocconi repo, for the coffee-stop ritual")
    a = ap.parse_args()

    cfg_path = os.path.abspath(a.config)
    cfg = json.load(open(cfg_path))
    site = os.path.abspath(a.site)
    os.makedirs(site, exist_ok=True)
    data_out = os.path.join(site, "data.json")
    prev_rituals = None
    if os.path.exists(data_out):
        try:
            prev_rituals = json.load(open(data_out)).get("rituals")
        except Exception:
            prev_rituals = None

    cmd = [sys.executable, os.path.join(HERE, "build_data.py"), "--config", cfg_path, "--out", data_out]
    if a.processed: cmd += ["--processed", os.path.abspath(a.processed)]
    if a.activities: cmd += ["--activities", os.path.abspath(a.activities)]
    if a.athlete:
        if not os.environ.get("INTERVALS_API_KEY"):
            sys.exit("set INTERVALS_API_KEY in the environment")
        cmd += ["--athlete", a.athlete]
    run(cmd, cwd=os.path.dirname(cfg_path))

    if cfg.get("rituals") and a.geo and a.streams:
        cmd = [sys.executable, os.path.join(HERE, "build_rituals.py"), "--config", cfg_path, "--data", data_out,
               "--geo", os.path.abspath(a.geo), "--streams", os.path.abspath(a.streams)]
        if a.sorsi:
            cmd += ["--sorsi", os.path.abspath(a.sorsi)]
        run(cmd)
    elif cfg.get("rituals"):
        print("rituals: --geo/--streams not given, keeping existing data.rituals if present", file=sys.stderr)
        if prev_rituals:
            d = json.load(open(data_out)); d["rituals"] = prev_rituals
            json.dump(d, open(data_out, "w"), separators=(",", ":"), ensure_ascii=False)

    prepare_photos(cfg, os.path.dirname(cfg_path), a.photos, site)

    run([sys.executable, os.path.join(HERE, "medal.py"), data_out, site])
    medal = Image.open(os.path.join(site, "medal.png"))
    medal.resize((1024, 1024), Image.LANCZOS).save(os.path.join(site, "medal-web.png"), optimize=True)

    if not a.skip_stories:
        srv, port = serve(site)
        try:
            cmd = ["node", os.path.join(HERE, "render_stories.js"), f"http://127.0.0.1:{port}/", site]
            cmd += [str(n) for n in (a.stories or [])]
            run(cmd)
        finally:
            srv.shutdown()
        files = [os.path.join(site, f"story-{n}.mp4") for n in range(1, 7)]
        if all(os.path.exists(f) for f in files):
            with zipfile.ZipFile(os.path.join(site, "stories.zip"), "w", zipfile.ZIP_STORED) as z:
                for f in files:
                    z.write(f, os.path.basename(f))
            total = sum(os.path.getsize(f) for f in files)
            print(f"stories: {total/1e6:.1f} MB total, zip {os.path.getsize(os.path.join(site, 'stories.zip'))/1e6:.1f} MB")
    print("done:", site)


if __name__ == "__main__":
    main()
