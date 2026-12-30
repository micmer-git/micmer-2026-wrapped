/* v4 visualizations: every figure is read from data.json (viz, rituals, sports, items). */
(() => {
  const MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
  const MON1 = ["J","F","M","A","M","J","J","A","S","O","N","D"];
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const easeOut = t => 1 - Math.pow(1 - t, 3);
  const easeInOut = t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  const fmtNum = n => Math.round(n).toLocaleString("en-US");
  const FONT = "Barlow, 'Helvetica Neue', Arial, sans-serif";
  const COL = { orange: "#fc4c02", ink: "#1f2b4d", white: "#ffffff", linen: "#f5f1e9", mustard: "#e4a81e", burgundy: "#8b1e32", lilac: "#f5f1e9", yellow: "#e4a81e", mint: "#f4efe6", peach: "#e8dfd2", sky: "#d8e4ef", muted: "#5a6378", ride: "#fc4c02", run: "#1f2b4d", other: "#8b1e32" };
  const SPORT_SUM = { Ride: "Cycling", Run: "Running", VirtualRide: "Virtual rides", BackcountrySki: "Skimo", Hike: "Hiking", Swim: "Swimming", AlpineSki: "Alpine ski" };
  const isRide = t => t === "Ride" || t === "VirtualRide";

  function setup(cv) {
    const r = cv.getBoundingClientRect();
    const W = Math.max(1, Math.round(r.width)), H = Math.max(1, Math.round(r.height));
    const dpr = document.body.classList.contains("story") ? 1 : Math.min(window.devicePixelRatio || 1, 3);
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) {
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    }
    const c = cv.getContext("2d");
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, W, H);
    return { c, W, H, u: W / 390 };
  }
  function text(c, s, x, y, size, weight, color, align = "left", alpha = 1, spacing = 0) {
    c.save();
    c.globalAlpha = alpha;
    c.font = weight + " " + size.toFixed(1) + "px " + FONT;
    c.fillStyle = color;
    c.textAlign = align;
    c.textBaseline = "alphabetic";
    if (spacing) {
      // manual letter spacing
      const chars = [...s];
      const widths = chars.map(ch => c.measureText(ch).width + spacing * size);
      const total = widths.reduce((a, b) => a + b, 0) - spacing * size;
      let xx = align === "center" ? x - total / 2 : align === "right" ? x - total : x;
      c.textAlign = "left";
      chars.forEach((ch, i) => { c.fillText(ch, xx, y); xx += widths[i]; });
    } else c.fillText(s, x, y);
    c.restore();
  }
  function dayOfYear(iso) {
    const d = Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10));
    return Math.round((d - Date.UTC(+iso.slice(0, 4), 0, 1)) / 86400000);
  }
  function weekdayOf(iso) { return (new Date(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10))).getUTCDay() + 6) % 7; } // 0 = Monday

  // ---------------- 1. year ring: one spoke per day ----------------
  function drawYearRing(cv, data, p) {
    const { c, W, H, u } = setup(cv);
    const cal = data.viz.calendar, n = cal.length;
    const cx = W / 2, cy = H * 0.5;
    const r0 = Math.min(W * 0.27, H * 0.30);
    const maxLen = Math.min(W * 0.5 - 26 * u, H * 0.5 - 22 * u) - r0;
    const maxKm = Math.max(...cal.map(d => d.km), 1);
    const st = data.streak;
    const a0 = -Math.PI / 2;
    const ang = i => a0 + (i / n) * Math.PI * 2;
    // streak band behind the spokes
    const si = dayOfYear(st.start), ei = dayOfYear(st.end);
    const bandIn = r0 - 9 * u, bandOut = r0 - 3.5 * u;
    c.save();
    c.strokeStyle = COL.burgundy; c.lineWidth = bandOut - bandIn; c.lineCap = "butt";
    const prog = easeOut(clamp(p / 0.9));
    const sStart = ang(si) - Math.PI / n, sEnd = ang(si) + (ei - si + 1) / n * Math.PI * 2 * prog - Math.PI / n;
    c.beginPath(); c.arc(cx, cy, (bandIn + bandOut) / 2, sStart, sEnd); c.stroke();
    c.restore();
    // spokes
    for (let i = 0; i < n; i++) {
      const d = cal[i];
      const appear = clamp((prog * n - i) / 6);
      if (appear <= 0) continue;
      const a = ang(i);
      const inStreak = i >= si && i <= ei;
      let len, color, alpha = appear, lw = Math.max(1.2, (Math.PI * 2 * r0 / n) * 0.62);
      if (d.n === 0) { len = 3 * u; color = COL.ink; alpha = 0.25 * appear; }
      else {
        len = (6 * u + Math.sqrt(d.km / maxKm) * (maxLen - 6 * u));
        color = inStreak ? COL.orange : COL.mustard;
      }
      c.save();
      c.globalAlpha = alpha;
      c.strokeStyle = color; c.lineWidth = lw; c.lineCap = "round";
      c.beginPath();
      c.moveTo(cx + Math.cos(a) * (r0 + 1.5 * u), cy + Math.sin(a) * (r0 + 1.5 * u));
      c.lineTo(cx + Math.cos(a) * (r0 + 1.5 * u + len * appear), cy + Math.sin(a) * (r0 + 1.5 * u + len * appear));
      c.stroke();
      c.restore();
    }
    // month labels
    for (let m = 0; m < 12; m++) {
      const i = dayOfYear(data.year + "-" + String(m + 1).padStart(2, "0") + "-01");
      const a = ang(i) - Math.PI / n;
      const rr = r0 + maxLen + 13 * u;
      const x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr;
      text(c, MON1[m], x, y + 3.5 * u, 10.5 * u, 700, COL.ink, "center", 0.78 * clamp(p * 2));
      c.save(); c.globalAlpha = 0.35 * clamp(p * 2); c.strokeStyle = COL.ink; c.lineWidth = 1;
      c.beginPath(); c.moveTo(cx + Math.cos(a) * (r0 - 11 * u), cy + Math.sin(a) * (r0 - 11 * u));
      c.lineTo(cx + Math.cos(a) * (r0 - 1 * u), cy + Math.sin(a) * (r0 - 1 * u)); c.stroke(); c.restore();
    }
    // centre type
    const ca = clamp((p - 0.25) / 0.5);
    c.save(); c.globalAlpha = ca; c.font = "400 " + (66 * u).toFixed(1) + "px 'Caveat Brush', Barlow, sans-serif"; c.fillStyle = COL.ink; c.textAlign = "center"; c.textBaseline = "alphabetic"; c.fillText(fmtNum(st.days), cx, cy + 10 * u); c.restore();
    text(c, "DAYS IN A ROW", cx, cy + 28 * u, 11 * u, 700, COL.burgundy, "center", 0.95 * ca, 0.12);
    const sd = MONTHS[+st.start.slice(5, 7) - 1] + " " + (+st.start.slice(8, 10));
    const ed = MONTHS[+st.end.slice(5, 7) - 1] + " " + (+st.end.slice(8, 10));
    text(c, sd + " – " + ed, cx, cy + 44 * u, 12.5 * u, 600, COL.ink, "center", 0.75 * ca);
  }

  // ---------------- 2. elevation mountain ----------------
  function drawMountain(cv, data, p) {
    const { c, W, H, u } = setup(cv);
    const cal = data.viz.calendar, n = cal.length;
    const ev = data.viz.everest.meters, total = data.totals.elev;
    const left = 14 * u, right = W - 14 * u, top = 30 * u, base = H - 22 * u;
    const X = i => left + (i / (n - 1)) * (right - left);
    const Y = v => base - (v / total) * (base - top);
    const prog = easeInOut(clamp(p));
    const last = Math.max(1, Math.floor(prog * (n - 1)));
    // Everest contour lines
    const kMax = Math.floor(total / ev);
    c.save();
    for (let k = 1; k <= kMax; k++) {
      const y = Y(k * ev);
      c.globalAlpha = (k % 10 === 0 ? 0.34 : 0.13) * clamp(p * 2);
      c.strokeStyle = "#fff"; c.lineWidth = 1;
      c.setLineDash([]);
      c.beginPath(); c.moveTo(left, y); c.lineTo(right, y); c.stroke();
    }
    c.restore();
    // silhouette
    c.save();
    c.beginPath();
    c.moveTo(X(0), base);
    for (let i = 0; i <= last; i++) c.lineTo(X(i), Y(cal[i].cumElev));
    const frac = prog * (n - 1) - last;
    let tipX = X(last), tipY = Y(cal[last].cumElev);
    if (last < n - 1 && frac > 0) {
      tipX = X(last) + (X(last + 1) - X(last)) * frac;
      tipY = Y(cal[last].cumElev + (cal[last + 1].cumElev - cal[last].cumElev) * frac);
      c.lineTo(tipX, tipY);
    }
    c.lineTo(tipX, base);
    c.closePath();
    const grd = c.createLinearGradient(0, top, 0, base);
    grd.addColorStop(0, "rgba(255,255,255,0.98)");
    grd.addColorStop(1, "rgba(255,255,255,0.55)");
    c.fillStyle = grd;
    c.fill();
    c.restore();
    // ridge line
    c.save();
    c.beginPath();
    for (let i = 0; i <= last; i++) { const x = X(i), y = Y(cal[i].cumElev); if (i === 0) c.moveTo(x, y); else c.lineTo(x, y); }
    c.lineTo(tipX, tipY);
    c.strokeStyle = "#ffffff"; c.lineWidth = 2 * u; c.lineJoin = "round"; c.stroke();
    c.restore();
    // month ticks
    for (let m = 0; m < 12; m++) {
      const i = dayOfYear(data.year + "-" + String(m + 1).padStart(2, "0") + "-15");
      text(c, MON1[m], X(i), H - 7 * u, 10 * u, 700, "#ffffff", "center", 0.8);
    }
    // Everest contours: label every 10th multiple on the left
    for (let k = 10; k <= kMax; k += 10) {
      const y = Y(k * ev);
      if (prog > 0.2) text(c, k + "×", left + 2 * u, y - 3 * u, 9.5 * u, 700, "#ffffff", "left", 0.75);
    }
    // summit label follows the tip
    const la = clamp((p - 0.6) / 0.4);
    // summit label sits in the clear orange sky on the upper-left, never colliding with the white ridge
    text(c, "+" + fmtNum(total * prog) + " m", left + 36 * u, top + 18 * u, 22 * u, 900, "#ffffff", "left", la);
    text(c, "= " + data.viz.everest.times.toFixed(1) + " × EVEREST", left + 36 * u, top + 34 * u, 11 * u, 700, "#ffffff", "left", 0.9 * la, 0.08);
  }

  // ---------------- 3. sport bubbles + start-time clock ----------------
  function drawSports(cv, data, p) {
    const { c, W, H, u } = setup(cv);
    const sports = data.sports;
    const clock = data.viz.clock;
    // layout: bubbles on the left ~ 58% width, clock on the right
    let clockCx = W * 0.735, clockCy = H * 0.50;
    let clockR = Math.min(W * 0.225, H * 0.40);
    // bubbles: circle packing by area ~ km, simple vertical stack of the two big ones + small row
    const maxKm = Math.max(...sports.map(s => s.km), 1);
    // keep the cycling bubble clear of the clock and its "18" label
    const Rmax = Math.min(W * 0.27, H * 0.33);
    let fit = 1;
    const rad = s => Math.max(5 * u, Rmax * fit * Math.sqrt(s.km / maxKm));
    const big = sports.slice(0, 2), small = sports.slice(2);
    // shrink the big bubbles only if the cycling circle would touch the clock's "18" label
    // 1) move the clock right and shrink it a little, 2) move the bubbles left, 3) only then shrink bubbles
    const Rc = big[0] ? rad(big[0]) : 0;
    const need = Rc + 30 * u;
    let bx = W * 0.30;
    const clockLeftLimit = () => clockCx - clockR - need;
    if (clockLeftLimit() < bx) {
      clockCx = Math.min(W - clockR - 24 * u, clockCx + 0.04 * W);
      clockR = Math.max(clockR * 0.88, clockR - 0.03 * W);
    }
    if (clockLeftLimit() < bx) bx = Math.max(Rc + 4 * u, clockLeftLimit());
    if (clockLeftLimit() < bx) fit = Math.max(0.6, (clockCx - clockR - 30 * u - bx) / Math.max(1, Rc));
    const bp = easeOut(clamp(p / 0.7));
    const placed = [];
    if (big[0]) placed.push({ s: big[0], x: bx, y: H * 0.36, r: rad(big[0]) });
    if (big[1]) {
      const r0 = placed[0].r, r1 = rad(big[1]);
      placed.push({ s: big[1], x: bx - r0 * 0.15, y: placed[0].y + r0 + r1 + 4 * u, r: r1 });
    }
    big.forEach((s, i) => {
      const q = placed[i];
      const r = q.r * bp;
      c.save();
      c.beginPath(); c.arc(q.x, q.y, r, 0, Math.PI * 2);
      c.fillStyle = i === 0 ? COL.orange : COL.ink;
      c.fill();
      c.restore();
      const la = clamp((p - 0.35) / 0.4);
      const tc = "#ffffff";
      const qr = q.r;
      const numSz = Math.min((i === 0 ? 38 : 23) * u, qr * 0.62);
      const lblSz = Math.min((i === 0 ? 13 : 10.5) * u, qr * 0.25);
      const kmSz = Math.min((i === 0 ? 11.5 : 9.5) * u, qr * 0.22);
      const subSz = Math.min((i === 0 ? 11.5 : 9.2) * u, qr * 0.21);
      text(c, (SPORT_SUM[s.sport] || s.sport).toUpperCase(), q.x, q.y - qr * 0.44, lblSz, 800, tc, "center", la, 0.08);
      text(c, fmtNum(s.km), q.x, q.y + numSz * 0.22, numSz, 900, tc, "center", la);
      text(c, "KM", q.x, q.y + numSz * 0.22 + kmSz * 1.25, kmSz, 700, tc, "center", 0.9 * la, 0.1);
      text(c, s.count + "× · " + Math.round(s.hours) + " h", q.x, q.y + qr * 0.72, subSz, 600, tc, "center", 0.9 * la);
    });
    // small sports: tiny bubbles in a row under the running bubble, labels beneath;
    // when there is no room below (story frame), a compact list under the clock
    const row = small.filter(s => s.km > 0);
    if (row.length) {
      const rb = placed.length > 1 ? placed[1] : placed[0];
      let y = rb.y + rb.r + 46 * u;
      const tight = y > H - 22 * u;
      const la = clamp((p - 0.5) / 0.4);
      if (!tight) {
        const yRow = Math.max(y, clockCy + clockR + 46 * u);
        const yUse = yRow < H - 22 * u ? yRow : y;
        const slot = (W * 0.92) / row.length;
        row.forEach((s, i) => {
          const x = W * 0.04 + slot * (i + 0.5);
          const r = Math.max(4 * u, Rmax * 0.42 * Math.sqrt(s.km / maxKm)) * bp;
          c.save(); c.beginPath(); c.arc(x, yUse - 16 * u, r, 0, Math.PI * 2); c.fillStyle = COL.orange; c.globalAlpha = 0.85; c.fill(); c.restore();
          text(c, fmtNum(s.km) + " km", x, yUse + 4 * u, 11 * u, 800, COL.ink, "center", la);
          text(c, (SPORT_SUM[s.sport] || s.sport), x, yUse + 17 * u, 10 * u, 600, COL.ink, "center", 0.82 * la);
        });
      } else {
        const top0 = clockCy + clockR + 26 * u;
        const step = 17 * u;
        row.forEach((s, i) => {
          const yy = top0 + i * step;
          const r = Math.max(3 * u, Rmax * 0.30 * Math.sqrt(s.km / maxKm)) * bp;
          c.save(); c.beginPath(); c.arc(W * 0.60, yy - 3.5 * u, r, 0, Math.PI * 2); c.fillStyle = COL.orange; c.globalAlpha = 0.85; c.fill(); c.restore();
          text(c, fmtNum(s.km) + " km", W * 0.65, yy, 10.5 * u, 800, COL.ink, "left", la);
          text(c, (SPORT_SUM[s.sport] || s.sport), W * 0.76, yy, 10 * u, 600, COL.ink, "left", 0.8 * la);
        });
      }
    }
    // start-time clock: 24 h, midnight at the top, clockwise; one dot per activity
    const cp = clamp((p - 0.2) / 0.8);
    c.save();
    c.strokeStyle = COL.ink; c.globalAlpha = 0.25; c.lineWidth = 1.2 * u;
    c.beginPath(); c.arc(clockCx, clockCy, clockR, 0, Math.PI * 2); c.stroke();
    c.globalAlpha = 0.18;
    c.beginPath(); c.arc(clockCx, clockCy, clockR * 0.62, 0, Math.PI * 2); c.stroke();
    c.restore();
    for (let h = 0; h < 24; h++) {
      const a = -Math.PI / 2 + h / 24 * Math.PI * 2;
      const major = h % 6 === 0;
      c.save(); c.globalAlpha = major ? 0.7 : 0.3; c.strokeStyle = COL.ink; c.lineWidth = (major ? 1.6 : 1) * u;
      c.beginPath();
      c.moveTo(clockCx + Math.cos(a) * clockR, clockCy + Math.sin(a) * clockR);
      c.lineTo(clockCx + Math.cos(a) * (clockR + (major ? 7 : 4) * u), clockCy + Math.sin(a) * (clockR + (major ? 7 : 4) * u));
      c.stroke(); c.restore();
      if (major) {
        const rr = clockR + 19 * u;
        text(c, String(h).padStart(2, "0"), clockCx + Math.cos(a) * rr, clockCy + Math.sin(a) * rr + 3.5 * u, 10 * u, 700, COL.ink, "center", 0.8);
      }
    }
    const shown = Math.floor(cp * clock.length);
    // radial histogram: one 15-minute bin per spoke, rides and runs stacked from the inner ring outwards
    const NB = 96, bins = Array.from({ length: NB }, () => ({ ride: 0, run: 0, other: 0 }));
    clock.forEach((a, i) => {
      if (i >= shown) return;
      const b = bins[Math.min(NB - 1, Math.floor(a.s / 1440 * NB))];
      if (isRide(a.t)) b.ride++; else if (a.t === 'Run') b.run++; else b.other++;
    });
    const maxBin = Math.max(...bins.map(b => b.ride + b.run + b.other), 1);
    const rin = clockR * 0.66, rout = clockR * 0.98;
    const unit = (rout - rin) / Math.max(maxBin, 8);
    bins.forEach((b, i) => {
      const a = -Math.PI / 2 + (i + 0.5) / NB * Math.PI * 2;
      let r = rin;
      [['other', '#7b5aa6'], ['run', COL.ink], ['ride', COL.orange]].forEach(([k, col]) => {
        if (!b[k]) return;
        const r2 = r + b[k] * unit;
        c.save(); c.strokeStyle = col; c.lineWidth = Math.max(1.2, (Math.PI * 2 * rin / NB) * 0.7); c.lineCap = 'butt';
        c.beginPath(); c.moveTo(clockCx + Math.cos(a) * r, clockCy + Math.sin(a) * r);
        c.lineTo(clockCx + Math.cos(a) * r2, clockCy + Math.sin(a) * r2); c.stroke(); c.restore();
        r = r2;
      });
    });
    // centre: share of activities started before 08:00 (computed)
    const early = clock.filter(a => a.s < 8 * 60).length;
    const la = clamp((p - 0.6) / 0.4);
    text(c, Math.round(early / Math.max(1, clock.length) * 100) + "%", clockCx, clockCy + 4 * u, 30 * u, 900, COL.ink, "center", la);
    text(c, "START BEFORE", clockCx, clockCy + 18 * u, 8.5 * u, 700, COL.ink, "center", 0.85 * la, 0.08);
    text(c, "08:00", clockCx, clockCy + 29 * u, 8.5 * u, 700, COL.ink, "center", 0.85 * la, 0.08);
    text(c, "START TIMES · 24 H", clockCx, clockCy - clockR - 32 * u, 10 * u, 800, COL.ink, "center", 0.9 * clamp(p * 2), 0.1);
  }

  // ---------------- 4. monthly stream ----------------
  function smoothPath(c, pts, close) {
    if (!pts.length) return;
    c.moveTo(pts[0][0], pts[0][1]);
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
      const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
      const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
      c.bezierCurveTo(c1[0], c1[1], c2[0], c2[1], p2[0], p2[1]);
    }
    if (close) c.closePath();
  }
  function drawStream(cv, data, p) {
    const { c, W, H, u } = setup(cv);
    const ms = data.viz.monthSports;
    const order = data.sports.map(s => s.sport);
    const rideK = order.filter(s => s === "Ride");
    const runK = order.filter(s => s === "Run");
    const otherK = order.filter(s => s !== "Ride" && s !== "Run");
    const layers = [
      { keys: rideK, color: COL.orange, label: "Cycling" },
      { keys: runK, color: COL.ink, label: "Running" },
      { keys: otherK, color: "#b79ad6", label: "Other sports" }
    ].filter(l => l.keys.length);
    const totals = ms.map(m => Object.values(m.km).reduce((a, b) => a + b, 0));
    const maxT = Math.max(...totals, 1);
    const left = 12 * u, right = W - 12 * u, top = 34 * u, bot = H - 24 * u;
    const mid = (top + bot) / 2, amp = (bot - top) / 2;
    const X = i => left + (i / 11) * (right - left);
    const prog = easeInOut(clamp(p));
    const xs = [];
    for (let k = 0; k <= 110; k++) xs.push(k / 10); // sample positions in month units
    const interp = (arr, x) => {
      const i = Math.min(10, Math.floor(x)), f = x - i;
      const a = arr[i], b = arr[Math.min(11, i + 1)];
      const t = (1 - Math.cos(f * Math.PI)) / 2;
      return a + (b - a) * t;
    };
    const layerVals = layers.map(l => ms.map(m => l.keys.reduce((s, k) => s + (m.km[k] || 0), 0)));
    const cut = prog * 11;
    c.save();
    c.beginPath(); c.rect(0, 0, left + (right - left) * (cut / 11) + 0.5, H); c.clip();
    let lower = totals.map(t => -t / 2);
    layers.forEach((l, li) => {
      const up = [], dn = [];
      const topArr = lower.map((v, i) => v + layerVals[li][i]);
      for (const x of xs) {
        if (x > cut) break;
        up.push([left + (x / 11) * (right - left), mid - interp(topArr, x) / maxT * amp * 2 * 0.5 * 2 / 1]);
      }
      // simpler: scale so max total spans amp*2
      up.length = 0;
      for (const x of xs) {
        if (x > cut) break;
        up.push([left + (x / 11) * (right - left), mid + interp(topArr, x) / maxT * amp]);
        dn.push([left + (x / 11) * (right - left), mid + interp(lower, x) / maxT * amp]);
      }
      if (cut > 10 * 0 + 0 && xs[xs.length - 1] > cut) {
        up.push([left + (cut / 11) * (right - left), mid + interp(topArr, cut) / maxT * amp]);
        dn.push([left + (cut / 11) * (right - left), mid + interp(lower, cut) / maxT * amp]);
      }
      c.beginPath();
      smoothPath(c, up);
      for (let i = dn.length - 1; i >= 0; i--) c.lineTo(dn[i][0], dn[i][1]);
      c.closePath();
      c.fillStyle = l.color;
      c.fill();
      lower = topArr;
    });
    c.restore();
    // month labels + separators
    for (let m = 0; m < 12; m++) {
      text(c, MON1[m], X(m), H - 7 * u, 10 * u, 700, COL.ink, "center", 0.75);
    }
    // biggest month marker
    const bm = data.bigMonth;
    const bi = bm.m - 1;
    if (prog > (bi + 0.2) / 11) {
      const x = X(bi);
      const yTop = mid + (-totals[bi] / 2) / maxT * amp;
      c.save(); c.strokeStyle = COL.ink; c.globalAlpha = 0.6; c.lineWidth = 1.2 * u;
      c.beginPath(); c.moveTo(x, yTop - 4 * u); c.lineTo(x, yTop - 16 * u); c.stroke(); c.restore();
      text(c, MONTHS[bi] + " · " + fmtNum(bm.km) + " km", x, yTop - 20 * u, 12 * u, 800, COL.ink, bi > 8 ? "right" : "center", 1);
    }
    // legend
    let lx = left;
    layers.forEach(l => {
      c.save(); c.fillStyle = l.color; c.beginPath(); c.arc(lx + 4 * u, 12 * u, 4 * u, 0, Math.PI * 2); c.fill(); c.restore();
      text(c, l.label, lx + 12 * u, 15.5 * u, 11 * u, 700, COL.ink, "left", 0.9);
      lx += 12 * u + l.label.length * 6.2 * u + 14 * u;
    });
  }

  // ---------------- 5. moments on a year line ----------------
  function momentsLayout(data) {
    const ms = data.moments.slice().sort((a, b) => a.date < b.date ? -1 : 1);
    return ms;
  }

  // ---------------- 6. rituals ----------------
  function ascentOf(e) {
    // keep the final ascent: from the lowest point of the pass (before its end) to the top
    const n = e.asc.length;
    return e.asc.map((a, k) => ({ d: e.ascLen * (n - 1 - k) / (n - 1), a })); // d = distance before the top
  }
  function drawRitual(cv, climb, p, opt) {
    const { c, W, H, u } = setup(cv);
    const passes = (climb.passList || []).filter(e => e.asc);
    const ink = (opt && opt.ink) || COL.ink;
    const tlH = 50 * u;
    const left = 6 * u, right = W - 6 * u;
    const pTop = 10 * u, pBot = H - tlH - 6 * u;
    let asc = passes.map(ascentOf);
    const lens = asc.map(s => s[0].d).sort((a, b) => a - b);
    // window from the median ascent length, so a few long approaches do not squash the climb
    const med = lens[Math.floor(lens.length / 2)] || 1;
    const win = med * 1.15;
    // long approaches (passes detected across a much longer stretch) are left out of the overlay and the scale
    const typical = asc.map((s, i) => s[0].d <= med * 1.8 ? i : -1).filter(i => i >= 0);
    const maxAlt = Math.max(...typical.map(i => Math.max(...asc[i].map(q => q.a))), 1);
    const Y = v => pBot - (v / maxAlt) * (pBot - pTop);
    const X = d => right - (d / win) * (right - left);
    const shown = Math.ceil(clamp(p) * passes.length * 1.05);
    c.save(); c.beginPath(); c.rect(0, 0, W, H); c.clip();
    passes.forEach((e, i) => {
      if (i >= shown || !typical.includes(i)) return;
      const ride = isRide(e.t);
      c.beginPath();
      let started = false;
      asc[i].forEach(q => {
        if (q.d > win * 1.02) return;
        const x = X(q.d), y = Y(q.a);
        if (!started) { c.moveTo(x, y); started = true; } else c.lineTo(x, y);
      });
      c.strokeStyle = ride ? COL.orange : COL.ink;
      c.globalAlpha = ride ? 0.16 : 0.18;
      c.lineWidth = 1.4 * u; c.lineJoin = 'round';
      c.stroke();
    });
    c.restore();
    // median profile drawn stronger, as the shape of the climb
    if (asc.length && shown >= passes.length) {
      const K = 40, medProf = [];
      const dMin = Math.min(...typical.map(i => asc[i][0].d));
      for (let k = 0; k < K; k++) {
        const d = Math.min(win, dMin) * (1 - k / (K - 1));
        const vals = [];
        typical.forEach(i => {
          const s = asc[i];
          if (s[0].d < d) return;
          for (let j = 0; j < s.length - 1; j++) {
            if (s[j].d >= d && s[j + 1].d <= d) {
              const f = s[j].d === s[j + 1].d ? 0 : (s[j].d - d) / (s[j].d - s[j + 1].d);
              vals.push(s[j].a + (s[j + 1].a - s[j].a) * f); break;
            }
          }
        });
        if (vals.length) { vals.sort((a, b) => a - b); medProf.push([X(d), Y(vals[Math.floor(vals.length / 2)])]); }
      }
      c.save(); c.beginPath(); medProf.forEach((q, i) => i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]));
      c.strokeStyle = ink; c.globalAlpha = 0.9; c.lineWidth = 2.4 * u; c.lineJoin = 'round'; c.stroke(); c.restore();
    }
    c.save(); c.globalAlpha = 0.25; c.strokeStyle = ink; c.lineWidth = 1;
    c.beginPath(); c.moveTo(left, pBot); c.lineTo(right, pBot); c.stroke(); c.restore();
    // distance scale: from win km before the top
    text(c, (win / 1000).toFixed(1) + ' km before the top', left, pTop - 1 * u, 9.5 * u, 600, ink, 'left', 0.6);
    text(c, '+' + fmtNum(maxAlt) + ' m', right, pTop - 1 * u, 9.5 * u, 700, ink, 'right', 0.6);
    // dot timeline: one dot per climb, stacked per day
    const year = +climb.first.slice(0, 4);
    const nDays = (Date.UTC(year + 1, 0, 1) - Date.UTC(year, 0, 1)) / 86400000;
    const tlTop = H - tlH + 4 * u, tlBase = H - 15 * u;
    const DX = iso => left + dayOfYear(iso) / (nDays - 1) * (right - left);
    c.save(); c.globalAlpha = 0.3; c.strokeStyle = ink; c.lineWidth = 1;
    c.beginPath(); c.moveTo(left, tlBase + 3.5 * u); c.lineTo(right, tlBase + 3.5 * u); c.stroke(); c.restore();
    for (let m = 0; m < 12; m++) {
      const iso = year + '-' + String(m + 1).padStart(2, '0') + '-01';
      const x = DX(iso);
      c.save(); c.globalAlpha = 0.15; c.strokeStyle = ink; c.beginPath(); c.moveTo(x, tlTop); c.lineTo(x, tlBase + 3.5 * u); c.stroke(); c.restore();
      const mid = year + '-' + String(m + 1).padStart(2, '0') + '-15';
      text(c, MON1[m], DX(mid), H - 2.5 * u, 9 * u, 700, ink, 'center', 0.7);
    }
    const stack = {};
    const dot = 3.1 * u;
    (climb.passList || []).forEach((e, i) => {
      if (i >= shown) return;
      const k = stack[e.d] || 0; stack[e.d] = k + 1;
      const x = DX(e.d), y = tlBase - dot - k * (dot * 2 + 0.8 * u);
      c.save();
      c.beginPath(); c.arc(x, y, dot, 0, Math.PI * 2);
      c.fillStyle = isRide(e.t) ? COL.orange : COL.ink; c.fill();
      if (e.cont) { c.strokeStyle = '#d99a00'; c.lineWidth = 1.8 * u; c.beginPath(); c.arc(x, y, dot + 1.8 * u, 0, Math.PI * 2); c.stroke(); }
      c.restore();
    });
  }


  // ---------------- v5 rituals: three different pictures ----------------
  const MON3 = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  function isRideT(t) { return /Ride/.test(t); }
  function doy(iso) { return dayOfYear(iso); }
  function monthStarts(year) {
    const out = [];
    for (let m = 1; m <= 12; m++) out.push(doy(year + "-" + String(m).padStart(2, "0") + "-01"));
    return out;
  }
  function cup(c, x, y, w, h, fill, stroke, lw) {
    // x,y = top-left of the cup body
    c.save();
    c.beginPath();
    c.moveTo(x, y); c.lineTo(x + w, y); c.lineTo(x + w * 0.86, y + h); c.quadraticCurveTo(x + w * 0.84, y + h * 1.08, x + w * 0.72, y + h * 1.08);
    c.lineTo(x + w * 0.28, y + h * 1.08); c.quadraticCurveTo(x + w * 0.16, y + h * 1.08, x + w * 0.14, y + h); c.closePath();
    c.fillStyle = fill; c.fill();
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw; c.stroke(); }
    // handle
    c.beginPath(); c.arc(x + w * 1.02, y + h * 0.42, h * 0.26, -Math.PI * 0.55, Math.PI * 0.55);
    c.strokeStyle = stroke || fill; c.lineWidth = lw * 1.2; c.stroke();
    // saucer
    c.beginPath(); c.moveTo(x - w * 0.12, y + h * 1.2); c.lineTo(x + w * 1.12, y + h * 1.2);
    c.lineWidth = lw * 1.3; c.lineCap = "round"; c.stroke();
    c.restore();
  }

  function drawRituals(cv, data, p) {
    const { c, W, H, u } = setup(cv);
    const R = data.rituals, cl = R.climbs, so = R.sorsi;
    const year = data.year, N = 365;
    const ink = COL.ink, orange = COL.orange;
    const L = 8 * u, Rr = W - 8 * u, Wd = Rr - L;
    const story = document.body.classList.contains("story");
    const k = story ? 1.0 : 1.0;
    const prog = clamp(p);
    const ease = t => 1 - Math.pow(1 - clamp(t), 3);

    // vertical layout as fractions of H (with top safe padding so 158 never clips)
    const A0 = 6 * u, A1 = 0.355 * H;       // Gazzaniga block
    const B0 = 0.38 * H, B1 = 0.685 * H;    // San Vigilio block
    const C0 = 0.71 * H, C1 = H;            // Sorsi block (2 rows of 7 cups)

    const head = (c0, name, sub, big, bigLabel, y, alpha) => {
      text(c, name, L, y + 22 * u, 20 * u, 800, ink, "left", alpha);
      text(c, sub, L, y + 39 * u, 12 * u, 600, ink, "left", 0.72 * alpha);
      text(c, String(big), Rr, y + 31 * u, 40 * u, 900, ink, "right", alpha);
      text(c, bigLabel, Rr, y + 44 * u, 10 * u, 700, ink, "right", 0.7 * alpha, 0.08);
    };

    // ===== A. Gazzaniga -> Orezzo: every climb as a tick on a 365-day strip =====
    {
      const g = cl[0];
      const a = ease(prog / 0.35);
      head(0, g.name, g.sub, g.passes, "climbs", A0, a);
      const maxTop = A0 + 56 * u, bot = A1 - 40 * u;
      const X = dd => L + (dd + 0.5) / N * Wd;
      const tickW = Math.max(2.2 * u, Wd / N * 0.72);
      const maxStack = 3;
      const tickH = Math.min(26 * u, (bot - maxTop - 12 * u) / maxStack);
      const top = Math.max(maxTop, bot - maxStack * tickH - 18 * u);
      // baseline band of all days
      c.save(); c.globalAlpha = 0.22 * a; c.fillStyle = ink;
      for (let dd = 0; dd < N; dd++) c.fillRect(X(dd) - 0.45 * u, bot - 3 * u, 0.9 * u, 3 * u);
      c.restore();
      // month gridlines + labels
      const ms = monthStarts(year);
      ms.forEach((s, m) => {
        const x = L + s / N * Wd;
        c.save(); c.globalAlpha = 0.14 * a; c.strokeStyle = ink; c.lineWidth = 1;
        c.beginPath(); c.moveTo(x, top); c.lineTo(x, bot); c.stroke(); c.restore();
        const e = m < 11 ? ms[m + 1] : N;
        text(c, MON3[m], L + (s + e) / 2 / N * Wd, bot + 15 * u, 10 * u, 700, ink, "center", 0.7 * a);
      });
      // ticks: one per climb, stacked when repeated on the same day
      const stack = {};
      const nShow = Math.ceil(g.passList.length * ease((prog - 0.05) / 0.55));
      g.passList.forEach((e, i) => {
        if (i >= nShow) return;
        const dd = doy(e.d);
        const s = stack[dd] || 0; stack[dd] = s + 1;
        const y1 = bot - 4 * u - s * tickH, y0 = y1 - tickH + 3 * u;
        c.save();
        c.fillStyle = isRideT(e.t) ? orange : ink;
        c.fillRect(X(dd) - tickW / 2, y0, tickW, y1 - y0);
        if (e.cont) {
          c.strokeStyle = "#c98a00"; c.lineWidth = 1.8 * u;
          c.beginPath(); c.arc(X(dd), y0 - 5 * u, 3.2 * u, 0, Math.PI * 2); c.stroke();
        }
        c.restore();
      });
      c.save(); c.globalAlpha = 0.35 * a; c.strokeStyle = ink; c.lineWidth = 1;
      c.beginPath(); c.moveTo(L, bot); c.lineTo(Rr, bot); c.stroke(); c.restore();
      // legend line
      const ly = A1 - 8 * u;
      let lx = L;
      const lsz = 10 * u;
      const leg = (col, label, ring) => {
        c.save();
        if (ring) { c.strokeStyle = "#c98a00"; c.lineWidth = 1.7 * u; c.beginPath(); c.arc(lx + 4 * u, ly - 3.5 * u, 3.2 * u, 0, Math.PI * 2); c.stroke(); }
        else { c.fillStyle = col; c.fillRect(lx + 1.5 * u, ly - 9 * u, 4.5 * u, 10.5 * u); }
        c.restore();
        text(c, label, lx + 10.5 * u, ly, lsz, 600, ink, "left", 0.85 * a);
        c.font = "600 " + lsz + "px Barlow, sans-serif";
        lx += 10.5 * u + c.measureText(label).width + 10 * u;
      };
      leg(ink, g.runs + " runs"); leg(orange, g.rides + " rides");
      if (g.continued) leg(null, g.continued.passes + " to " + g.continued.label, true);
      const best = [];
      if (g.best.Run) best.push("run " + g.best.Run.time);
      if (g.best.Ride) best.push("ride " + g.best.Ride.time);
      if (best.length && !story) text(c, "best " + best.join(" · "), Rr, ly, lsz, 600, ink, "right", 0.75 * a);
    }

    // ===== B. San Vigilio: one dot per climb, month by month =====
    {
      const s = cl[1];
      const a = ease((prog - 0.3) / 0.3);
      head(0, s.name, s.sub, s.passes, "climbs", B0, a);
      const maxTop = B0 + 54 * u, bot = B1 - 36 * u;
      const colW = Wd / 12;
      const byMonth = Array.from({ length: 12 }, () => []);
      s.passList.forEach(e => byMonth[+e.d.slice(5, 7) - 1].push(e));
      const maxN = Math.max(...byMonth.map(x => x.length), 1);
      const perCol = 2;
      const rows = Math.ceil(maxN / perCol);
      const dot = Math.min(colW / (perCol + 1.1) / 2, (bot - maxTop) / (rows + 0.6) / 2);
      const top = Math.max(maxTop, bot - rows * (dot * 2.35) - 10 * u);
      const nShow = Math.ceil(s.passList.length * ease((prog - 0.35) / 0.5));
      let seen = 0;
      byMonth.forEach((arr, m) => {
        const cx0 = L + colW * m;
        c.save(); c.globalAlpha = 0.10 * a; c.fillStyle = ink;
        if (m % 2 === 0) c.fillRect(cx0 + 1 * u, top - 4 * u, colW - 2 * u, bot - top + 4 * u);
        c.restore();
        arr.forEach((e, j) => {
          seen++;
          if (seen > nShow) return;
          const r = Math.floor(j / perCol), q = j % perCol;
          const inRow = Math.min(perCol, arr.length - r * perCol);
          const x = cx0 + colW / 2 + (q - (inRow - 1) / 2) * (dot * 2.35);
          const y = bot - dot - 3 * u - r * (dot * 2.35);
          c.save();
          c.beginPath(); c.arc(x, y, dot, 0, Math.PI * 2);
          c.fillStyle = isRideT(e.t) ? orange : ink; c.fill();
          c.restore();
        });
        text(c, MON3[m], cx0 + colW / 2, bot + 15 * u, 10 * u, 700, ink, "center", 0.7 * a);
      });
      c.save(); c.globalAlpha = 0.35 * a; c.strokeStyle = ink; c.lineWidth = 1;
      c.beginPath(); c.moveTo(L, bot); c.lineTo(Rr, bot); c.stroke(); c.restore();
      const ly = B1 - 4 * u;
      let lx = L;
      c.font = "600 " + (11 * u) + "px Barlow, sans-serif";
      const leg = (col, label) => {
        c.save(); c.fillStyle = col; c.beginPath(); c.arc(lx + 4.5 * u, ly - 4 * u, 4.2 * u, 0, Math.PI * 2); c.fill(); c.restore();
        text(c, label, lx + 13 * u, ly, 11 * u, 600, ink, "left", 0.85 * a);
        lx += 13 * u + c.measureText(label).width + 14 * u;
      };
      leg(ink, s.runs + " runs"); leg(orange, s.rides + " rides");
      const best = [];
      if (s.best.Run) best.push("run " + s.best.Run.time);
      if (s.best.Ride) best.push("ride " + s.best.Ride.time);
      if (best.length && !story) text(c, "fastest " + best.join(" · "), Rr, ly, 11 * u, 600, ink, "right", 0.75 * a);
    }

    // ===== C. Sorsi e Bocconi: one hand-sketched steaming cup per coffee day (2 rows if > 8) =====
    if (so) {
      const a = ease((prog - 0.55) / 0.3);
      const days = so.days.filter(x => x.kind === "coffee");
      head(0, so.place, "Coffee stops in Bergamo", so.coffeeStopDays, "coffee days", C0, a);
      const n = days.length;
      const rows = n > 8 ? 2 : 1;
      const perRow = Math.ceil(n / rows);
      const slot = Wd / Math.max(perRow, 1);
      const availH = C1 - (C0 + 52 * u);
      const rowH = availH / rows;
      const cw = Math.min(slot * 0.44, rowH * 0.44);
      const ch = cw * 0.84;
      days.forEach((x, i) => {
        const rIdx = Math.floor(i / perRow), cIdx = i % perRow;
        const inThisRow = rIdx === rows - 1 ? n - rIdx * perRow : perRow;
        const rowLeft = L + (Wd - inThisRow * slot) / 2;
        const ai = a * clamp((prog - 0.55 - i * 0.02) / 0.25 + 0.25);
        const cx0 = rowLeft + slot * cIdx + (slot - cw) / 2 - cw * 0.06;
        const yTop = C0 + 56 * u + rIdx * rowH + 6 * u;
        c.save(); c.globalAlpha = ai;
        // rising burgundy steam squiggles
        c.strokeStyle = COL.burgundy; c.lineWidth = 1.2 * u; c.lineCap = "round";
        for (let st = 0; st < 2; st++) {
          const sx = cx0 + cw * (0.34 + st * 0.32);
          c.beginPath();
          c.moveTo(sx, yTop - 2 * u);
          c.quadraticCurveTo(sx - 2.2 * u, yTop - 5.5 * u, sx + 1 * u, yTop - 8.5 * u);
          c.stroke();
        }
        cup(c, cx0, yTop, cw, ch, orange, ink, 1.4 * u);
        c.restore();
        const lab = MON3[+x.date.slice(5, 7) - 1] + " " + (+x.date.slice(8, 10));
        text(c, lab, rowLeft + slot * (cIdx + 0.5), yTop + ch + 13 * u, 9.2 * u, 700, ink, "center", 0.82 * ai);
      });
    }
  }


  // ---------------- 7. v6 Napkin-Sketch Animated Tally ----------------
  function srng(seed) {
    let s = seed >>> 0;
    return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  }
  function skLine(c, x1, y1, x2, y2, seed, amp, prog = 1) {
    const r = srng(seed);
    const ex = x1 + (x2 - x1) * clamp(prog), ey = y1 + (y2 - y1) * clamp(prog);
    const dist = Math.hypot(ex - x1, ey - y1);
    if (dist < 0.5) return;
    const steps = Math.max(3, Math.ceil(dist / 10));
    c.beginPath();
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const jx = (i > 0 && i < steps) ? (r() - 0.5) * amp : 0;
      const jy = (i > 0 && i < steps) ? (r() - 0.5) * amp : 0;
      const x = x1 + (ex - x1) * t + jx, y = y1 + (ey - y1) * t + jy;
      if (i === 0) c.moveTo(x, y); else c.lineTo(x, y);
    }
    c.stroke();
  }
  function skCircle(c, cx, cy, rx, ry, seed, amp, prog = 1) {
    const r = srng(seed);
    const N = 32;
    const maxI = Math.max(2, Math.floor(N * clamp(prog)));
    c.beginPath();
    for (let i = 0; i <= maxI; i++) {
      const a = -Math.PI * 0.65 + (i / N) * Math.PI * 2.12;
      const dr = (r() - 0.5) * amp;
      const x = cx + Math.cos(a) * (rx + dr);
      const y = cy + Math.sin(a) * (ry + dr);
      if (i === 0) c.moveTo(x, y); else c.lineTo(x, y);
    }
    c.stroke();
  }
  function mustardBrush(c, x, y, w, h, seed, prog = 1) {
    const r = srng(seed);
    const pw = w * clamp(prog);
    if (pw < 2) return;
    c.save();
    c.strokeStyle = COL.mustard;
    c.lineCap = "round";
    for (let k = 0; k < 3; k++) {
      c.lineWidth = h * (0.44 + r() * 0.14);
      const yy = y + (k - 1) * h * 0.24;
      skLine(c, x, yy, x + pw, yy + (r() - 0.5) * h * 0.15, seed + k * 19, h * 0.14, 1);
    }
    c.restore();
  }
  function brushText(c, s, x, y, size, color, align = "left", alpha = 1, family = "Caveat Brush, Barlow, sans-serif") {
    if (alpha <= 0.004) return;
    c.save();
    c.globalAlpha = clamp(alpha);
    c.fillStyle = color;
    c.textAlign = align;
    c.textBaseline = "alphabetic";
    c.font = "400 " + size + "px " + family;
    c.fillText(String(s), x, y);
    c.restore();
  }

  // ---------------- 7. v7 Organic Oil-Pastel Napkin Tally ----------------
  const TALLY_SPRITES = {};
  const SPRITE_NAMES = ["shoe", "ribbon", "cup", "mountain", "runner", "bike", "compass"];
  const spritesReady = Promise.all(SPRITE_NAMES.map(name => new Promise(res => {
    const im = new Image();
    im.onload = () => { TALLY_SPRITES[name] = im; res(); };
    im.onerror = () => res();
    im.src = "art/sprite-" + name + ".png";
  })));

  function srng(seed) {
    let s = seed | 0;
    return () => { s = (s * 1664525 + 1013904223) | 0; return ((s >>> 0) % 10000) / 10000; };
  }

  function pastelSwipe(c, x, y, w, h, color, seed, prog = 1, angle = -0.025) {
    if (prog <= 0.01) return;
    const r = srng(seed);
    c.save();
    c.translate(x + w * 0.5, y + h * 0.5);
    c.rotate(angle);
    const pw = w * prog;
    const strokes = 11;
    for (let i = 0; i < strokes; i++) {
      const t = i / (strokes - 1);
      const yy = -h * 0.44 + t * h * 0.88 + (r() - 0.5) * h * 0.16;
      const x0 = -w * 0.5 + (r() - 0.5) * 8;
      const x1 = -w * 0.5 + pw + (r() - 0.5) * 8;
      c.strokeStyle = color;
      c.globalAlpha = 0.24 + r() * 0.34;
      c.lineWidth = Math.max(2, h * (0.16 + r() * 0.16));
      c.lineCap = "round";
      c.beginPath();
      c.moveTo(x0, yy);
      c.quadraticCurveTo((x0 + x1) * 0.5, yy + (r() - 0.5) * 5, x1, yy + (r() - 0.5) * 4);
      c.stroke();
    }
    c.restore();
  }

  function crayonRule(c, x0, y0, x1, y1, color, lw, seed, prog = 1) {
    if (prog <= 0.01) return;
    const r = srng(seed);
    const steps = 16;
    const ex = x0 + (x1 - x0) * prog;
    const ey = y0 + (y1 - y0) * prog;
    c.save();
    c.strokeStyle = color;
    c.lineCap = "round";
    for (let pass = 0; pass < 2; pass++) {
      c.globalAlpha = pass === 0 ? 0.72 : 0.35;
      c.lineWidth = lw * (pass === 0 ? 1 : 0.65);
      c.beginPath();
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const px = x0 + (ex - x0) * t + (r() - 0.5) * 1.6;
        const py = y0 + (ey - y0) * t + (r() - 0.5) * 2.1;
        if (i === 0) c.moveTo(px, py); else c.lineTo(px, py);
      }
      c.stroke();
    }
    c.restore();
  }

  function drawSprite(c, name, cx, cy, maxW, maxH, rot, alpha, scale) {
    const im = TALLY_SPRITES[name];
    if (!im || alpha <= 0.01) return;
    const s = Math.min(maxW / im.naturalWidth, maxH / im.naturalHeight) * scale;
    const dw = im.naturalWidth * s, dh = im.naturalHeight * s;
    c.save();
    c.globalAlpha = alpha;
    c.translate(cx, cy);
    c.rotate(rot);
    c.drawImage(im, -dw / 2, -dh / 2, dw, dh);
    c.restore();
  }

  function handText(c, str, x, y, size, color, align = "left", alpha = 1, family = "'Caveat Brush', Barlow, sans-serif", rot = 0) {
    if (alpha <= 0.01) return;
    c.save();
    c.globalAlpha = alpha;
    c.translate(x, y);
    if (rot) c.rotate(rot);
    c.font = "400 " + size.toFixed(1) + "px " + family;
    c.fillStyle = color;
    c.textAlign = align;
    c.textBaseline = "alphabetic";
    c.fillText(str, 0, 0);
    c.restore();
  }

  function drawTally(cv, data, p) {
    const { c, W, H, u } = setup(cv);
    const items = data.tally || [];
    const byKey = {};
    items.forEach(it => { byKey[it.id || it.key] = it; });

    const val = (k, def) => (byKey[k] ? (byKey[k].value ?? byKey[k].count ?? byKey[k].n ?? def) : def);
    const lbl = (k, def) => (byKey[k] ? byKey[k].label : def);

    // 7 organic, asymmetric poster clusters spread generously across the full linen sheet
    const clusters = [
      {
        // 1. Top-left HERO: 51 · 21K+ runs + winged pastel shoe + mustard smear
        t0: 0.00, dt: 0.16,
        draw(a, ep) {
          const n = Math.round(val("hm", 51) * ep);
          const x = W * 0.04, y = H * 0.13;
          pastelSwipe(c, x - 4*u, y - 40*u, W * 0.44, 46*u, COL.mustard, 101, ep, -0.03);
          handText(c, fmtNum(n), x + 6*u, y + 2*u, 62*u, COL.ink, "left", a, "'Caveat Brush', Barlow, sans-serif", -0.02);
          handText(c, lbl("hm", "21K+ runs"), x + 8*u, y + 24*u, 18.5*u, COL.burgundy, "left", a, "'Patrick Hand', Barlow, sans-serif");
          drawSprite(c, "shoe", W * 0.43, y - 6*u, 94*u, 84*u, -0.10, a, 0.78 + 0.22 * ep);
        }
      },
      {
        // 2. Top-right vignette: 5 · Marathons + finish ribbon
        t0: 0.11, dt: 0.15,
        draw(a, ep) {
          const n = Math.round(val("mara", 5) * ep);
          const cx = W * 0.80, y = H * 0.12;
          handText(c, fmtNum(n), cx, y, 56*u, COL.burgundy, "center", a, "'Caveat Brush', Barlow, sans-serif", 0.03);
          handText(c, lbl("mara", "Marathons"), cx, y + 21*u, 17.5*u, COL.ink, "center", a, "'Patrick Hand', Barlow, sans-serif");
          drawSprite(c, "ribbon", cx, y + 48*u, 112*u, 44*u, -0.04, a, 0.78 + 0.22 * ep);
        }
      },
      {
        // 3. Upper-mid left cozy vignette: 14 · Sorsi e Bocconi + steaming cappuccino cup
        t0: 0.22, dt: 0.16,
        draw(a, ep) {
          const n = Math.round(val("sorsi", 14) * ep);
          const y = H * 0.37;
          drawSprite(c, "cup", W * 0.16, y - 8*u, 88*u, 96*u, -0.05, a, 0.78 + 0.22 * ep);
          handText(c, fmtNum(n), W * 0.31, y - 4*u, 48*u, COL.ink, "left", a, "'Caveat Brush', Barlow, sans-serif", 0.015);
          handText(c, "Sorsi e", W * 0.31, y + 15*u, 16.5*u, COL.burgundy, "left", a, "'Patrick Hand', Barlow, sans-serif");
          handText(c, "Bocconi", W * 0.31, y + 32*u, 16.5*u, COL.burgundy, "left", a, "'Patrick Hand', Barlow, sans-serif");
        }
      },
      {
        // 4. Upper-mid right HERO: 163 · Gazzaniga -> Orezzo + mountain switchback + big mustard smear
        t0: 0.33, dt: 0.18,
        draw(a, ep) {
          const n = Math.round(val("gazz", 163) * ep);
          const x = W * 0.54, y = H * 0.36;
          pastelSwipe(c, x - 8*u, y - 40*u, W * 0.44, 48*u, COL.mustard, 404, ep, 0.025);
          handText(c, fmtNum(n), x + W * 0.20, y + 3*u, 64*u, COL.orange, "center", a, "'Caveat Brush', Barlow, sans-serif", -0.015);
          handText(c, "Gazzaniga → Orezzo", x + W * 0.20, y + 24*u, 16.5*u, COL.ink, "center", a, "'Patrick Hand', Barlow, sans-serif");
          drawSprite(c, "mountain", x + W * 0.20, y + 62*u, 120*u, 64*u, 0.02, a, 0.8 + 0.2 * ep);
        }
      },
      {
        // 5. Lower-left cluster: 56 · San Vigilio + joyful pastel runner
        t0: 0.47, dt: 0.16,
        draw(a, ep) {
          const n = Math.round(val("sv", 56) * ep);
          const y = H * 0.64;
          drawSprite(c, "runner", W * 0.15, y - 4*u, 76*u, 80*u, -0.04, a, 0.78 + 0.22 * ep);
          handText(c, fmtNum(n), W * 0.28, y - 2*u, 48*u, COL.burgundy, "left", a, "'Caveat Brush', Barlow, sans-serif", -0.02);
          handText(c, "San Vigilio", W * 0.28, y + 18*u, 17*u, COL.ink, "left", a, "'Patrick Hand', Barlow, sans-serif");
        }
      },
      {
        // 6. Lower-right cluster: 25 · 100+ km rides + spoked pastel road bike cleanly below/beside
        t0: 0.58, dt: 0.16,
        draw(a, ep) {
          const n = Math.round(val("r100", 25) * ep);
          const cx = W * 0.74, y = H * 0.65;
          handText(c, fmtNum(n), cx - 42*u, y, 48*u, COL.ink, "center", a, "'Caveat Brush', Barlow, sans-serif", 0.02);
          handText(c, "100+ km rides", cx + 22*u, y - 6*u, 16.5*u, COL.burgundy, "center", a, "'Patrick Hand', Barlow, sans-serif");
          drawSprite(c, "bike", cx + 4*u, y + 38*u, 108*u, 62*u, -0.025, a, 0.78 + 0.22 * ep);
        }
      },
      {
        // 7. Bottom center accent: 7 Countries + compass + dashed Strava orange trail
        t0: 0.70, dt: 0.16,
        draw(a, ep) {
          const n = Math.round(val("countries", 7) * ep);
          const y = H * 0.825;
          c.save();
          c.globalAlpha = a * 0.82;
          c.strokeStyle = COL.orange;
          c.lineWidth = 2.6 * u;
          c.lineCap = "round";
          c.setLineDash([8 * u, 7 * u]);
          c.beginPath();
          const xStart = W * 0.07, xEnd = W * 0.07 + W * 0.86 * ep;
          c.moveTo(xStart, y + 10 * u);
          c.bezierCurveTo(W * 0.30, y - 16 * u, W * 0.66, y + 20 * u, xEnd, y - 4 * u);
          c.stroke();
          c.restore();

          drawSprite(c, "compass", W * 0.30, y - 2*u, 74*u, 74*u, 0.08 * (1 - ep), a, 0.78 + 0.22 * ep);
          pastelSwipe(c, W * 0.41, y - 22*u, W * 0.44, 36*u, COL.mustard, 707, ep, -0.015);
          handText(c, fmtNum(n) + " countries", W * 0.44, y + 7*u, 34*u, COL.ink, "left", a, "'Caveat Brush', Barlow, sans-serif", -0.01);
        }
      }
    ];

    for (const cl of clusters) {
      const raw = clamp((p - cl.t0) / cl.dt);
      if (raw <= 0) continue;
      const ep = easeOut(raw);
      const a = clamp(raw * 2.2);
      cl.draw(a, ep);
    }

    // Grand finale hand-sketched signature band
    const fp = clamp((p - 0.84) / 0.16);
    if (fp > 0) {
      const fa = easeOut(fp);
      const fy = H * 0.925;
      crayonRule(c, W * 0.06, fy, W * 0.94, fy, COL.ink, 2.2 * u, 901, fa);
      const t = data.totals;
      const sig = fmtNum(t.km) + " km  ·  " + fmtNum(t.elev) + " m  ·  " + fmtNum(t.hours) + " h  ·  " + data.streak.days + "-day streak";
      handText(c, sig, W * 0.50, fy + 24 * u, 16.5 * u, COL.burgundy, "center", fa, "'Patrick Hand', Barlow, sans-serif");
    }
  }

  window.WrappedViz = { drawYearRing, drawMountain, drawSports, drawStream, drawRitual, drawRituals, drawTally, spritesReady, setup, text, dayOfYear, MONTHS, COL, fmtNum };
})();
