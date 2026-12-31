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
  const spritesReady = window.Paint10.ready;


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


  const F9 = "Barlow, Arial, sans-serif";
  const C9 = ["#e64a00","#000080","#008080","#8b1e32","#7a4ca8","#a06d00","#17669a"];
  function t9(c,s,x,y,size,color="#101010",weight=600,align="left",maxW=0){
    s=String(s); c.save();
    let f=size;
    c.font=weight+" "+f+"px "+F9;
    if(maxW>0){const m=c.measureText(s).width;if(m>maxW){f=f*maxW/m;c.font=weight+" "+f+"px "+F9;}}
    c.fillStyle=color;c.textAlign=align;c.textBaseline="middle";c.fillText(s,x,y);c.restore();
    return f;
  }
  function bevel9(c,x,y,w,h,fill="#ffffff",sunken=true,u=1){
    c.save();c.fillStyle=fill;c.fillRect(x,y,w,h);
    const b=Math.max(1,1.5*u);
    c.fillStyle=sunken?"#808080":"#ffffff";c.fillRect(x,y,w,b);c.fillRect(x,y,b,h);
    c.fillStyle=sunken?"#ffffff":"#404040";c.fillRect(x,y+h-b,w,b);c.fillRect(x+w-b,y,b,h);
    c.restore();
  }
  function icon9(c,name,cx,cy,s,color){
    const aliases={route:"compass",streak:"flame",dots:"tree",wheel:"bike",tape:"ribbon",pins:"globe",run:"shoe",bars:"folder"};
    const im=window.Paint10&&window.Paint10.images[aliases[name]||name];
    if(!im||!im.complete||!im.naturalWidth)return;
    const k=Math.min(s/im.naturalWidth,s/im.naturalHeight),w=im.naturalWidth*k,h=im.naturalHeight*k;
    c.save();c.imageSmoothingEnabled=false;
    c.drawImage(im,cx-w/2,cy-h/2,w,h);c.restore();
  }

  function spray10(c,cx,cy,rx,ry,color,count,seed,u){
    let s=seed*9301+49297;
    const rnd=()=>{s=(s*16807)%2147483647;return (s-1)/2147483646;};
    c.save();c.fillStyle=color;
    for(let i=0;i<count;i++){
      const a=rnd()*Math.PI*2,r=Math.sqrt(rnd());
      const x=cx+Math.cos(a)*rx*r,y=cy+Math.sin(a)*ry*r;
      const z=(rnd()>.8?1.8:1)*u;
      c.fillRect(x,y,z,z);
    }
    c.restore();
  }

  function cell9(c,it,x,y,w,h,u,i,p){
    const a=clamp((p-i*.065)/.18);
    if(a<=0)return;
    const e=easeOut(a),col=it.color||C9[i%C9.length];
    c.save();c.globalAlpha=a;
    const compact=h<92*u;
    const pad=Math.min(12*u,w*.06);
    const icon=Math.min(w*.28,h*.46,54*u);
    const ix=x+w-pad-icon/2, iy=y+h*.36;
    icon9(c,it.icon||"bars",ix,iy,icon,col);
    const num=typeof it.value==="number" ? (it.prefix||"")+(it.decimal?it.value.toFixed(1):fmtNum(Math.round(it.value*(STORY9?.999999:1)))) : String(it.value);
    const shown=typeof it.value==="number" && !it.decimal ? (it.prefix||"")+fmtNum(Math.round(it.value*e))+(it.suffix||"") : num;
    const full=typeof it.value==="number" && !it.decimal ? (it.prefix||"")+fmtNum(it.value)+(it.suffix||"") : num;
    let fs=Math.min(48*u,h*.43);
    c.font="800 "+fs+"px "+F9;
    const avail=w-pad*2-icon-6*u;
    const mw=c.measureText(full).width;
    if(mw>avail)fs*=avail/mw;
    const cy=y+h*.36;
    t9(c,shown,x+pad,cy,fs,col,800);
    const labelY=y+h*(it.sub?.65:.70);
    t9(c,it.label,x+pad,labelY,Math.min(16*u,h*.19),"#111",700,"left",w-pad*2);
    if(it.sub){
      const fs=Math.min(12*u,h*.15);
      c.font="500 "+fs+"px "+F9;
      if(c.measureText(it.sub).width>w-pad*2 && h>110*u){
        const tokens=String(it.sub).split(" · ");
        let lines=[];
        let current="";
        tokens.forEach(tok=>{
          const candidate=current?current+" · "+tok:tok;
          if(current && c.measureText(candidate).width>w-pad*2){lines.push(current);current=tok;}
          else current=candidate;
        });
        if(current)lines.push(current);
        if(lines.length===2){
          t9(c,lines[0],x+pad,y+h*.78,fs,"#444",500,"left",w-pad*2);
          t9(c,lines[1],x+pad,y+h*.78+fs*1.25,fs,"#444",500,"left",w-pad*2);
        }else if(lines.length===3){
          lines.forEach((ln,j)=>t9(c,ln,x+pad,y+h*.75+j*fs*1.08,fs*.94,"#444",500,"left",w-pad*2));
        }else t9(c,it.sub,x+pad,y+h*.82,fs,"#444",500,"left",w-pad*2);
      }else t9(c,it.sub,x+pad,y+h*.82,fs,"#444",500,"left",w-pad*2);
    }
    c.restore();
  }
  const STORY9=false;

  function sheet9(c,W,u){
    c.fillStyle="#fff";c.fillRect(0,0,W,0);
  }

  function grid9(c,items,x,y,w,h,u,p,cols=2){
    const rows=Math.ceil(items.length/cols),cw=w/cols,ch=h/rows;
    items.forEach((it,i)=>{
      const r=Math.floor(i/cols),k=i%cols;
      cell9(c,it,x+k*cw,y+r*ch,cw,ch,u,i,p);
    });
    c.save();c.strokeStyle="#c7c7c7";c.lineWidth=Math.max(1,u);c.setLineDash([2*u,3*u]);
    for(let r=1;r<rows;r++){c.beginPath();c.moveTo(x+6*u,y+r*ch);c.lineTo(x+w-6*u,y+r*ch);c.stroke();}
    for(let k=1;k<cols;k++){c.beginPath();c.moveTo(x+k*cw,y+8*u);c.lineTo(x+k*cw,y+h-8*u);c.stroke();}
    c.restore();
  }

  function section9(c,label,x,y,w,u,right=""){
    c.fillStyle="#000080";c.fillRect(x,y,w,23*u);
    const g=c.createLinearGradient(x,y,x+w,y);g.addColorStop(0,"#000080");g.addColorStop(1,"#1084d0");
    c.fillStyle=g;c.fillRect(x,y,w,23*u);
    t9(c,label,x+8*u,y+12*u,12*u,"#fff",700,"left",right?w*.57:w-16*u);
    if(right)t9(c,right,x+w-8*u,y+12*u,11*u,"#fff",600,"right",w*.40);
  }

  function drawYearRing(cv,data,p){
    const {c,W,H}=setup(cv); const u=Math.min(W/390,H/730);
    const t=data.totals;
    c.fillStyle="#fff";c.fillRect(0,0,W,H);
    const q=clamp(p/.55);
    const items=[
      {value:t.km,label:"kilometres",icon:"route",color:"#d94800"},
      {value:t.hours,label:"hours moving",icon:"clock",color:"#000080"},
      {value:t.activities,label:"activities",icon:"pulse",color:"#008080"},
      {value:t.elev,label:"metres climbed",sub:data.viz.everest.times.toFixed(1)+" × Everest",icon:"mtn",color:"#8b1e32"},
      {value:t.activeDays,label:"active days",icon:"calendar",color:"#000080"},
      {value:data.streak.days,label:"days in a row",sub:fmtDay9(data.streak.start)+" – "+fmtDay9(data.streak.end),icon:"streak",color:"#d94800"}
    ];
    const gh=H*.665;
    grid9(c,items,0,0,W,gh,u,q,2);
    const y0=gh+10*u;
    section9(c,"Every day of "+data.year,0,y0,W,u,fmtNum(t.activeDays)+" active days");
    const cal=data.viz.calendar;
    const top=y0+31*u,bottom=H-34*u;
    // Twelve monthly rows, up to 31 days across: square cells like a Windows calendar.
    const left=43*u,right=W-9*u;
    const cw=(right-left)/31;
    const ch=(bottom-top)/12;
    const size=Math.min(cw-1.4*u,ch-1.4*u);
    const sizeX=Math.min(cw-1.4*u,Math.max(size,cw*.9));
    const sizeY=Math.min(ch-1.4*u,Math.max(size,cw*1.45));
    const max=Math.max(...cal.map(d=>d.km),1);
    for(let m=0;m<12;m++)t9(c,MONTHS[m],left-7*u,top+(m+.5)*ch,Math.min(10.5*u,ch*.78),"#444",600,"right",left-9*u);
    const prog=clamp((p-.25)/.75);
    cal.forEach((d,i)=>{
      const m=+d.d.slice(5,7)-1,day=+d.d.slice(8,10)-1;
      const x=left+day*cw+(cw-sizeX)/2,y=top+m*ch+(ch-sizeY)/2;
      let fill="#eeeeee";
      if(d.d>data.dateRange.end)fill="#f7f7f7";
      else if(d.n>0){
        const v=Math.sqrt(d.km/max);
        fill=v>.72?"#b83200":v>.48?"#fc4c02":v>.25?"#ff914d":"#ffc49e";
      }
      c.globalAlpha=i/cal.length<=prog?1:.18;
      c.fillStyle=fill;c.fillRect(x,y,Math.max(1,sizeX),Math.max(1,sizeY));
    });
    c.globalAlpha=1;
    const ly=H-16*u;
    const rest=cal.filter(d=>d.n===0&&d.d<=data.dateRange.end).length;
    t9(c,rest+(rest===1?" rest day":" rest days")+" · one square per day",8*u,ly,11*u,"#333",600,"left",W*.55);
    let lx=W-8*u-5*13*u;
    t9(c,"less",lx-6*u,ly,10.5*u,"#555",500,"right");
    ["#eeeeee","#ffc49e","#ff914d","#fc4c02","#b83200"].forEach((f,i)=>{c.fillStyle=f;c.fillRect(lx+i*13*u,ly-5*u,10*u,10*u);});
  }
  function fmtDay9(s){return MONTHS[+s.slice(5,7)-1]+" "+(+s.slice(8,10));}


  function drawSports(cv,data,p){
    const {c,W,H}=setup(cv);const u=Math.min(W/390,H/390);
    c.fillStyle="#fff";c.fillRect(0,0,W,H);
    const sp=data.sports.filter(s=>s.km>0);
    const icons={Ride:"bike",Run:"run",VirtualRide:"virtual",BackcountrySki:"ski",Hike:"hike",Swim:"swim",AlpineSki:"ski"};
    const topH=H*.34,cw=W/2;
    sp.slice(0,2).forEach((s,i)=>{
      cell9(c,{value:s.km,label:(SPORT_SUM[s.sport]||s.sport)+" · km",sub:s.count+"× · "+Math.round(s.hours)+" h",icon:icons[s.sport],color:i===0?"#d94800":"#000080"},i*cw,0,cw,topH,Math.min(u*1.35,topH/100),i,clamp(p/.7));
    });
    const rest=sp.slice(2);
    const y0=topH, avail=H*.43, rh=avail/rest.length;
    const max=Math.max(...rest.map(s=>s.km),1);
    c.fillStyle="#c7c7c7";c.fillRect(6*u,topH,W-12*u,Math.max(1,u));
    rest.forEach((s,i)=>{
      const a=clamp((p-.1-i*.06)/.25);c.save();c.globalAlpha=a;
      const y=y0+i*rh+rh/2,col=C9[(i+2)%C9.length];
      icon9(c,icons[s.sport]||"bars",18*u,y,Math.min(20*u,rh*.72),col);
      t9(c,SPORT_SUM[s.sport]||s.sport,36*u,y,Math.min(13*u,rh*.48),"#111",600,"left",W*.25);
      const bx=W*.37,bw=W*.36;
      bevel9(c,bx,y-5*u,bw,10*u,"#f0f0f0",true,.6*u);
      const fill=(bw-3*u)*s.km/max*easeOut(a);
      c.fillStyle=col;
      for(let x=0;x<fill;x+=7*u)c.fillRect(bx+1.5*u+x,y-3*u,Math.min(5*u,fill-x),6*u);
      t9(c,fmtNum(s.km)+" km",W-8*u,y,Math.min(13*u,rh*.48),col,700,"right",W*.23);
      c.restore();
    });
    const clock=data.viz.clock,early=clock.filter(a=>a.s<480).length;
    const by=H*.80;
    c.fillStyle="#f3f3f3";c.fillRect(0,by,W,H-by);
    const a=clamp((p-.45)/.35);c.save();c.globalAlpha=a;
    t9(c,Math.round(early/Math.max(1,clock.length)*100)+"%",10*u,by+(H-by)*.35,Math.min(30*u,(H-by)*.43),"#000080",800);
    t9(c,"started before 08:00",10*u,by+(H-by)*.76,Math.min(11.5*u,(H-by)*.2),"#333",600,"left",W*.39);
    const bins=Array(24).fill(0);
    clock.forEach(v=>bins[Math.min(23,Math.floor(v.s/60))]++);
    const bm=Math.max(...bins,1),bx=W*.45,bw=W*.52,base=H-16*u,bh=(H-by)-27*u;
    bins.forEach((n,i)=>{
      const h=bh*n/bm*easeOut(a);
      c.fillStyle=i<8?"#000080":"#fc4c02";
      c.fillRect(bx+i*bw/24,base-h,Math.max(1,bw/24-1.5*u),h);
    });
    [0,8,16,23].forEach(i=>t9(c,String(i).padStart(2,"0"),bx+(i+.5)*bw/24,H-7*u,9*u,"#444",600,"center"));
    c.restore();
  }

  function drawStream(cv,data,p){
    const {c,W,H}=setup(cv);const u=Math.min(W/390,H/210);
    c.fillStyle="#fff";c.fillRect(0,0,W,H);
    const ms=data.viz.monthSports;
    const layers=[
      {label:"Cycling",color:"#fc4c02",f:k=>k==="Ride"},
      {label:"Running",color:"#000080",f:k=>k==="Run"},
      {label:"Other sports",color:"#008080",f:k=>k!=="Ride"&&k!=="Run"}
    ];
    const vals=ms.map(m=>layers.map(l=>Object.entries(m.km).reduce((s,[k,v])=>s+(l.f(k)?v:0),0)));
    const totals=vals.map(v=>v.reduce((a,b)=>a+b,0)),max=Math.max(...totals,1);
    let lx=8*u;
    layers.forEach(l=>{
      c.fillStyle=l.color;c.fillRect(lx,9*u,9*u,9*u);
      t9(c,l.label,lx+13*u,14*u,11*u,"#222",600);
      c.font="600 "+11*u+"px "+F9;lx+=30*u+c.measureText(l.label).width;
    });
    const left=7*u,right=W-7*u,top=43*u,base=H-23*u,step=(right-left)/12;
    c.save();c.strokeStyle="#dedede";c.lineWidth=Math.max(1,u);
    for(let i=0;i<=2;i++){const y=base-(base-top)*i/2;c.beginPath();c.moveTo(left,y);c.lineTo(right,y);c.stroke();}
    c.restore();
    const e=easeOut(clamp(p));
    vals.forEach((v,i)=>{
      let y=base;const w=step*.66,x=left+i*step+(step-w)/2;
      v.forEach((n,j)=>{const h=(base-top)*n/max*e;c.fillStyle=layers[j].color;c.fillRect(x,y-h,w,h);y-=h;});
      t9(c,MON1[i],x+w/2,H-11*u,11*u,"#222",700,"center");
    });
    const bi=data.bigMonth.m-1;
    if(e>.8){
      const x=left+(bi+.5)*step,y=base-(base-top)*totals[bi]/max*e;
      t9(c,MONTHS[bi]+" · "+fmtNum(data.bigMonth.km)+" km",x,Math.max(31*u,y-11*u),11.5*u,"#111",700,bi<2?"left":bi>9?"right":"center",W*.5);
    }
  }

  function drawTally(cv,data,p){
    const {c,W,H}=setup(cv);const u=Math.min(W/390,H/650);
    c.save();
    c.fillStyle="#008080";c.fillRect(0,0,W,H);
    c.fillStyle="#168d8c";
    for(let y=3*u,row=0;y<H;y+=12*u,row++)for(let x=(row%2?3:9)*u;x<W;x+=12*u)c.fillRect(x,y,2*u,2*u);
    const by={};(data.tally||[]).forEach(it=>by[it.id]=it);
    const keys=["hm","mara","sorsi","gazz","sv","r100"];
    const themes=[
      {sky:"#a9e4ff",ground:"#e87932",bar:"#000080",num:"#e43b00",deco:"flag",file:".bmp"},
      {sky:"#fff0a8",ground:"#55b84b",bar:"#800080",num:"#000080",deco:"ribbon"},
      {sky:"#ffd9c4",ground:"#b87545",bar:"#800000",num:"#a00000",deco:"heart"},
      {sky:"#9fddff",ground:"#3daa45",bar:"#006000",num:"#006020",deco:"tree"},
      {sky:"#ffe7a0",ground:"#70b83c",bar:"#000080",num:"#800080",deco:"sun"},
      {sky:"#c4f1ed",ground:"#808080",bar:"#800000",num:"#0000a8",deco:"cloud"}
    ];
    const top=4*u,footer=29*u,countryH=H*.158;
    const gh=H-footer-countryH-top-4*u;
    const gapX=7*u,gapY=8*u;
    const cw=(W-10*u-gapX)/2,ch=(gh-2*gapY)/3;

    keys.forEach((key,i)=>{
      const it=by[key],th=themes[i];
      const a=clamp((p-i*.085)/.18);
      if(a<=0)return;
      const e=easeOut(a);
      const row=Math.floor(i/2),col=i%2;
      const x=4*u+col*(cw+gapX);
      const y=top+row*(ch+gapY)+(1-e)*12*u;
      const w=cw,h=ch-2*u;
      c.save();c.globalAlpha=a;
      c.fillStyle="#005959";c.fillRect(x+3*u,y+3*u,w,h);
      bevel9(c,x,y,w,h,"#c0c0c0",false,u*1.3);
      const tx=x+3*u,ty=y+3*u,tw=w-6*u,tht=Math.min(22*u,h*.17);
      const g=c.createLinearGradient(tx,0,tx+tw,0);g.addColorStop(0,th.bar);g.addColorStop(1,"#1084d0");
      c.fillStyle=g;c.fillRect(tx,ty,tw,tht);
      t9(c,it.label,tx+5*u,ty+tht/2+.5*u,Math.min(13.5*u,tht*.66),"#ffffff",700,"left",tw-23*u);
      bevel9(c,tx+tw-15*u,ty+3*u,12*u,tht-6*u,"#c0c0c0",false,.5*u);
      t9(c,"×",tx+tw-9*u,ty+tht/2,10*u,"#000",700,"center");

      const bx=tx,byy=ty+tht+3*u,bw=tw;
      const subH=Math.min(34*u,h*.23);
      const bh=h-(byy-y)-subH-4*u;
      c.save();c.beginPath();c.rect(bx,byy,bw,bh);c.cursor=0;c.clip();
      c.fillStyle=th.sky;c.fillRect(bx,byy,bw,bh);
      c.fillStyle=th.ground;
      c.beginPath();c.moveTo(bx,byy+bh*.80);
      for(let j=0;j<=12;j++){const xx=bx+bw*j/12;c.lineTo(xx,byy+bh*(.73+.06*Math.sin(j*.9+i*1.7)));}
      c.lineTo(bx+bw,byy+bh);c.lineTo(bx,byy+bh);c.closePath();c.fill();

      if(key==="hm"){
        c.strokeStyle="#fff";c.lineWidth=1.5*u;
        for(let j=0;j<2;j++){c.beginPath();c.moveTo(bx,byy+bh*(.84+j*.1));c.lineTo(bx+bw,byy+bh*(.81+j*.1));c.stroke();}
      }else if(key==="mara"){
        const cols=["#ff0000","#0000ff","#00a000","#ff00ff","#ff8000"];
        for(let j=0;j<30;j++){
          c.fillStyle=cols[j%cols.length];
          const xx=bx+((j*47+13)%97)/97*bw,yy=byy+((j*29+7)%89)/89*bh*.72;
          c.fillRect(xx,yy,2.5*u,(j%2?4:2.5)*u);
        }
      }else if(key==="sorsi"){
        c.strokeStyle="#f2bba3";c.lineWidth=u;
        for(let xx=bx;xx<bx+bw;xx+=13*u){c.beginPath();c.moveTo(xx,byy);c.lineTo(xx,byy+bh*.75);c.stroke();}
        for(let yy=byy;yy<byy+bh*.74;yy+=13*u){c.beginPath();c.moveTo(bx,yy);c.lineTo(bx+bw,yy);c.stroke();}
      }else if(key==="r100"){
        c.fillStyle="#6d6d6d";c.fillRect(bx,byy+bh*.76,bw,bh*.24);
        c.fillStyle="#ffff80";
        for(let xx=bx+4*u;xx<bx+bw;xx+=22*u)c.fillRect(xx,byy+bh*.9,12*u,2*u);
      }
      spray10(c,bx+bw*.73,byy+bh*.47,bw*.26,bh*.43,key==="sorsi"?"#ffffff":"rgba(255,255,255,.85)",85,i+2,u);

      const right=i%2===0;
      const artS=Math.min(bw*.49,bh*.94);
      const artX=right?bx+bw-artS*.52-3*u:bx+artS*.52+3*u;
      const icon=key==="sv"?"boots":it.icon;
      icon9(c,icon,artX,byy+bh*.51,artS);
      // Small companion doodle in the upper corner of the drawing side.
      const decoS=Math.min(25*u,bh*.30);
      if(key==="gazz"||key==="sv"||key==="r100"||key==="mara"){
        icon9(c,th.deco,right?bx+bw-decoS*.65:bx+decoS*.65,byy+decoS*.62,decoS);
        icon9(c,icon,artX+(right?-5:5)*u,byy+bh*.59,artS*.86);
      }

      const numX=right?bx+8*u:bx+bw-8*u;
      const align=right?"left":"right";
      const full=fmtNum(it.count),shown=fmtNum(Math.round(it.count*e));
      let fs=Math.min(57*u,bh*.62);
      const nf='px "WA Slab", Barlow, sans-serif';
      c.font=fs+nf;
      const maxN=bw-artS-15*u;
      if(c.measureText(full).width>maxN)fs*=maxN/c.measureText(full).width;
      c.font=fs+nf;c.textAlign=align;c.textBaseline="middle";c.lineJoin="round";
      const ny=byy+bh*.46;
      c.strokeStyle="#151515";c.lineWidth=5*u;
      c.strokeText(shown,numX+2.5*u,ny+3*u);
      c.fillStyle="#151515";c.fillText(shown,numX+2.5*u,ny+3*u);
      c.strokeText(shown,numX,ny);
      c.fillStyle="#ffffff";c.lineWidth=2.4*u;c.strokeStyle="#ffffff";c.strokeText(shown,numX,ny);
      c.fillStyle=th.num;c.fillText(shown,numX,ny);
      c.restore();

      const sy=byy+bh+1*u;
      c.fillStyle="#fffff4";c.fillRect(bx,sy,bw,y+h-3*u-sy);
      const avail=bw-10*u;
      let lines=[String(it.sub)];
      let sf=Math.min(11.5*u,subH*.46);
      c.font="600 "+sf+"px "+F9;
      if(c.measureText(it.sub).width>avail){
        const tokens=String(it.sub).split(" · ");
        lines=[];let cur="";
        tokens.forEach(tok=>{
          const next=cur?cur+" · "+tok:tok;
          if(cur&&c.measureText(next).width>avail){lines.push(cur);cur=tok;}else cur=next;
        });
        if(cur)lines.push(cur);
      }
      const mid=(sy+y+h-3*u)/2;
      sf=Math.min(sf,(subH-3*u)/(lines.length*1.12));
      lines.forEach((ln,j)=>t9(c,ln,bx+5*u,mid+(j-(lines.length-1)/2)*sf*1.12,sf,"#202020",600,"left",avail));
      c.restore();
    });

    const countries=by.countries;
    const a=clamp((p-.60)/.20);
    if(a>0){
      c.save();c.globalAlpha=a;
      const x=4*u,y=top+gh+gapY+1*u,w=W-10*u,h=countryH-gapY-2*u;
      c.fillStyle="#005959";c.fillRect(x+3*u,y+3*u,w,h);
      bevel9(c,x,y,w,h,"#c0c0c0",false,u*1.3);
      const tt=Math.min(20*u,h*.25);
      const g=c.createLinearGradient(x,0,x+w,0);g.addColorStop(0,"#000080");g.addColorStop(1,"#1084d0");
      c.fillStyle=g;c.fillRect(x+3*u,y+3*u,w-6*u,tt);
      t9(c,"Countries",x+9*u,y+3*u+tt/2,13*u,"#fff",700);
      const iy=y+6*u+tt,ih=y+h-3*u-iy;
      c.fillStyle="#d8f4ff";c.fillRect(x+3*u,iy,w-6*u,ih);
      spray10(c,x+w*.8,iy+ih/2,w*.2,ih*.5,"#ffffff",100,19,u);
      t9(c,fmtNum(Math.round(countries.count*easeOut(a))),x+12*u,iy+ih/2,Math.min(46*u,ih*.78),"#000080",800);
      const entries=String(countries.sub).split(" · ");
      const left=x+48*u,right=x+w-ih-8*u;
      const cols=4,rows=Math.ceil(entries.length/cols),cw2=(right-left)/cols;
      const flagCols={
        "Italy":["#009246","#ffffff","#ce2b37"],
        "India":["#ff9933","#ffffff","#138808"],
        "Nepal":["#dc143c","#003893"],
        "Azerbaijan":["#00b5e2","#ef3340","#509e2f"],
        "FR":["#0055a4","#ffffff","#ef4135"],
        "DE":["#000000","#dd0000","#ffce00"],
        "CH":["#da291c"]
      };
      entries.forEach((name,j)=>{
        const col=j<4?j:j-4,row=j<4?0:1;
        const xx=left+col*cw2,yy=iy+(row+.5)*ih/Math.max(1,rows);
        const fw=Math.min(25*u,cw2-12*u),fh=Math.min(13*u,ih*.27);
        const fx=xx+(cw2-fw)/2,fy=yy-fh*.95;
        const fl=flagCols[name]||["#008080"];
        c.save();
        if(name==="Nepal"){
          c.beginPath();c.moveTo(fx+fw*.3,fy);c.lineTo(fx+fw*.75,fy+fh*.5);c.lineTo(fx+fw*.48,fy+fh*.5);c.lineTo(fx+fw*.8,fy+fh);c.lineTo(fx+fw*.3,fy+fh);c.closePath();
          c.fillStyle="#dc143c";c.fill();c.strokeStyle="#003893";c.lineWidth=u;c.stroke();
        }else{
          const vertical=["Italy","FR"].includes(name);
          fl.forEach((f,k)=>{c.fillStyle=f;if(vertical)c.fillRect(fx+fw*k/fl.length,fy,fw/fl.length+.3,fh);else c.fillRect(fx,fy+fh*k/fl.length,fw,fh/fl.length+.3);});
          if(name==="CH"){c.fillStyle="#fff";c.fillRect(fx+fw/2-1.5*u,fy+2*u,3*u,fh-4*u);c.fillRect(fx+fw/2-5*u,fy+fh/2-1.5*u,10*u,3*u);}
          if(name==="India"){c.fillStyle="#000080";c.fillRect(fx+fw/2-u,fy+fh/2-u,2*u,2*u);}
          if(name==="Azerbaijan"){c.fillStyle="#fff";c.fillRect(fx+fw*.45,fy+fh*.43,3*u,2*u);}
          c.strokeStyle="#333";c.lineWidth=.8*u;c.strokeRect(fx,fy,fw,fh);
        }
        c.restore();
        t9(c,name,xx+cw2/2,yy+fh*.55,Math.min(11*u,ih*.23),"#111",700,"center",cw2-3*u);
      });
      icon9(c,"globe",x+w-3*u-ih/2,iy+ih/2,ih*.94);
      c.restore();
    }

    const f=clamp((p-.78)/.18),t=data.totals;
    c.save();c.globalAlpha=f;
    const fy=H-footer+3*u;
    bevel9(c,4*u,fy,W-9*u,footer-6*u,"#c0c0c0",false,u);
    t9(c,fmtNum(t.km)+" km · "+fmtNum(t.elev)+" m · "+fmtNum(t.hours)+" h · "+data.streak.days+"-day streak",W/2,fy+(footer-6*u)/2,12.5*u,"#000080",700,"center",W-22*u);
    c.restore();
    c.restore();
  }

  window.WrappedViz = { drawYearRing, drawMountain, drawSports, drawStream, drawRitual, drawRituals, drawTally, spritesReady, setup, text, dayOfYear, MONTHS, COL, fmtNum };
})();
