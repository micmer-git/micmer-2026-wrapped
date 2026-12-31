(() => {
  const N = 96;
  const MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
  const SPORT = { Ride: "Ride", Run: "Run", VirtualRide: "Virtual ride", BackcountrySki: "Skimo", Hike: "Hike", Swim: "Swim", OpenWaterSwim: "Open water swim", AlpineSki: "Alpine ski" };
  const SPORT_SUM = { Ride: "Cycling", Run: "Running", VirtualRide: "Virtual rides", BackcountrySki: "Skimo", Hike: "Hiking", Swim: "Swimming", AlpineSki: "Alpine ski" };

  const params = new URLSearchParams(location.search);
  const STORY = parseInt(params.get("story") || "0", 10) || 0;
  const CAPTURE = params.has("capture");
  if (STORY) document.body.classList.add("story");
  const REDUCED = !STORY && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const $ = id => document.getElementById(id);
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const easeOut = t => 1 - Math.pow(1 - t, 3);
  const easeInOut = t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  const fmtNum = n => Math.round(n).toLocaleString("en-US");
  function fmtDur(sec) {
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = Math.floor(sec % 60);
    return h > 0 ? h + ":" + String(m).padStart(2, "0") + ":" + String(s).padStart(2, "0") : m + ":" + String(s).padStart(2, "0");
  }
  function fmtDate(iso) { return MONTHS[+iso.slice(5, 7) - 1] + " " + iso.slice(8, 10); }
  function fmtLong(iso) { return MONTHS[+iso.slice(5, 7) - 1] + " " + (+iso.slice(8, 10)) + ", " + iso.slice(0, 4); }

  let data = null, items = [], keys = [];

  // ---------------- static screens ----------------
  function screensCount() { return document.querySelectorAll(".screen").length; }
  function fillBars() {
    document.querySelectorAll(".bars").forEach(b => {
      const idx = +b.closest(".screen").dataset.screen;
      b.innerHTML = "";
      for (let i = 0; i < screensCount(); i++) {
        const s = document.createElement("i");
        const f = document.createElement("b");
        f.style.width = i <= idx ? "100%" : "0";
        s.appendChild(f); b.appendChild(s);
      }
    });
  }

  function tile(label, value, unit, sub, delay, wide) {
    return '<div class="tile rv' + (wide ? " wide" : "") + '" style="--d:' + delay + 's"><span class="pill">' + label + '</span>' +
      '<div class="v">' + value + (unit ? "<small>" + unit + "</small>" : "") + '</div>' + (sub ? '<div class="s">' + sub + "</div>" : "") + "</div>";
  }

  function buildStatic() {
    const t = data.totals;
    const pill = data.pill || ("Year in motion " + data.year);
    document.title = (data.handle || data.name) + " · " + data.year + " wrapped";
    $("introPill").textContent = pill;
    // Cover title is hand-lettered in HTML
    $("introYear").textContent = data.year;
    $("introMeta").textContent = fmtNum(t.gpsTracks) + " GPS tracks · " + fmtLong(data.dateRange.start) + " – " + fmtLong(data.dateRange.end).replace(", " + data.year, "");
    ["totalsPill", "sportsPill", "journeyPill", "momentsPill", "finalePill", "morphPill"].forEach(id => $(id).textContent = pill);
    document.querySelectorAll(".foot").forEach(f => f.textContent = data.footer || "made from my Strava/Intervals data");

    $("totKm").textContent = fmtNum(t.km);
    if ($("tallyPill")) $("tallyPill").textContent = pill;
    $("finaleTitle").textContent = data.medal.cardTitle;
    buildV4Static();

    const stories = [
      ["★", "The 2026 tally", "story-tally.mp4", "story-tally.mp4 · 51 21K+ runs · 14 Sorsi · 163 Orezzo", true],
      ["1", "The year in full", "story-1.mp4", "story-1.mp4 · 1080×1920", false],
      ["2", "Sports and months", "story-2.mp4", "story-2.mp4 · 1080×1920", false],
      ["3", "The GPS journey", "story-3.mp4", "story-3.mp4 · 1080×1920", false],
      ["4", "Top moments", "story-4.mp4", "story-4.mp4 · 1080×1920", false],
      ["5", "The 2026 Paint medal", "story-5.mp4", "story-5.mp4 · 1080×1920", false],
      ["6", "Explore my GPS tracks", "story-6.mp4", "story-6.mp4 · 1080×1920", false],
    ];
    $("slist").innerHTML = stories.map(([no, n, file, sub, feat]) => '<a class="sitem' + (feat ? ' featured' : '') + '" href="' + file + '" download="' + file + '"><span class="no">' + no + '</span><span class="tt">' + n + '<small>' + sub + '</small></span><span class="go">↓</span></a>').join("");
    fillBars();
  }


  // ================= v4: visualizations, moments line, rituals, morph =================
  const VZ = window.WrappedViz;
  const vizProgress = { 1: 1, 2: 1, 5: 1 };
  const vizStart = {};
  const VIZ_DUR = 1700;
  function drawViz(screen, p) {
    if (!data || !VZ) return;
    if (screen === 1) {
      VZ.drawYearRing($("yearRing"), data, p);
      if ($("elevMtn")) VZ.drawMountain($("elevMtn"), data, p);
    } else if (screen === 2) {
      VZ.drawSports($("sportViz"), data, p);
      VZ.drawStream($("streamViz"), data, p);
    } else if (screen === 4 && data.tally) {
      const cv = $("tallyViz"); if (cv) VZ.drawTally(cv, data, p);
    }
  }
  function animateViz(screen) {
    if (STORY) return;
    if (REDUCED) { drawViz(screen, 1); return; }
    const dur = screen === 4 ? 3200 : VIZ_DUR;
    const t0 = performance.now();
    const step = now => {
      const p = clamp((now - t0) / dur);
      drawViz(screen, p);
      if (p < 1 && current === screen) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  function buildV4Static() {
    const t = data.totals;
    $("totSub").textContent = fmtNum(t.hours) + " h · " + fmtNum(t.activities) + " activities";
    $("lgStreak").textContent = fmtNum(data.streak.days) + "-day streak";
    const rest = data.viz.calendar.filter(d => d.n === 0 && d.d <= data.dateRange.end).length;
    $("lgRest").textContent = rest + (rest === 1 ? " rest day" : " rest days");
    $("lgActive").textContent = fmtNum(data.totals.activeDays) + " active days";

    // moments along the year line
    const photoFor = (date, type) => {
      const it = items.find(x => x.d === date && x.t === type && x.k && x.k.img);
      return it ? it.k.img : null;
    };
    const ms = data.moments.slice().sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
    const nDays = data.viz.calendar.length;
    const pos = ms.map(m => (VZ.dayOfYear(m.date) + 0.5) / nDays);
    // spread overlapping labels vertically while keeping order
    const gap = 1 / (ms.length + 0.2);
    const ys = pos.map(v => 0.06 + v * 0.88);
    for (let it = 0; it < 60; it++) {
      for (let i = 1; i < ys.length; i++) {
        const d = ys[i] - ys[i - 1];
        if (d < gap) { const push = (gap - d) / 2; ys[i - 1] -= push; ys[i] += push; }
      }
      ys[0] = Math.max(ys[0], 0.07); ys[ys.length - 1] = Math.min(ys[ys.length - 1], 0.88);
    }
    $("momentsLine").innerHTML = ms.map((m, i) => {
      const img = photoFor(m.date, m.type);
      const ph = img ? '<img class="ph" src="' + img + '" alt="">' : '<div class="ph"></div>';
      const big = m.kind === "marathon" ? m.time : fmtNum(m.km) + " km";
      const bigLabel = m.kind === "marathon" ? "finish time" : "+" + fmtNum(m.elev) + " m";
      const sub = m.kind === "marathon"
        ? fmtNum(m.km) + " km · +" + fmtNum(m.elev) + " m"
        : fmtDur(m.sec) + (m.note ? " · " + m.note : "");
      return '<div class="mtev rv" style="top:' + (ys[i] * 100).toFixed(2) + "%;--d:" + (0.1 + i * 0.12).toFixed(2) + 's">' +
        ph + '<div class="tx"><div class="dt">' + fmtDate(m.date) + " · " + (SPORT[m.type] || m.type) + '</div><div class="nm">' + m.label + '</div><div class="sb">' + sub + "</div></div>" +
        '<div class="big">' + big + "<small>" + bigLabel + "</small></div></div>";
    }).join("");

    // finale stats as a typographic line
    $("finaleStats").innerHTML = data.medal.cardStats.map(s => "<div><div class=\"v\">" + s.value + "</div><div class=\"l\">" + s.label + "</div></div>").join("");
    $("finaleSub").textContent = fmtNum(data.medal.tracks) + " GPS tracks, overlaid as one heatmap.";
  }

  // ---------------- morph finale ----------------
  const mcard = $("mcard");
  const mcanvas = $("morphStage");
  const mctx = mcanvas.getContext("2d");
  let MW = 0, MH = 0, MDPR = 1;
  let morphKeys = [], mPhotos = {};
  const MP = { intro: 2600, hold: 1500, morph: 2100 }; // ~3.6 s per activity
  let mClock = 0, mPlaying = false, mPaused = false, mLast = 0, mPauseIdx = -1, mPauseBlend = 0;
  function mresize() {
    const r = mcard.getBoundingClientRect();
    MW = Math.round(r.width); MH = Math.round(r.height);
    MDPR = STORY ? 1 : Math.min(window.devicePixelRatio || 1, 2);
    mcanvas.width = Math.round(MW * MDPR); mcanvas.height = Math.round(MH * MDPR);
    mctx.setTransform(MDPR, 0, 0, MDPR, 0, 0);
    if (data) renderMorph();
  }
  function buildMorph() {
    morphKeys = items.filter(it => it.k);
    const host = $("mphotos");
    host.innerHTML = ""; mPhotos = {};
    morphKeys.forEach(it => {
      if (it.k.img) {
        const d = document.createElement("div"); d.className = "photo";
        const img = document.createElement("img"); img.src = it.k.img; img.alt = ""; img.decoding = "async";
        d.appendChild(img); host.appendChild(d);
        mPhotos[it.k.i] = d;
      }
    });
    $("mintroSub").textContent = morphKeys.length + " key days, one line slowly becoming the next.";
  }
  function morphState() {
    // returns {a, b, f, introA}: shape = lerp(key a, key b, f)
    const n = morphKeys.length;
    const per = MP.hold + MP.morph;
    const t = mClock;
    const introA = t < MP.intro ? 1 : 1 - easeInOut(clamp((t - MP.intro) / 1200));
    const tt = Math.max(0, t - MP.intro * 0.6);
    const cyc = tt % (per * n);
    const i = Math.floor(cyc / per);
    const u = cyc - i * per;
    let f = u <= MP.hold ? 0 : easeInOut((u - MP.hold) / MP.morph);
    return { a: i % n, b: (i + 1) % n, f, introA, cyclePos: cyc / (per * n) };
  }
  function drawShape(pts, g, style) {
    mctx.save();
    mctx.lineCap = "round"; mctx.lineJoin = "round";
    mctx.beginPath();
    for (let i = 0; i < N; i++) {
      const x = g.cx + pts[i * 2] / 1000 * g.R, y = g.cy + pts[i * 2 + 1] / 1000 * g.R;
      if (i === 0) mctx.moveTo(x, y); else mctx.lineTo(x, y);
    }
    mctx.globalAlpha = style.alpha;
    mctx.strokeStyle = style.color; mctx.lineWidth = style.width;
    if (style.shadow) { mctx.shadowColor = style.shadow; mctx.shadowBlur = style.blur || 12; }
    mctx.stroke();
    // start dot
    mctx.shadowBlur = 0;
    mctx.fillStyle = style.color;
    mctx.beginPath(); mctx.arc(g.cx + pts[0] / 1000 * g.R, g.cy + pts[0] / 1000 * g.R, style.width * 1.25, 0, Math.PI * 2); mctx.fill();
    mctx.restore();
  }
  function renderMorph() {
    if (!data || !MW || !morphKeys.length) return;
    const n = morphKeys.length;
    mctx.setTransform(MDPR, 0, 0, MDPR, 0, 0);
    mctx.clearRect(0, 0, MW, MH);
    const st = morphState();
    let a = st.a, b = st.b, f = st.f;
    if (mPaused && mPauseIdx >= 0) { a = mPauseIdx; b = mPauseIdx; f = 0; }
    const A = morphKeys[a].p, B = morphKeys[b].p;
    const pts = new Array(N * 2);
    for (let j = 0; j < N * 2; j++) pts[j] = A[j] + (B[j] - A[j]) * f;
    const shown = f < 0.5 ? a : b;
    const it = morphKeys[shown];
    // photo: only when paused, or faintly while a key is held
    let photoA = 0;
    const target = mPaused ? 1 : 0;
    mPauseBlend += (target - mPauseBlend) * (STORY ? 1 : 0.18);
    if (Math.abs(target - mPauseBlend) < 0.01) mPauseBlend = target;
    for (const k in mPhotos) {
      const on = morphKeys[shown].k.i === +k ? 1 : 0;
      const al = on * mPauseBlend;
      mPhotos[k].style.opacity = al.toFixed(3);
      mPhotos[k].style.visibility = al > 0.002 ? "visible" : "hidden";
      photoA = Math.max(photoA, al);
    }
    const g = { cx: MW * 0.5, cy: MH * (mPaused || mPauseBlend > 0.3 ? 0.40 : 0.45), R: Math.min(MW * 0.37, MH * 0.23) };
    if (!mPaused && mPauseBlend <= 0.3) g.cy = MH * 0.49;
    if (!STORY && innerHeight <= 740 && (!mPaused && mPauseBlend <= 0.3)) {
      g.cy = MH * 0.56;
      g.R *= 0.92;
    }
    const S = STORY ? MW / 1080 : 1;
    g.R *= 1;
    mcard.classList.toggle("onphoto", photoA > 0.5);
    drawShape(pts, g, photoA > 0.2 ? { alpha: 0.96, color: "#ffffff", width: (STORY ? 9 : 4.2) * S, shadow: "rgba(0,0,0,.5)", blur: 16 * S } : { alpha: 0.98, color: "#8b1e32", width: (STORY ? 10 : 4.6) * S, shadow: "rgba(245,241,233,.95)", blur: 10 * S });

    // labels
    const pausedView = mPauseBlend;
    $("mintro").style.opacity = (st.introA * (1 - pausedView)).toFixed(3);
    const live = $("mlive");
    live.style.opacity = ((1 - st.introA) * (1 - pausedView) * (f < 0.5 ? 1 - f * 1.2 : (f - 0.5) * 1.2)).toFixed(3);
    $("mliveDate").textContent = fmtLong(morphKeys[shown].d) + " · " + (SPORT[morphKeys[shown].t] || morphKeys[shown].t);
    $("mliveTitle").textContent = morphKeys[shown].k.title;
    const mp = $("mpause");
    mp.classList.toggle("show", mPaused);
    if (mPaused) {
      const k = morphKeys[shown];
      $("mpIdx").textContent = fmtLong(k.d) + " · highlight " + k.k.i + "/" + n;
      $("mpTitle").textContent = k.k.title;
      $("mpPlace").textContent = k.k.place || "";
      $("mpStats").innerHTML = [k.km.toFixed(1) + " km", fmtDur(k.sec), k.el ? "+" + fmtNum(k.el) + " m" : "", SPORT[k.t] || k.t].filter(Boolean).map(s => "<span>" + s + "</span>").join("");
    }
    $("mhint").style.opacity = mPaused ? "0" : "0.7";
    $("mcount").textContent = (shown + 1) + " / " + n;
    $("mprogFill").style.width = (st.cyclePos * 100).toFixed(2) + "%";
  }
  function mframe(ts) {
    if (!mPlaying) return;
    const dt = mLast ? Math.min(100, ts - mLast) : 16.7;
    mLast = ts;
    if (!mPaused) mClock += dt;
    renderMorph();
    requestAnimationFrame(mframe);
  }
  function startMorph() {
    if (REDUCED && !mPaused) { mPaused = true; mPauseIdx = 0; }
    if (!mPlaying) { mPlaying = true; mLast = 0; requestAnimationFrame(mframe); }
  }
  function stopMorph() { mPlaying = false; }
  function toggleMorphPause() {
    if (!mPaused) {
      const st = morphState();
      mPauseIdx = st.f < 0.5 ? st.a : st.b;
      mPaused = true;
    } else {
      // resume from the paused activity, at the start of its hold
      const per = MP.hold + MP.morph;
      const n = morphKeys.length;
      const tt = Math.max(0, mClock - MP.intro * 0.6);
      const base = Math.floor(tt / (per * n)) * per * n;
      mClock = MP.intro * 0.6 + base + mPauseIdx * per + 200;
      mPaused = false; mPauseIdx = -1;
    }
    renderMorph();
  }
  mcard.addEventListener("click", e => {
    if (STORY) return;
    if (e.target.closest("a, button")) return;
    const r = mcard.getBoundingClientRect();
    const fx = (e.clientX - r.left) / r.width;
    if (fx < 0.26 || fx > 0.74) return; // side taps navigate
    toggleMorphPause();
  });

  // ---------------- deck navigation ----------------
  const deck = $("deck");
  const screens = Array.from(document.querySelectorAll(".screen"));
  let current = 0;
  function goTo(i) {
    i = clamp(i, 0, screens.length - 1);
    screens[i].scrollIntoView({ behavior: REDUCED ? "auto" : "smooth", block: "start" });
  }
  // Side taps: left 26% goes back, right 26% goes forward, on every screen including the journey and the finale.
  // Handled here (zones have pointer-events: none) so buttons, links and the journey centre tap keep working.
  let downX = 0, downY = 0, downT = 0;
  deck.addEventListener("pointerdown", e => { downX = e.clientX; downY = e.clientY; downT = Date.now(); });
  deck.addEventListener("click", e => {
    if (STORY) return;
    if (Math.hypot(e.clientX - downX, e.clientY - downY) > 12 || Date.now() - downT > 600) return; // swipe or long press
    if (e.target.closest("a, button, input, .sitem")) return;
    if (e.target.closest(".screen.intro, .screen.morph")) return;
    const sec = screens[current];
    const card = sec.querySelector(".card") || sec;
    const r = card.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right) return;
    const fx = (e.clientX - r.left) / r.width;
    let dir = fx < 0.26 ? -1 : fx > 0.74 ? 1 : 0;
    if (!dir) return;
    if (sec.classList.contains("journey") && e.clientY < r.top + 110) return; // highlight prev/next buttons area
    e.stopPropagation();
    e.preventDefault();
    goTo(current + dir);
  }, true);
  window.addEventListener("keydown", e => {
    if (STORY) return;
    if (e.code === "ArrowDown" || e.code === "ArrowRight" || e.code === "PageDown") { goTo(current + 1); e.preventDefault(); }
    if (e.code === "ArrowUp" || e.code === "ArrowLeft" || e.code === "PageUp") { goTo(current - 1); e.preventDefault(); }
  });

  // ---------------- journey animation ----------------
  const P = {
    intro: 1400, introFade: 900,
    ordDraw: 230, ordFade: 320,
    keyDraw: 4600, keyFade: 1300, photoIn: 1400, photoOut: 1500, textIn: 1100, textOut: 1200,
    outro: 1400
  };
  const PS = { // story 3: compressed journey, ~18 s
    intro: 600, introFade: 400,
    ordDraw: 6, ordFade: 12,
    keyDraw: 560, keyFade: 200, photoIn: 240, photoOut: 280, textIn: 200, textOut: 220,
    outro: 600
  };
  const PP = STORY ? PS : P;

  const jcard = $("jcard");
  const canvas = $("stage");
  const ctx = canvas.getContext("2d");
  const photosEl = $("photos");
  const dayEl = $("day"), hlEl = $("hl"), jhead = $("jhead");
  const pausedEl = document.querySelector(".journey .paused");
  let W = 0, H = 0, DPR = 1;
  const residue = document.createElement("canvas");
  const rctx = residue.getContext("2d");
  let residueCount = 0;
  let photoEls = {};
  let segs = [], T_TRACKS_END = 0, T_END = 0, keyTimes = [];
  let clock = 0, playing = false, paused = false, lastTs = 0, finished = false;
  let dayShown = 0, lastRenderT = null;

  function resize() {
    const r = jcard.getBoundingClientRect();
    W = Math.round(r.width); H = Math.round(r.height);
    DPR = STORY ? 1 : Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
    residue.width = canvas.width; residue.height = canvas.height;
    residueCount = 0;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    if (data) renderJourney(clock);
  }
  window.addEventListener("resize", () => { if(window.WordArt9) WordArt9.fit(); resize(); mresize(); [1, 2, 4, 6].forEach(k => drawViz(k, 1)); });

  function geom(key) {
    const s = STORY ? W / 1080 : 1;
    return { cx: W * 0.5, cy: H * (STORY ? 0.47 : 0.45), R: Math.min(W * 0.37, H * 0.23) / (key ? 1 : 1) * s / s };
  }
  function pathOf(c, pts, g, upto) {
    const n = Math.max(2, Math.min(N, upto));
    c.beginPath();
    for (let i = 0; i < n; i++) {
      const x = g.cx + (pts[i * 2] / 1000) * g.R;
      const y = g.cy + (pts[i * 2 + 1] / 1000) * g.R;
      if (i === 0) c.moveTo(x, y); else c.lineTo(x, y);
    }
    if (n < N && upto > n) {
      const f = upto - n;
      const x0 = g.cx + (pts[(n - 1) * 2] / 1000) * g.R, y0 = g.cy + (pts[(n - 1) * 2 + 1] / 1000) * g.R;
      const x1 = g.cx + (pts[n * 2] / 1000) * g.R, y1 = g.cy + (pts[n * 2 + 1] / 1000) * g.R;
      c.lineTo(x0 + (x1 - x0) * f, y0 + (y1 - y0) * f);
    }
  }
  function strokeTrack(c, pts, g, prog, style) {
    const upto = 1 + prog * (N - 1);
    c.save();
    c.lineCap = "round"; c.lineJoin = "round";
    pathOf(c, pts, g, upto);
    c.globalAlpha = style.alpha;
    c.strokeStyle = style.color;
    c.lineWidth = style.width;
    if (style.shadow) { c.shadowColor = style.shadow; c.shadowBlur = style.blur || 10; }
    c.stroke();
    if (style.head && prog < 1) {
      let idx = Math.floor(upto), hx, hy;
      if (idx >= N) { hx = pts[(N - 1) * 2]; hy = pts[(N - 1) * 2 + 1]; }
      else {
        const a = idx - 1, fr = upto - idx;
        hx = pts[a * 2] + (pts[idx * 2] - pts[a * 2]) * fr;
        hy = pts[a * 2 + 1] + (pts[idx * 2 + 1] - pts[a * 2 + 1]) * fr;
      }
      c.globalAlpha = style.alpha;
      c.fillStyle = style.headColor || "#ffffff";
      c.beginPath(); c.arc(g.cx + hx / 1000 * g.R, g.cy + hy / 1000 * g.R, style.width * 1.3, 0, Math.PI * 2); c.fill();
    }
    c.restore();
  }
  function deposit(i) {
    const it = items[i];
    const g = geom(false);
    rctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    strokeTrack(rctx, it.p, g, 1, { alpha: it.k ? 0.20 : 0.09, color: "#ffffff", width: (STORY ? 3.0 : 1.4) });
  }
  function syncResidue(count) {
    if (count < residueCount) {
      rctx.setTransform(1, 0, 0, 1, 0, 0);
      rctx.clearRect(0, 0, residue.width, residue.height);
      residueCount = 0;
    }
    while (residueCount < count) deposit(residueCount++);
  }
  function buildTimeline() {
    segs = [];
    let t = PP.intro;
    items.forEach((it, i) => {
      const key = !!it.k;
      const draw = key ? PP.keyDraw : PP.ordDraw;
      const fade = key ? PP.keyFade : PP.ordFade;
      const start = t;
      const end = start + draw;
      const fadeEnd = end + fade;
      segs.push({ i, start, draw, fade, end, fadeEnd, key });
      t = end + (key ? fade * 0.55 : fade * 0.35);
    });
    T_TRACKS_END = segs.length ? segs[segs.length - 1].fadeEnd : t;
    T_END = T_TRACKS_END + PP.outro;
    keyTimes = segs.filter(s => s.key).map(s => s.start);
  }
  function buildPhotos() {
    photosEl.innerHTML = "";
    photoEls = {};
    items.forEach(it => {
      if (it.k && it.k.img) {
        const d = document.createElement("div");
        d.className = "photo";
        const img = document.createElement("img");
        img.src = it.k.img; img.alt = "";
        img.decoding = "async";
        d.appendChild(img);
        photosEl.appendChild(d);
        photoEls[it.k.i] = { el: d, img };
      }
    });
  }
  function currentSeg(t) {
    let lo = 0, hi = segs.length - 1, ans = -1;
    while (lo <= hi) {
      const m = (lo + hi) >> 1;
      if (segs[m].start <= t) { ans = m; lo = m + 1; } else hi = m - 1;
    }
    return ans;
  }

  let lastDayText = "", lastHlKey = -1, lastCount = "";
  function renderJourney(t) {
    if (!data || !W) return;
    const dtR = lastRenderT == null ? 16.7 : Math.max(0, t - lastRenderT);
    lastRenderT = t;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.clearRect(0, 0, W, H);

    const cur = currentSeg(t);
    // residue: all segments fully faded
    let done = 0;
    for (let j = 0; j <= cur && j < segs.length; j++) if (t >= segs[j].fadeEnd) done = j + 1;
    if (t >= T_TRACKS_END) done = segs.length;
    syncResidue(done);
    const outroA = t > T_TRACKS_END ? 1 : 0;

    // draw active segments (current and previous if still fading)
    let hlAlpha = 0, hlSeg = null, dayA = 0, daySeg = null, photoA = {};
    for (let j = Math.max(0, cur - 2); j <= cur && j < segs.length; j++) {
      const s = segs[j];
      if (t >= s.fadeEnd) continue;
      const it = items[s.i];
      const prog = easeInOut(clamp((t - s.start) / s.draw));
      const fade = t <= s.end ? 1 : 1 - easeInOut(clamp((t - s.end) / s.fade));
      const g = geom(s.key);
      if (s.key) {
        const onPhoto = !!photoEls[it.k.i];
        strokeTrack(ctx, it.p, g, prog, { alpha: fade * (onPhoto ? 0.95 : 1), color: "#ffffff", width: (STORY ? 9 : 4.2), head: true, shadow: onPhoto ? "rgba(0,0,0,.45)" : null, blur: 14 });
        const tin = easeOut(clamp((t - s.start - s.draw * 0.12) / PP.textIn));
        const tout = t <= s.end ? 1 : 1 - easeInOut(clamp((t - s.end) / PP.textOut));
        const a = tin * tout;
        if (a > hlAlpha) { hlAlpha = a; hlSeg = s; }
        if (onPhoto) {
          const pin = easeInOut(clamp((t - s.start) / PP.photoIn));
          const pout = t <= s.end + s.fade * 0.3 ? 1 : 1 - easeInOut(clamp((t - s.end - s.fade * 0.3) / PP.photoOut));
          photoA[it.k.i] = Math.max(photoA[it.k.i] || 0, pin * pout);
        }
      } else {
        strokeTrack(ctx, it.p, g, prog, { alpha: fade * 0.95, color: "#ffffff", width: (STORY ? 6 : 2.8), head: true });
        const tin = clamp((t - s.start) / (s.draw * 0.6));
        const a = tin * fade;
        if (a > dayA && !s.key) { dayA = a; daySeg = s; }
      }
    }
    // residue on top? No: residue is faint, draw it first visually by compositing under: redraw order
    // (residue was drawn after clear; active tracks drawn above it already). Put residue beneath by redrawing:
    ctx.save();
    ctx.globalCompositeOperation = "destination-over";
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(residue, 0, 0);
    ctx.restore();

    // photos
    let anyPhoto = 0;
    for (const k in photoEls) {
      const a = photoA[k] || 0;
      photoEls[k].el.style.opacity = a.toFixed(3);
      photoEls[k].el.style.visibility = a > 0.002 ? "visible" : "hidden";
      anyPhoto = Math.max(anyPhoto, a);
    }
    jcard.classList.toggle("onphoto", anyPhoto > 0.5);

    // intro heading
    const introA = t < PP.intro ? 1 : 1 - easeInOut(clamp((t - PP.intro) / PP.introFade));
    jhead.style.opacity = (introA * (1 - hlAlpha)).toFixed(3);

    // day label
    const dayTarget = hlAlpha > 0.01 ? 0 : dayA;
    if (CAPTURE || STORY) {
      dayShown = dayTarget;
    } else {
      const dayK = 1 - Math.exp(-dtR / (dayTarget < dayShown ? 90 : 260));
      dayShown += (dayTarget - dayShown) * dayK;
      if (Math.abs(dayTarget - dayShown) < 0.004) dayShown = dayTarget;
      if (hlAlpha > 0.01) dayShown = 0;
    }
    if (daySeg) {
      const it = items[daySeg.i];
      const txt = fmtDate(it.d) + "|" + it.t;
      if (txt !== lastDayText) {
        lastDayText = txt;
        $("dayDate").textContent = fmtDate(it.d);
        $("daySport").textContent = (SPORT[it.t] || it.t) + " · " + it.km.toFixed(1) + " km · " + fmtDur(it.sec);
      }
    }
    dayEl.style.opacity = dayShown.toFixed(3);

    // highlight label
    if (hlSeg) {
      const it = items[hlSeg.i];
      if (it.k.i !== lastHlKey) {
        lastHlKey = it.k.i;
        $("hlIdx").textContent = fmtDate(it.d) + " · highlight " + it.k.i + "/" + keys.length;
        $("hlTitle").textContent = it.k.title;
        $("hlPlace").textContent = it.k.place || "";
        $("hlStats").innerHTML = [it.km.toFixed(1) + " km", fmtDur(it.sec), it.el ? "+" + fmtNum(it.el) + " m" : "", SPORT[it.t] || it.t].filter(Boolean).map(s => "<span>" + s + "</span>").join("");
      }
    }
    hlEl.style.opacity = hlAlpha.toFixed(3);
    hlEl.style.transform = "translateY(" + ((1 - hlAlpha) * 18).toFixed(1) + "px)";

    // counter
    const shownIdx = cur < 0 ? 0 : Math.min(items.length, done + 1);
    const it = items[Math.max(0, Math.min(items.length - 1, cur))];
    const ctxt = cur < 0 ? "" : fmtNum(it.cKm) + " km so far";
    if (ctxt !== lastCount) { lastCount = ctxt; $("jcount").textContent = ctxt; }
    $("jprogFill").style.width = (clamp(t / T_TRACKS_END) * 100).toFixed(2) + "%";
  }

  function frame(ts) {
    if (!playing) return;
    const dt = lastTs ? Math.min(100, ts - lastTs) : 16.7;
    lastTs = ts;
    if (!paused) clock += dt;
    if (clock >= T_END) { clock = T_END; finished = true; }
    renderJourney(clock);
    if (finished) { playing = false; return; }
    requestAnimationFrame(frame);
  }
  function startJourney(restart) {
    if (REDUCED) { clock = T_END; renderJourney(clock); return; }
    if (restart || finished) { clock = 0; finished = false; dayShown = 0; lastRenderT = null; }
    if (!playing) { playing = true; lastTs = 0; requestAnimationFrame(frame); }
  }
  function stopJourney() { playing = false; }
  function setPaused(p) { paused = p; pausedEl.classList.toggle("show", paused && !finished); }

  jcard.addEventListener("click", e => {
    if (e.target.closest("button")) return;
    if (finished) { startJourney(true); return; }
    setPaused(!paused);
  });
  function jumpKey(dir) {
    const nexts = keyTimes.filter(k => dir > 0 ? k > clock + 50 : k < clock - 800);
    const target = dir > 0 ? nexts[0] : nexts[nexts.length - 1];
    if (target == null) { if (dir < 0) clock = 0; return; }
    clock = target + PP.keyDraw * 0.9; finished = false; dayShown = 0; lastRenderT = null;
    renderJourney(clock);
    startJourney(false);
  }
  $("btnPrev").addEventListener("click", () => jumpKey(-1));
  $("btnNext").addEventListener("click", () => jumpKey(1));

  // observe screens
  const seen = new Set();
  const io = new IntersectionObserver(entries => {
    entries.forEach(en => {
      const i = +en.target.dataset.screen;
      if (en.isIntersecting && en.intersectionRatio > 0.55) {
        current = i;
        en.target.classList.add("in");
        const firstSeen = !seen.has(i);
        seen.add(i);
        if (i === 3) startJourney(false); else stopJourney();
        stopMorph();
        if ((i === 1 || i === 2 || i === 4) && firstSeen) animateViz(i);
        else if (i === 1 || i === 2 || i === 4) drawViz(i, 1);
      }
    });
  }, { root: deck, threshold: [0.55] });

  // ---------------- story rendering ----------------
  const SDUR = { 1: 14000, 2: 14000, 3: 0, 4: 15000, 5: 14000, 6: 0, 7: 14000 };
  function rv(el, p) {
    const e = easeOut(clamp(p));
    el.style.opacity = e.toFixed(3);
    el.style.transform = "translateY(" + ((1 - e) * 40).toFixed(1) + "px)";
  }
  function storyReveal(section, t, start, step) {
    const els = section.querySelectorAll(".rv");
    els.forEach((el, i) => rv(el, (t - start - i * step) / 700));
  }
  function countUp(el, target, p, fmt) {
    el.textContent = (fmt || fmtNum)(target * easeOut(clamp(p)));
  }
  function renderStory(t) {
    const sec = document.querySelector('.screen[data-screen="' + storyScreen() + '"]');
    if (STORY === 1) {
      storyReveal(sec, t, 200, 160);
      countUp($("totKm"), data.totals.km, (t - 500) / 2200);
      drawViz(1, clamp((t - 600) / 7000));
    } else if (STORY === 2) {
      storyReveal(sec, t, 200, 200);
      drawViz(2, clamp((t - 500) / 7000));
    } else if (STORY === 3) {
      renderJourney(t);
    } else if (STORY === 4) {
      storyReveal(sec, t, 200, 180);
    } else if (STORY === 6) {
      fitExplorer();
      const e=explorerFrame.contentWindow.explore;
      if(e&&e.storyRender)e.storyRender(t);
    } else if (STORY === 7) {
      storyReveal(sec, t, 150, 150);
      drawViz(4, clamp((t - 450) / 10800));
    } else if (STORY === 5) {
      storyReveal(sec, t, 200, 260);
      const m = sec.querySelector(".medalwrap");
      const p = easeOut(clamp((t - 300) / 1800));
      const s = 0.55 + 0.45 * p;
      m.style.transform = "scale(" + s.toFixed(3) + ") rotate(" + ((1 - p) * -14).toFixed(2) + "deg)";
      m.style.opacity = p.toFixed(3);
    }
  }
  function storyScreen() { return [0, 1, 2, 3, 5, 6, 7, 4][STORY]; }

  // ---------------- share ----------------
  async function share() {
    const msg = $("shareMsg");
    try {
      const r = await fetch("medal-share.jpg");
      const blob = await r.blob();
      const file = new File([blob], "medal-share.jpg", { type: "image/jpeg" });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: data.name + " · " + data.year, text: fmtNum(data.totals.km) + " km in " + data.year });
        return;
      }
      if (navigator.share) { await navigator.share({ title: data.name + " · " + data.year, url: location.href.split("#")[0] }); return; }
      msg.textContent = "Sharing isn't available here. Download the share card instead.";
    } catch (e) {
      if (e && e.name !== "AbortError") msg.textContent = "Sharing isn't available here. Download the share card instead.";
    }
  }

  const explorerFrame=$("inlineExplorer");
  let fitExplorer=()=>{};
  if(STORY){
    explorerFrame.src="explore.html?embed=1&story=1";
    fitExplorer=()=>{
      const p=explorerFrame.parentElement;
      if(!p.clientWidth||!p.clientHeight)return;
      const scale=p.clientWidth/432;
      explorerFrame.style.width="432px";
      explorerFrame.style.height=(p.clientHeight/scale)+"px";
      explorerFrame.style.transform="scale("+scale+")";
      explorerFrame.style.transformOrigin="0 0";
    };
    fitExplorer();window.addEventListener("resize",fitExplorer);
  }
  async function explorerReady(){
    for(let i=0;i<200;i++){
      try{
        const e=explorerFrame.contentWindow&&explorerFrame.contentWindow.explore;
        if(e&&explorerFrame.contentWindow.location.search.includes("embed=1")===true &&
           (!STORY||explorerFrame.contentWindow.location.search.includes("story=1"))){
          await e.ready;return e;
        }
      }catch(err){}
      await new Promise(r=>setTimeout(r,50));
    }
    throw new Error("Explorer did not load");
  }
  $("btnExplore").addEventListener("click",e=>{e.preventDefault();goTo(7);});
  document.querySelectorAll("[data-desk]").forEach(b=>b.addEventListener("click",()=>goTo(+b.dataset.desk)));

  async function boot() {
    const r = await fetch("data.json");
    data = await r.json();
    items = data.items;
    keys = items.filter(it => it.k);
    $("jheadSub").textContent = fmtNum(data.totals.gpsTracks) + " GPS tracks, " + keys.length + " days slowed down.";
    buildStatic();
    buildPhotos();
    buildTimeline();
    buildMorph();
    resize();
    mresize();
    if (VZ && VZ.spritesReady) await VZ.spritesReady;
    [1, 2, 4].forEach(k => drawViz(k, STORY ? 0 : 1));
    try { await Promise.all([document.fonts.load("italic 900 100px Barlow"),document.fonts.load("800 20px Barlow"),WordArt9.load()]); await document.fonts.ready; } catch(e) {}
    $("coverSummary").innerHTML = [
      [fmtNum(data.totals.km),"kilometres"],
      [fmtNum(data.totals.hours),"hours"],
      [fmtNum(data.totals.activities),"activities"],
      [fmtNum(data.streak.days),"days in a row"]
    ].map(([v,l])=>"<div><b>"+v+"</b><span>"+l+"</span></div>").join("");
    const makeWordArt=()=>{
      const A=window.WordArt9;
      A.render($("introHello"),[["Michele's year","arc","chrome"],["in motion","wave","fire"]]);
      A.render($("introYear"),[String(data.year)],"inflate","gold");
      A.render(document.querySelector(".totals .lead"),["Your year, in full."],"perspective","blue");
      A.render(document.querySelector(".sports .lead"),["Collecting sports."],"inflate","green");
      A.render(document.querySelector(".tally .lead"),["The 2026 tally."],"arc","red");
      A.render(document.querySelector(".moments .lead"),["The days that stood out."],"wave","purple");
      A.render($("finaleTitle"),["Michele Merelli · 2026"],"slant","chrome");
      A.fit();
    };
    makeWordArt();
    await WordArt9.ready();

    await Promise.all(Object.values(photoEls).map(p => p.img.decode().catch(() => {})));
    $("btnShare").addEventListener("click", share);
    $("btnReplayAll").addEventListener("click", () => { goTo(0); });
    if ($("btnTallyReplay")) $("btnTallyReplay").addEventListener("click", () => { animateViz(4); });

    if (STORY) {
      const sec = document.querySelector('.screen[data-screen="' + storyScreen() + '"]');
      sec.classList.add("active");
      sec.classList.add("in");
      resize();
      mresize();
      if (STORY === 6) await explorerReady();
      const dur = STORY === 3 ? T_END + 600 : STORY === 6 ? 16000 : SDUR[STORY];
      renderStory(0);
      WordArt9.fit();
      window.wrapped = { duration: dur, renderAt(ms) { renderStory(ms); }, tracksEnd: T_TRACKS_END };
      document.body.dataset.ready = "1";
      return;
    }

    WordArt9.fit();
    screens.forEach(s => io.observe(s));
    screens[0].classList.add("in");
    renderJourney(0);
    const hash = location.hash || "";
    if (/^#s=([0-9])$/.test(hash)) {
      const i = +hash.slice(3);
      setTimeout(() => { screens[i].scrollIntoView({ behavior: "auto" }); }, 50);
    } else if (/^#key=([0-9]+)$/.test(hash)) {
      const kn = parseInt(hash.slice(5), 10);
      const s = segs.find(s => s.key && items[s.i].k.i === kn);
      screens[3].scrollIntoView({ behavior: "auto" });
      if (s) { clock = s.start + s.draw * 0.92; setPaused(true); startJourney(false); }
    }
    window.wrapped = { duration: T_END, keyTimes, seekJourney(ms) { clock = ms; renderJourney(clock); }, goTo,
      morph: { pause: toggleMorphPause, seek(ms) { mClock = ms; renderMorph(); }, state() { return { clock: mClock, paused: mPaused, idx: mPauseIdx, st: morphState() }; } } };
    document.body.dataset.ready = "1";
  }
  window.DesktopNav9 = {
    go: i => goTo(i),
    count: () => screens.length,
    current: () => current
  };
  boot();
})();
