/* v4 visualizations: every figure is read from data.json (viz, rituals, sports, items). */
(() => {
  const MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
  const MON1 = ["J","F","M","A","M","J","J","A","S","O","N","D"];
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const easeOut = t => 1 - Math.pow(1 - t, 3);
  const easeInOut = t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  const fmtNum = n => Math.round(n).toLocaleString("en-US");
  const FONT = "Barlow, 'Helvetica Neue', Arial, sans-serif";
  const COL = { orange: "#fc5200", ink: "#1d2a4d", white: "#ffffff", linen: "#f6f0ea", mustard: "#e2a829", burgundy: "#9b1d2e", lilac: "#f6f0ea", yellow: "#f5e6c8", mint: "#f4efe6", peach: "#e8dfd2", sky: "#d8e4ef", muted: "#586178", ride: "#fc5200", run: "#1d2a4d", other: "#8d6bb0" };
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
    c.strokeStyle = COL.ink; c.lineWidth = bandOut - bandIn; c.lineCap = "butt";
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
      if (d.n === 0) { len = 3 * u; color = "#ffffff"; alpha = 0.55 * appear; }
      else {
        len = (6 * u + Math.sqrt(d.km / maxKm) * (maxLen - 6 * u));
        color = inStreak ? "#ffffff" : COL.yellow;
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
      text(c, MON1[m], x, y + 3.5 * u, 10 * u, 700, "#ffffff", "center", 0.8 * clamp(p * 2));
      c.save(); c.globalAlpha = 0.35 * clamp(p * 2); c.strokeStyle = "#fff"; c.lineWidth = 1;
      c.beginPath(); c.moveTo(cx + Math.cos(a) * (r0 - 11 * u), cy + Math.sin(a) * (r0 - 11 * u));
      c.lineTo(cx + Math.cos(a) * (r0 - 1 * u), cy + Math.sin(a) * (r0 - 1 * u)); c.stroke(); c.restore();
    }
    // centre type
    const ca = clamp((p - 0.25) / 0.5);
    text(c, fmtNum(st.days), cx, cy + 6 * u, 62 * u, 900, "#ffffff", "center", ca);
    text(c, "DAYS IN A ROW", cx, cy + 26 * u, 11 * u, 700, "#ffffff", "center", 0.95 * ca, 0.12);
    const sd = MONTHS[+st.start.slice(5, 7) - 1] + " " + (+st.start.slice(8, 10));
    const ed = MONTHS[+st.end.slice(5, 7) - 1] + " " + (+st.end.slice(8, 10));
    text(c, sd + " – " + ed, cx, cy + 42 * u, 12 * u, 600, "#ffffff", "center", 0.85 * ca);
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

  function drawTally(cv, data, p) {
    const { c, W, H, u } = setup(cv);
    const rows = data.tally || [];
    const prog = clamp(p);
    const navy = COL.ink, burg = COL.burgundy, must = COL.mustard, ora = COL.orange;
    const L = 8 * u, Rr = W - 8 * u, Wd = Rr - L;
    const footH = 66 * u;
    const topY = 6 * u;
    const listH = H - footH - topY;
    const n = rows.length || 1;
    const rowH = listH / n;

    // 7 choreographed rows: each starts staggered across p in [0.00 .. 0.76]
    rows.forEach((row, idx) => {
      const t0 = idx * 0.095;
      const lp = clamp((prog - t0) / 0.16);
      if (lp <= 0.001) return;
      const e = easeOut(lp);
      const yc = topY + rowH * (idx + 0.5);
      const ySlide = (1 - e) * 14 * u;
      const yy = yc + ySlide;

      // Subtle hand-sketched divider line below each row except last
      if (idx < n - 1) {
        c.save();
        c.globalAlpha = 0.14 * e;
        c.strokeStyle = navy;
        c.lineWidth = 1.1 * u;
        skLine(c, L, topY + rowH * (idx + 1), Rr, topY + rowH * (idx + 1), 100 + idx * 7, 1.4 * u, e);
        c.restore();
      }

      // Accent treatment behind/around the big number (left col: L .. L + 74*u)
      const numCx = L + 36 * u;
      const numVal = Math.round(row.count * easeOut(clamp(lp * 1.15)));
      const numStr = String(numVal);

      if (row.accent === "mustard") {
        c.save(); c.globalAlpha = 0.85 * e;
        mustardBrush(c, L + 2 * u, yy - 4 * u, 68 * u, 24 * u, 300 + idx * 13, clamp(lp * 1.4));
        c.restore();
      } else if (row.accent === "burgundy") {
        c.save(); c.globalAlpha = 0.92 * e;
        c.strokeStyle = burg; c.lineWidth = 2.4 * u; c.lineCap = "round";
        skCircle(c, numCx, yy - 3 * u, 26 * u, 21 * u, 400 + idx * 17, 2.2 * u, clamp((lp - 0.1) / 0.75));
        c.restore();
      } else if (row.accent === "orange") {
        c.save(); c.globalAlpha = 0.88 * e;
        c.strokeStyle = ora; c.lineWidth = 2.8 * u; c.lineCap = "round";
        skLine(c, L + 8 * u, yy + 14 * u, L + 64 * u, yy + 13 * u, 500 + idx * 11, 2.0 * u, clamp(lp * 1.25));
        c.restore();
      } else {
        // navy accent: mustard crayon dot beside number
        c.save(); c.globalAlpha = 0.9 * e;
        c.fillStyle = must;
        c.beginPath(); c.arc(L + 6 * u, yy - 13 * u, 4.5 * u, 0, Math.PI * 2); c.fill();
        c.restore();
      }

      const numCol = row.accent === "orange" ? ora : (row.accent === "burgundy" ? burg : navy);
      const numSz = (row.count >= 100 ? 34 : 38) * u;
      brushText(c, numStr, numCx, yy + 9 * u, numSz, numCol, "center", e);

      // Middle column: handwritten title + subtitle
      const midX = L + 82 * u;
      brushText(c, row.label, midX, yy - 1 * u, 21 * u, navy, "left", e);
      brushText(c, row.sub, midX, yy + 15 * u, 12.2 * u, row.accent === "burgundy" ? burg : COL.muted, "left", 0.95 * e, "Patrick Hand, Barlow, sans-serif");

      // Right column: unique live-animated hand-drawn visual tally! (Rr - 86*u .. Rr)
      const vx0 = Rr - 86 * u, vx1 = Rr, vw = vx1 - vx0;
      const vp = clamp((lp - 0.12) / 0.88);
      c.save();
      c.globalAlpha = e;
      c.lineCap = "round";
      c.lineJoin = "round";

      if (row.icon === "shoe") {
        // 51 real tally marks in 10 groups of 5 (2 rows of 5 groups) + 1 single mark!
        const totalTicks = Math.round(row.count * vp);
        const gw = vw / 5.2, gh = 13 * u;
        for (let t = 0; t < totalTicks; t++) {
          const g = Math.floor(t / 5), k = t % 5;
          const gr = g < 5 ? 0 : 1, gc = g < 5 ? g : (g - 5);
          const gx = vx0 + gc * gw + (gr === 1 && g === 10 ? 2 * u : 0);
          const gy = yy - 13 * u + gr * (gh + 6 * u);
          c.strokeStyle = k === 4 ? ora : navy;
          c.lineWidth = (k === 4 ? 1.8 : 1.4) * u;
          if (k < 4) {
            const tx = gx + k * 3.1 * u;
            c.beginPath(); c.moveTo(tx, gy); c.lineTo(tx - 0.6 * u, gy + gh); c.stroke();
          } else {
            c.beginPath(); c.moveTo(gx - 1.5 * u, gy + gh - 1 * u); c.lineTo(gx + 11 * u, gy + 1 * u); c.stroke();
          }
        }
      } else if (row.icon === "tape") {
        // 5 hand-drawn burgundy/mustard marathon medal stamps
        const shown = Math.ceil(row.count * vp);
        const step = vw / 5;
        for (let k = 0; k < shown; k++) {
          const mx = vx0 + step * (k + 0.5), my = yy + 1 * u;
          const isRace = k < 3;
          // ribbon
          c.strokeStyle = isRace ? burg : navy; c.lineWidth = 1.6 * u;
          c.beginPath(); c.moveTo(mx - 4 * u, my - 14 * u); c.lineTo(mx, my - 6 * u); c.lineTo(mx + 4 * u, my - 14 * u); c.stroke();
          // medal disc
          c.fillStyle = isRace ? must : COL.linen;
          c.beginPath(); c.arc(mx, my + 2 * u, 6.2 * u, 0, Math.PI * 2); c.fill();
          c.strokeStyle = isRace ? burg : navy; c.lineWidth = 1.5 * u; c.stroke();
        }
      } else if (row.icon === "cup") {
        // 14 miniature hand-sketched orange coffee cups in 2 rows of 7 with steam
        const shown = Math.ceil(row.count * vp);
        const per = 7, cw = 8.5 * u, ch = 7.5 * u, gapX = vw / per;
        for (let k = 0; k < shown; k++) {
          const rr = Math.floor(k / per), cc = k % per;
          const cx = vx0 + cc * gapX + (gapX - cw) / 2;
          const cy = yy - 12 * u + rr * 16 * u;
          // steam
          c.strokeStyle = burg; c.lineWidth = 1 * u;
          c.beginPath(); c.moveTo(cx + cw * 0.5, cy - 1 * u); c.lineTo(cx + cw * 0.55, cy - 4 * u); c.stroke();
          cup(c, cx, cy, cw, ch, ora, navy, 1.1 * u);
        }
      } else if (row.icon === "mtn") {
        // Hand-drawn mountain switchback climbing up to a burgundy summit flag
        const pts = [[0, 14], [0.22, 4], [0.34, 8], [0.62, -10], [0.76, -5], [0.94, -16], [1, -12]];
        c.strokeStyle = navy; c.lineWidth = 2 * u;
        c.beginPath();
        const segs = pts.length - 1;
        const fSeg = vp * segs;
        for (let i = 0; i < pts.length; i++) {
          const x = vx0 + pts[i][0] * vw, y = yy + pts[i][1] * u;
          if (i === 0) c.moveTo(x, y);
          else if (i <= fSeg) c.lineTo(x, y);
          else if (i - 1 < fSeg) {
            const f = fSeg - (i - 1);
            const px = vx0 + pts[i - 1][0] * vw, py = yy + pts[i - 1][1] * u;
            c.lineTo(px + (x - px) * f, py + (y - py) * f);
          }
        }
        c.stroke();
        if (vp > 0.85) {
          const fx = vx0 + 0.94 * vw, fy = yy - 16 * u;
          c.strokeStyle = burg; c.lineWidth = 1.6 * u;
          c.beginPath(); c.moveTo(fx, fy); c.lineTo(fx, fy - 9 * u); c.stroke();
          c.fillStyle = ora;
          c.beginPath(); c.moveTo(fx, fy - 9 * u); c.lineTo(fx + 7 * u, fy - 6.5 * u); c.lineTo(fx, fy - 4 * u); c.closePath(); c.fill();
        }
      } else if (row.icon === "dots") {
        // 56 blooming orange & navy dots in a compact hill cluster
        const shown = Math.ceil(row.count * vp);
        const cols = 14;
        for (let k = 0; k < shown; k++) {
          const cc = k % cols, rr = Math.floor(k / cols);
          const dx = vx0 + (cc + 0.5) * (vw / cols);
          const arch = Math.sin((cc / (cols - 1)) * Math.PI) * 7 * u;
          const dy = yy + 12 * u - rr * 5.2 * u - arch;
          c.fillStyle = k % 2 === 0 ? ora : navy;
          c.beginPath(); c.arc(dx, dy, 1.9 * u, 0, Math.PI * 2); c.fill();
        }
      } else if (row.icon === "wheel") {
        // Spinning hand-drawn bicycle wheel
        const wcx = vx0 + vw * 0.55, wcy = yy, wr = 15 * u;
        const rot = vp * Math.PI * 2.5;
        c.strokeStyle = navy; c.lineWidth = 2.2 * u;
        skCircle(c, wcx, wcy, wr, wr, 777, 1.2 * u, Math.min(1, vp * 1.4));
        c.strokeStyle = ora; c.lineWidth = 1.2 * u;
        for (let sp = 0; sp < 8; sp++) {
          const a = rot + (sp / 8) * Math.PI * 2;
          c.beginPath(); c.moveTo(wcx, wcy); c.lineTo(wcx + Math.cos(a) * (wr - 1.5 * u), wcy + Math.sin(a) * (wr - 1.5 * u)); c.stroke();
        }
        c.fillStyle = must; c.beginPath(); c.arc(wcx, wcy, 2.8 * u, 0, Math.PI * 2); c.fill();
      } else if (row.icon === "pins") {
        // Dashed route arc linking 7 country pins
        const shown = Math.ceil(row.count * vp);
        const pts = [];
        for (let k = 0; k < 7; k++) {
          const x = vx0 + 5 * u + (k / 6) * (vw - 10 * u);
          const y = yy + Math.sin(k * 1.35) * 9 * u;
          pts.push([x, y]);
        }
        c.save(); c.setLineDash([3 * u, 3 * u]); c.strokeStyle = navy; c.lineWidth = 1.3 * u;
        c.beginPath();
        for (let k = 0; k < shown; k++) { if (k === 0) c.moveTo(pts[k][0], pts[k][1]); else c.lineTo(pts[k][0], pts[k][1]); }
        c.stroke(); c.restore();
        for (let k = 0; k < shown; k++) {
          c.fillStyle = k === 0 ? ora : (k % 2 === 0 ? burg : must);
          c.beginPath(); c.arc(pts[k][0], pts[k][1], 3.3 * u, 0, Math.PI * 2); c.fill();
          c.strokeStyle = navy; c.lineWidth = 1 * u; c.stroke();
        }
      }
      c.restore();
    });

    // ===== Grand Finale Signature Band (p in 0.76 .. 1.0) =====
    const fp = easeOut(clamp((prog - 0.74) / 0.24));
    if (fp > 0.005) {
      const fy = H - footH + 10 * u;
      c.save();
      c.globalAlpha = 0.9 * fp;
      mustardBrush(c, L + 6 * u, fy + 22 * u, Wd - 12 * u, 20 * u, 909, fp);
      c.restore();
      const summary = fmtNum(data.totals.km) + " KM  ·  +" + fmtNum(data.totals.elev) + " M  ·  " + data.streak.days + "-DAY STREAK";
      text(c, summary, W / 2, fy + 28 * u, 16.5 * u, 900, navy, "center", fp, 0.03);
      const sub = data.viz.everest.times.toFixed(1) + " × Everest  ·  " + fmtNum(data.totals.gpsTracks) + " GPS tracks  ·  Jan 1 – Dec 30";
      brushText(c, sub, W / 2, fy + 48 * u, 14 * u, burg, "center", 0.95 * fp, "Patrick Hand, Barlow, sans-serif");
    }
  }

  window.WrappedViz = { drawYearRing, drawMountain, drawSports, drawStream, drawRitual, drawRituals, drawTally, setup, text, dayOfYear, MONTHS, COL, fmtNum };
})();
