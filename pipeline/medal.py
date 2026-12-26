#!/usr/bin/env python3
"""Procedural medal: every privacy-trimmed GPS track of the year, each normalised into the
same square exactly as on the GPS journey screen, all overlaid on top of each other.
The cumulative overlay is engraved into a square plate set in the metallic disc: where
tracks overlap the groove is cut deeper and glows hotter (density heat layer).

Deterministic: the output depends only on the tracks (in date order) and the text.
Usage: medal.py data.json out_dir [--size 2048]
"""
import json, math, sys, os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

FONT_BOLD = "/usr/share/fonts/truetype/sand-box/google/Barlow/Barlow-Bold.ttf"
FONT_XBOLD = "/usr/share/fonts/truetype/sand-box/google/Barlow/Barlow-ExtraBold.ttf"


def blur(a, r):
    if r <= 0:
        return a
    im = Image.fromarray(np.clip(a * 255.0, 0, 255).astype(np.uint8))
    # gaussian blur on 8-bit is fine for masks; keep float precision via two passes for large radii
    im = im.filter(ImageFilter.GaussianBlur(r))
    return np.asarray(im).astype(np.float32) / 255.0


def grid_mask(tracks, S, cx, cy, half, ss=2):
    """Draw all tracks into a supersampled mask, each normalised into its own grid cell."""
    n = len(tracks)
    cols = math.ceil(math.sqrt(n))
    rows = math.ceil(n / cols)
    big = S * ss
    m = Image.new("L", (big, big), 0)
    d = ImageDraw.Draw(m)
    side = 2 * half * ss
    x0 = (cx - half) * ss
    y0 = (cy - half) * ss
    cw = side / cols
    ch = side / rows
    pad = 0.13  # fraction of cell left as margin
    width = max(2, int(round(min(cw, ch) * 0.085)))
    for k, pts in enumerate(tracks):
        r, c = divmod(k, cols)
        # centre the last row
        in_row = min(cols, n - r * cols)
        off = (cols - in_row) / 2.0
        ccx = x0 + (c + off + 0.5) * cw
        ccy = y0 + (r + 0.5) * ch
        R = min(cw, ch) * (0.5 - pad)
        xy = [(ccx + pts[i] / 1000.0 * R, ccy + pts[i + 1] / 1000.0 * R) for i in range(0, len(pts) - 1, 2)]
        if len(xy) >= 2:
            d.line(xy, fill=255, width=width, joint="curve")
            for (px, py) in (xy[0], xy[-1]):
                d.ellipse([px - width / 2, py - width / 2, px + width / 2, py + width / 2], fill=255)
    m = m.resize((S, S), Image.Resampling.LANCZOS)
    return np.asarray(m).astype(np.float32) / 255.0, cols, rows


def overlay_density(tracks, S, cx, cy, half, ss=3, width_frac=0.0075):
    """All tracks drawn in ONE square, each using its own normalised coordinates
    (x/1000, y/1000 in [-1, 1]), the same mapping the journey screen uses.
    Returns the number of tracks covering each pixel (float)."""
    big = S * ss
    acc = np.zeros((big, big), dtype=np.float32)
    c = cx * ss
    k = cy * ss
    R = half * ss
    width = max(2, int(round(2 * R * width_frac)))
    for pts in tracks:
        m = Image.new("L", (big, big), 0)
        d = ImageDraw.Draw(m)
        xy = [(c + pts[i] / 1000.0 * R, k + pts[i + 1] / 1000.0 * R) for i in range(0, len(pts) - 1, 2)]
        if len(xy) >= 2:
            d.line(xy, fill=255, width=width, joint="curve")
        acc += np.asarray(m, dtype=np.float32) / 255.0
    acc = acc.reshape(S, ss, S, ss).mean(axis=(1, 3))
    return acc


def heat_colors(t):
    """t in [0,1] -> ember ramp: deep red -> orange -> amber -> white-hot."""
    stops = [(0.00, (120, 22, 4)), (0.30, (214, 48, 6)), (0.55, (255, 106, 12)),
             (0.78, (255, 176, 48)), (0.92, (255, 226, 140)), (1.00, (255, 250, 226))]
    out = np.zeros(t.shape + (3,), dtype=np.float32)
    for (a, ca), (b, cb) in zip(stops, stops[1:]):
        m = (t >= a) & (t <= b)
        f = np.clip((t - a) / (b - a), 0, 1)[..., None]
        col = (np.array(ca, np.float32) * (1 - f) + np.array(cb, np.float32) * f) / 255.0
        out[m] = col[m]
    return out


def arc_text(img, text, cx, cy, radius, font, fill, top=True, tracking=1.0):
    """Draw text along a circle. top=True: centred at 12 o'clock, reading left to right."""
    widths = [font.getlength(ch) * tracking for ch in text]
    total = sum(widths)
    ang_total = total / radius
    if top:
        a = -math.pi / 2 - ang_total / 2
    else:
        a = math.pi / 2 + ang_total / 2
    for ch, w in zip(text, widths):
        step = w / radius
        mid = a + (step / 2 if top else -step / 2)
        x = cx + radius * math.cos(mid)
        y = cy + radius * math.sin(mid)
        rot = -(mid + math.pi / 2) if top else -(mid - math.pi / 2)
        size = int(font.size * 2.2)
        tile = Image.new("RGBA", (size, size), (0, 0, 0, 0))
        td = ImageDraw.Draw(tile)
        td.text((size / 2, size / 2), ch, font=font, fill=fill, anchor="mm")
        tile = tile.rotate(math.degrees(rot), resample=Image.Resampling.BICUBIC)
        img.alpha_composite(tile, (int(round(x - size / 2)), int(round(y - size / 2))))
        a += step if top else -step


def build_medal(data, S=2048, metal="gold"):
    tracks = [it["p"] for it in data["items"] if it.get("p")]
    cx = cy = S / 2
    R = S * 0.485
    yy, xx = np.mgrid[0:S, 0:S].astype(np.float32)
    dx = (xx - cx) / R
    dy = (yy - cy) / R
    rr = np.sqrt(dx * dx + dy * dy)

    # disc alpha with antialiased edge
    edge = 1.5 / R
    alpha = np.clip((1.0 - rr) / edge, 0, 1)

    # surface height: flat face, raised rim ring, bevel
    h = np.zeros_like(rr)
    rim_in, rim_out = 0.80, 0.965
    ring = np.clip((rr - rim_in) / 0.018, 0, 1) * np.clip((rim_out - rr) / 0.018, 0, 1)
    h += 0.9 * ring
    # outer bevel down to edge
    bev = np.clip((rr - rim_out) / (1.0 - rim_out), 0, 1)
    h -= 0.9 * bev * bev
    # inner step: the face is slightly recessed
    h -= 0.25 * np.clip((rim_in - rr) / 0.012, 0, 1)
    h = blur(h, S / 2048 * 1.2)

    # square plate set into the face, slightly raised with a bevelled edge
    plate_half = R * 0.545
    qx = np.abs(xx - cx) / plate_half
    qy = np.abs(yy - cy) / plate_half
    qq = np.maximum(qx, qy)
    plate = np.clip((1.0 - qq) / (2.0 / plate_half), 0, 1)
    h += 0.35 * plate
    rimline = np.clip(1 - np.abs(qq - 1.0) / 0.012, 0, 1)
    h += 0.25 * rimline

    # cumulative overlay of all tracks in one square -> density
    dens = overlay_density(tracks, S, cx, cy, plate_half * 0.90)
    dens = blur(dens / max(dens.max(), 1e-6), S / 2048 * 0.7) * dens.max()
    inside = plate > 0.5
    pos = dens[dens > 0.05]
    lo = np.percentile(pos, 30) if pos.size else 0.0
    hi = np.percentile(pos, 99.3) if pos.size else 1.0
    # relative density on a log scale: sparse lines stay dark, repeated lines heat up
    t = np.clip((np.log1p(dens) - np.log1p(lo)) / max(np.log1p(hi) - np.log1p(lo), 1e-6), 0, 1)
    t = t * t * (3 - 2 * t)
    cover = np.clip(dens / 0.6, 0, 1)  # presence of at least part of a track
    # grooves: shallow for a single pass, deeper where many tracks overlap
    g = cover * (0.45 + 0.55 * np.sqrt(t))
    h -= 1.15 * g * plate

    # normals from height
    hs = S / 2048.0
    gy, gx = np.gradient(h)
    strength = 9.0 * hs
    nx = -gx * strength
    ny = -gy * strength
    nz = np.ones_like(h)
    ln = np.sqrt(nx * nx + ny * ny + nz * nz)
    nx, ny, nz = nx / ln, ny / ln, nz / ln

    L = np.array([-0.45, -0.62, 0.65], dtype=np.float32)
    L /= np.linalg.norm(L)
    V = np.array([0.0, 0.0, 1.0], dtype=np.float32)
    Hv = L + V
    Hv /= np.linalg.norm(Hv)
    diff = np.clip(nx * L[0] + ny * L[1] + nz * L[2], 0, 1)
    spec = np.clip(nx * Hv[0] + ny * Hv[1] + nz * Hv[2], 0, 1) ** 60
    spec2 = np.clip(nx * Hv[0] + ny * Hv[1] + nz * Hv[2], 0, 1) ** 8

    # brushed radial anisotropy: faint angular streaks
    ang = np.arctan2(dy, dx)
    brush = (np.sin(ang * 180.0) * 0.5 + np.sin(ang * 437.0 + 1.3) * 0.3 + np.sin(ang * 911.0 + 0.4) * 0.2)
    brush = brush * 0.035 * np.clip(1 - np.abs(rr - 0.5), 0, 1)

    if metal == "gold":
        base = np.array([0.93, 0.70, 0.27], dtype=np.float32)
        dark = np.array([0.42, 0.25, 0.06], dtype=np.float32)
    else:
        base = np.array([0.80, 0.82, 0.85], dtype=np.float32)
        dark = np.array([0.30, 0.32, 0.36], dtype=np.float32)

    # ambient occlusion inside grooves
    ao = 1.0 - 0.45 * blur(g, S / 2048 * 2.0)

    shade = 0.38 + 0.62 * diff + brush
    col = dark[None, None, :] + (base - dark)[None, None, :] * np.clip(shade, 0, 1.25)[..., None]
    col *= ao[..., None]
    col += spec[..., None] * np.array([1.0, 0.97, 0.88], dtype=np.float32) * 0.85
    col += spec2[..., None] * 0.10
    # soft environment reflection band across the face
    band = np.exp(-((dx * 0.7 + dy + 0.35) ** 2) / 0.05) * 0.10
    col += band[..., None]

    # density heat layer inside the grooves: hotter where more tracks overlap
    heat = heat_colors(np.sqrt(t))
    # dark engraved groove everywhere a track passed
    groove = cover * plate
    col = col * (1 - 0.55 * groove[..., None]) + np.array([0.30, 0.15, 0.04], np.float32) * (0.55 * groove[..., None])
    glow = (cover ** 0.8) * (t ** 1.3) * plate
    halo = blur(glow, S / 2048 * 4.0)
    col = col * (1 - 0.95 * glow[..., None]) + heat * (0.95 * glow[..., None])
    col += heat * (0.30 * halo * (1 - glow))[..., None]
    # hot core light on the densest grooves
    col += np.array([1.0, 0.92, 0.75], np.float32) * (0.25 * np.clip((t - 0.75) / 0.25, 0, 1) * cover * plate)[..., None]

    col = np.clip(col, 0, 1)
    rgba = np.dstack([col, alpha]).astype(np.float32)
    img = Image.fromarray((rgba * 255).astype(np.uint8), "RGBA")

    # rim lettering, engraved: dark text with a light lower edge
    meta = data["medal"]
    f_rim = ImageFont.truetype(FONT_BOLD, int(S * 0.046))
    r_text = R * (rim_in + rim_out) / 2
    top_text = meta["rimTop"]
    bot_text = meta["rimBottom"]
    shadow = (255, 236, 180, 150) if metal == "gold" else (255, 255, 255, 150)
    ink = (62, 34, 6, 235) if metal == "gold" else (40, 42, 48, 235)
    for dtxt, top in ((top_text, True), (bot_text, False)):
        lay = Image.new("RGBA", (S, S), (0, 0, 0, 0))
        arc_text(lay, dtxt, cx, cy + S * 0.0018, r_text, f_rim, shadow, top=top, tracking=1.18)
        img.alpha_composite(lay)
        lay = Image.new("RGBA", (S, S), (0, 0, 0, 0))
        arc_text(lay, dtxt, cx, cy, r_text, f_rim, ink, top=top, tracking=1.18)
        img.alpha_composite(lay)
    # separators: small diamonds at 3 and 9 o'clock on the rim
    dd = ImageDraw.Draw(img)
    for sgn in (-1, 1):
        x = cx + sgn * r_text
        s = S * 0.011
        dd.polygon([(x, cy - s), (x + s, cy), (x, cy + s), (x - s, cy)], fill=ink)
    return img, len(tracks)


def share_card(medal, data, W=1080, H=1920):
    bg = Image.new("RGB", (W, H), (253, 185, 153))
    d = ImageDraw.Draw(bg)
    # card
    m = 44
    d.rounded_rectangle([m, m + 40, W - m, H - m], radius=56, fill=(252, 82, 0))
    fb = lambda s: ImageFont.truetype(FONT_BOLD, s)
    fx = lambda s: ImageFont.truetype(FONT_XBOLD, s)
    pill = data["medal"]["pill"]
    f = fb(30)
    tw = d.textlength(pill, font=f)
    d.rounded_rectangle([W - m - 40 - tw - 44, m + 40, W - m - 40, m + 40 + 62], radius=31, fill=(10, 10, 10))
    d.text((W - m - 40 - 22 - tw / 2, m + 40 + 31), pill, font=f, fill=(255, 255, 255), anchor="mm")
    ms = 880
    md = medal.resize((ms, ms), Image.Resampling.LANCZOS)
    # soft shadow under medal
    sh = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    a = md.split()[3].point(lambda v: int(v * 0.35))
    shm = Image.new("RGBA", (ms, ms), (60, 15, 0, 255))
    shm.putalpha(a)
    top = 250
    sh.alpha_composite(shm, ((W - ms) // 2, top + 26))
    sh = sh.filter(ImageFilter.GaussianBlur(22))
    bg.paste(sh, (0, 0), sh)
    bg.paste(md, ((W - ms) // 2, top), md)
    y = top + ms + 60
    d.text((W / 2, y), data["medal"]["cardTitle"], font=fx(92), fill=(255, 255, 255), anchor="ma")
    y += 130
    stats = data["medal"]["cardStats"]
    n = len(stats)
    gap = 18
    bw = (W - 2 * m - 80 - gap * (n - 1)) / n
    x = m + 40
    for s in stats:
        d.rounded_rectangle([x, y, x + bw, y + 190], radius=30, fill=(255, 255, 255))
        d.text((x + bw / 2, y + 78), s["value"], font=fx(74), fill=(10, 10, 10), anchor="mm")
        d.text((x + bw / 2, y + 142), s["label"], font=fb(28), fill=(60, 60, 60), anchor="mm")
        x += bw + gap
    d.text((W / 2, H - m - 52), data["medal"]["footer"], font=fb(28), fill=(255, 226, 214), anchor="mm")
    return bg


if __name__ == "__main__":
    data = json.load(open(sys.argv[1]))
    out = sys.argv[2]
    os.makedirs(out, exist_ok=True)
    medal, n = build_medal(data, metal=data.get("medal", {}).get("metal", "gold"))
    medal.save(os.path.join(out, "medal.png"), optimize=True)
    share_card(medal, data).save(os.path.join(out, "medal-share.jpg"), quality=90, optimize=True)
    print(f"medal: {n} tracks overlaid in one square")
