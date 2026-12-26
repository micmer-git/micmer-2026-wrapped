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
    $("introHello").innerHTML = "Hey <b>" + data.name.split(" ")[0] + "</b>,<br>" + data.year + " looked like this";
    $("introYear").textContent = data.year;
    $("introMeta").textContent = fmtNum(t.gpsTracks) + " GPS tracks · " + fmtLong(data.dateRange.start) + " – " + fmtLong(data.dateRange.end).replace(", " + data.year, "");
    ["totalsPill", "sportsPill", "journeyPill", "momentsPill", "finalePill"].forEach(id => $(id).textContent = pill);
    document.querySelectorAll(".foot").forEach(f => f.textContent = data.footer || "made from my Strava/Intervals data");

    $("totKm").textContent = fmtNum(t.km);
    $("totTiles").innerHTML =
      tile("Moving time", fmtNum(t.hours), "h", "hours on the move", .2) +
      tile("Activities", fmtNum(t.activities), "", fmtNum(t.gpsTracks) + " with a GPS track", .3) +
      tile("Climbing", fmtNum(t.elev), "m", "metres of elevation gain", .4) +
      tile("Active days", fmtNum(t.activeDays), "", "days with an activity", .5) +
      tile("Longest streak", fmtNum(data.streak.days), "days", "in a row, " + fmtDate(data.streak.start) + " – " + fmtDate(data.streak.end), .6, true);

    const maxKm = Math.max(...data.sports.map(s => s.km), 1);
    $("sportRows").innerHTML = data.sports.map((s, i) =>
      '<div class="srow"><div class="nm">' + (SPORT_SUM[s.sport] || s.sport) + "<em>" + s.count + "× · " + s.hours.toFixed(1) + ' h</em></div>' +
      '<div class="bar"><i style="--w:' + Math.max(2, s.km / maxKm * 100).toFixed(1) + "%;--d:" + (0.3 + i * 0.12).toFixed(2) + 's"></i></div>' +
      '<div class="km">' + fmtNum(s.km) + "<small>km</small></div></div>").join("");
    const maxM = Math.max(...data.months.map(m => m.km), 1);
    $("mchart").innerHTML = data.months.map((m, i) => '<div class="m' + (m.m === data.bigMonth.m ? " top" : "") + '"><i style="--h:' + Math.max(3, m.km / maxM * 100).toFixed(1) + "%;--d:" + (0.5 + i * 0.06).toFixed(2) + 's"></i></div>').join("");
    $("mlabels").innerHTML = data.months.map(m => "<span>" + MONTHS[m.m - 1][0] + "</span>").join("");
    $("mnote").textContent = "Biggest month: " + MONTHS[data.bigMonth.m - 1] + ", " + fmtNum(data.bigMonth.km) + " km in " + data.bigMonth.n + " activities.";

    const photoFor = (date, type) => {
      const it = items.find(x => x.d === date && x.t === type && x.k && x.k.img);
      return it ? it.k.img : null;
    };
    const row = (m, i, kind) => {
      const img = photoFor(m.date, m.type);
      const left = img ? '<img class="th" src="' + img + '" alt="">' : '<div class="badge">' + (kind === "marathon" ? "42K" : fmtNum(m.km)) + "</div>";
      const big = kind === "marathon" ? m.time + "<small>finish time</small>" : fmtNum(m.km) + " km<small>" + fmtNum(m.elev) + " m climbed</small>";
      const sub = [fmtLong(m.date), kind === "marathon" ? fmtNum(m.elev) + " m climbed" : fmtDur(m.sec), m.note].filter(Boolean).join(" · ");
      return '<div class="mrow rv" style="--d:' + (0.1 + i * 0.1).toFixed(2) + 's">' + left + '<div class="tx"><div class="l">' + m.label + '</div><div class="s">' + sub + '</div></div><div class="big">' + big + "</div></div>";
    };
    const mar = data.moments.filter(m => m.kind === "marathon");
    const rid = data.moments.filter(m => m.kind !== "marathon");
    $("marathons").innerHTML = mar.map((m, i) => row(m, i, "marathon")).join("");
    $("rides").innerHTML = rid.map((m, i) => row(m, i + mar.length, "ride")).join("");

    $("finaleTitle").textContent = data.medal.cardTitle;
    $("finaleSub").textContent = fmtNum(data.medal.tracks) + " GPS tracks, all overlaid in one square.";
    $("finaleTiles").innerHTML =
      tile("Distance", fmtNum(t.km), "km", "", 0) +
      tile("Moving time", fmtNum(t.hours), "h", "", 0) +
      tile("Activities", fmtNum(t.activities), "", "", 0) +
      tile("Climbing", fmtNum(t.elev), "m", "", 0);

    // rituals
    if (data.rituals) {
      $("ritualsPill").textContent = pill;
      const ML = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"];
      const short = iso => MONTHS[+iso.slice(5, 7) - 1] + " " + (+iso.slice(8, 10));
      const strip = months => {
        const mx = Math.max(...months, 1);
        return '<div class="rstrip">' + months.map(v => '<div class="m' + (v === mx ? " top" : "") + '"><i style="--h:' + (v / mx * 100).toFixed(1) + '%;height:calc(var(--h) * 1)"></i></div>').join("") + '</div>'
          + '<div class="rlabels">' + ML.map(m => '<span>' + m + '</span>').join("") + '</div>';
      };
      $("ritualClimbs").innerHTML = data.rituals.climbs.map((c, ci) => {
        const best = [];
        if (c.best.Run) best.push("run " + c.best.Run.time);
        if (c.best.Ride) best.push("ride " + c.best.Ride.time);
        const cont = c.continued ? " · " + c.continued.passes + " continued to " + c.continued.label : "";
        return '<div class="rclimb rv" style="--d:' + (0.1 + ci * 0.15) + 's"><span class="pill">' + (ci === 0 ? "Climb ritual" : "City climb") + '</span>'
          + '<div class="rhead"><div><div class="nm">' + c.name + '</div><div class="sb">' + c.sub + '</div></div><div class="big">' + c.passes + '<small>climbs</small></div></div>'
          + '<div class="rsplit"><span><b>' + c.runs + '</b>runs</span><span><b>' + c.rides + '</b>rides</span><span><b>' + fmtNum(c.elevTotal) + '</b>m climbed</span></div>'
          + '<div class="rmeta">' + short(c.first) + " – " + short(c.last) + " · fastest " + best.join(", ") + cont + '</div>'
          + strip(c.months) + '</div>';
      }).join("");
      const so = data.rituals.sorsi;
      if (so) {
        const dots = so.days.map(d => '<div class="sd ' + (d.kind === "sweets" ? "sweets" : (d.published ? "" : "unpub")) + '"><i></i><span>' + short(d.date).replace(" ", "<br>") + '</span></div>').join("");
        $("ritualSorsi").innerHTML = '<div class="rsorsi rv" style="--d:.4s"><span class="pill">Coffee stops</span>'
          + '<div class="rhead"><div><div class="nm">' + so.place + '</div><div class="sb">Days with a coffee photo in the archive</div></div><div class="big">' + so.coffeeStopDays + '<small>days</small></div></div>'
          + '<div class="sdots">' + dots + '</div>'
          + '<div class="rmeta">' + short(so.first) + " – " + short(so.last) + " · " + so.publishedCups + " cups on the Sorsi page · " + so.sweetsOnlyDays + " day of sweets only</div></div>";
      }
    }
    const names = ["The year in numbers", "Sport mix", "The GPS journey", "Top moments", "The medal", "My rituals"];
    $("slist").innerHTML = names.map((n, i) => '<a class="sitem" href="story-' + (i + 1) + '.mp4" download="story-' + (i + 1) + '.mp4"><span class="no">' + (i + 1) + '</span><span class="tt">' + n + '<small>story-' + (i + 1) + '.mp4 · 1080×1920</small></span><span class="go">↓</span></a>').join("");
    fillBars();
  }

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
  window.addEventListener("resize", resize);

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
        seen.add(i);
        if (i === 3) startJourney(false); else stopJourney();
      }
    });
  }, { root: deck, threshold: [0.55] });

  // ---------------- story rendering ----------------
  const SDUR = { 1: 14000, 2: 14000, 3: 0, 4: 15000, 5: 14000, 6: 16000 };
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
      const tot = data.totals;
      countUp($("totKm"), tot.km, (t - 500) / 2200);
      const tiles = $("totTiles").querySelectorAll(".tile .v");
      const vals = [tot.hours, tot.activities, tot.elev, tot.activeDays, data.streak.days];
      tiles.forEach((v, i) => {
        const small = v.querySelector("small");
        const n = vals[i] * easeOut(clamp((t - 1400 - i * 250) / 1800));
        v.firstChild.nodeValue = fmtNum(n);
        if (small && v.firstChild === small) {}
      });
    } else if (STORY === 2) {
      storyReveal(sec, t, 200, 200);
      sec.querySelectorAll(".srow .bar i").forEach((b, i) => { b.style.transition = "none"; b.style.width = "calc(var(--w) * " + easeOut(clamp((t - 900 - i * 220) / 1400)).toFixed(3) + ")"; });
      sec.querySelectorAll(".mchart .m i").forEach((b, i) => { b.style.transition = "none"; b.style.height = "calc(var(--h) * " + easeOut(clamp((t - 2600 - i * 120) / 1200)).toFixed(3) + ")"; });
    } else if (STORY === 3) {
      renderJourney(t);
    } else if (STORY === 4) {
      storyReveal(sec, t, 200, 180);
    } else if (STORY === 6) {
      storyReveal(sec, t, 200, 200);
      sec.querySelectorAll(".rstrip .m i").forEach((b, i) => { b.style.transition = "none"; b.style.height = "calc(var(--h) * " + easeOut(clamp((t - 900 - i * 60) / 1200)).toFixed(3) + ")"; });
    } else if (STORY === 5) {
      storyReveal(sec, t, 200, 260);
      const m = sec.querySelector(".medalwrap");
      const p = easeOut(clamp((t - 300) / 1800));
      const s = 0.55 + 0.45 * p;
      m.style.transform = "scale(" + s.toFixed(3) + ") rotate(" + ((1 - p) * -14).toFixed(2) + "deg)";
      m.style.opacity = p.toFixed(3);
    }
  }
  function storyScreen() { return [0, 1, 2, 3, 4, 6, 5][STORY]; }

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

  async function boot() {
    const r = await fetch("data.json");
    data = await r.json();
    items = data.items;
    keys = items.filter(it => it.k);
    $("jheadSub").textContent = fmtNum(data.totals.gpsTracks) + " GPS tracks, " + keys.length + " days slowed down.";
    buildStatic();
    buildPhotos();
    buildTimeline();
    resize();
    try { await document.fonts.ready; } catch (e) {}
    await Promise.all(Object.values(photoEls).map(p => p.img.decode().catch(() => {})));
    $("btnShare").addEventListener("click", share);
    $("btnReplayAll").addEventListener("click", () => { goTo(0); });

    if (STORY) {
      const sec = document.querySelector('.screen[data-screen="' + storyScreen() + '"]');
      sec.classList.add("active");
      sec.classList.add("in");
      resize();
      const dur = STORY === 3 ? T_END + 600 : SDUR[STORY];
      renderStory(0);
      window.wrapped = { duration: dur, renderAt(ms) { renderStory(ms); }, tracksEnd: T_TRACKS_END };
      document.body.dataset.ready = "1";
      return;
    }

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
    window.wrapped = { duration: T_END, keyTimes, seekJourney(ms) { clock = ms; renderJourney(clock); }, goTo };
    document.body.dataset.ready = "1";
  }
  boot();
})();
