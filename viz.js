/* v4 visualizations: every figure is read from data.json (viz, rituals, sports, items). */
(() => {
  const MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
  const MON1 = ["J","F","M","A","M","J","J","A","S","O","N","D"];
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const easeOut = t => 1 - Math.pow(1 - t, 3);
  const easeInOut = t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  const fmtNum = n => Math.round(n).toLocaleString("en-US");
  const FONT = "Barlow, 'Helvetica Neue', Arial, sans-serif";
  const COL = {
    ink: "#0b0b0b", orange: "#fc5200", yellow: "#ffd233", lilac: "#e8cef9", mint: "#e2f5d3",
    ride: "#fc5200", run: "#0b0b0b", other: "#8d6bb0"
  };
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
    text(c, "+" + fmtNum(total * prog) + " m", right, top - 12 * u, 22 * u, 900, "#ffffff", "right", la);
    text(c, "= " + data.viz.everest.times.toFixed(1) + " × EVEREST", right, top + 4 * u, 11 * u, 700, "#ffffff", "right", la, 0.08);
  }

  // ---------------- 3. sport bubbles + start-time clock ----------------
  function drawSports(cv, data, p) {
    const { c, W, H, u } = setup(cv);
    const sports = data.sports;
    const clock = data.viz.clock;
    // layout: bubbles on the left ~ 58% width, clock on the right
    const clockCx = W * 0.735, clockCy = H * 0.50;
    const clockR = Math.min(W * 0.225, H * 0.40);
    // bubbles: circle packing by area ~ km, simple vertical stack of the two big ones + small row
    const maxKm = Math.max(...sports.map(s => s.km), 1);
    const Rmax = Math.min(W * 0.27, H * 0.33);
    const rad = s => Math.max(5 * u, Rmax * Math.sqrt(s.km / maxKm));
    const big = sports.slice(0, 2), small = sports.slice(2);
    const bp = easeOut(clamp(p / 0.7));
    const placed = [];
    if (big[0]) placed.push({ s: big[0], x: W * 0.30, y: H * 0.36, r: rad(big[0]) });
    if (big[1]) {
      const r0 = placed[0].r, r1 = rad(big[1]);
      placed.push({ s: big[1], x: W * 0.30 - r0 * 0.15, y: placed[0].y + r0 + r1 + 4 * u, r: r1 });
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
      text(c, fmtNum(s.km), q.x, q.y + (i === 0 ? 4 : 2) * u, (i === 0 ? 40 : 28) * u, 900, tc, "center", la);
      text(c, "KM", q.x, q.y + (i === 0 ? 20 : 16) * u, (i === 0 ? 12 : 10) * u, 700, tc, "center", 0.9 * la, 0.1);
      text(c, (SPORT_SUM[s.sport] || s.sport).toUpperCase(), q.x, q.y - (i === 0 ? 30 : 18) * u, (i === 0 ? 14 : 12) * u, 800, tc, "center", la, 0.08);
      text(c, s.count + "× · " + s.hours.toFixed(1) + " h", q.x, q.y + (i === 0 ? 36 : 29) * u, (i === 0 ? 12 : 10.5) * u, 600, tc, "center", 0.9 * la);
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
        const slot = (W * 0.56) / row.length;
        row.forEach((s, i) => {
          const x = W * 0.03 + slot * (i + 0.5);
          const r = Math.max(4 * u, Rmax * 0.42 * Math.sqrt(s.km / maxKm)) * bp;
          c.save(); c.beginPath(); c.arc(x, y - 16 * u, r, 0, Math.PI * 2); c.fillStyle = COL.orange; c.globalAlpha = 0.85; c.fill(); c.restore();
          text(c, fmtNum(s.km) + " km", x, y + 4 * u, 10.5 * u, 800, COL.ink, "center", la);
          text(c, (SPORT_SUM[s.sport] || s.sport), x, y + 16 * u, 9.5 * u, 600, COL.ink, "center", 0.8 * la);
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
    text(c, "START TIMES · 24 H", clockCx, clockCy - clockR - 26 * u, 10 * u, 800, COL.ink, "center", 0.9 * clamp(p * 2), 0.1);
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

  window.WrappedViz = { drawYearRing, drawMountain, drawSports, drawStream, drawRitual, setup, text, dayOfYear, MONTHS, COL, fmtNum };
})();
