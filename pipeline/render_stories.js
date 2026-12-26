// Render the 5 story layouts (?story=N&capture=1) frame by frame with headless Chrome, then encode H.264 MP4s.
// usage: node render_stories.js <baseUrl> <outDir> [storyNumbers...]
const { spawn, spawnSync } = require("child_process");
const fs = require("fs");
const path = require("path");
const [,, base, outDir, ...which] = process.argv;
const stories = which.length ? which.map(Number) : [1, 2, 3, 4, 5, 6, 7];
const FPS = 30;
const port = 9470 + Math.floor(Math.random() * 20);
const framesRoot = path.join(path.dirname(outDir), ".story-frames");
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  fs.mkdirSync(outDir, { recursive: true });
  const chrome = spawn("google-chrome", ["--headless=new", "--no-sandbox", "--disable-gpu", "--remote-debugging-port=" + port, "--window-size=1080,1920", "--hide-scrollbars", "about:blank"], { stdio: "ignore" });
  let targets;
  for (let i = 0; i < 60; i++) { try { targets = await (await fetch("http://127.0.0.1:" + port + "/json")).json(); break; } catch (e) { await sleep(200); } }
  const page = targets.find(t => t.type === "page");
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise(r => ws.onopen = r);
  let id = 0; const pending = new Map();
  ws.onmessage = ev => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
  const send = (method, params = {}) => new Promise(r => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  await send("Emulation.setDeviceMetricsOverride", { width: 1080, height: 1920, deviceScaleFactor: 1, mobile: false });
  for (const n of stories) {
    const dir = path.join(framesRoot, "s" + n);
    fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
    await send("Page.navigate", { url: base.replace(/\/?$/, "/") + "?story=" + n + "&capture=1" });
    for (let i = 0; i < 80; i++) {
      const st = await send("Runtime.evaluate", { expression: "document.body.dataset.ready || ''", returnByValue: true });
      if (st.result.result.value === "1") break;
      await sleep(250);
    }
    await sleep(500);
    const d = await send("Runtime.evaluate", { expression: "window.wrapped.duration", returnByValue: true });
    const dur = d.result.result.value;
    const frames = Math.ceil(dur / 1000 * FPS);
    const t0 = Date.now();
    for (let f = 0; f < frames; f++) {
      const t = Math.min(dur, f * 1000 / FPS);
      await send("Runtime.evaluate", { expression: "window.wrapped.renderAt(" + t + ")" });
      const shot = await send("Page.captureScreenshot", { format: "jpeg", quality: 92 });
      fs.writeFileSync(path.join(dir, "f" + String(f).padStart(5, "0") + ".jpg"), Buffer.from(shot.result.data, "base64"));
    }
    const out = path.join(outDir, "story-" + n + ".mp4");
    const crf = process.env.STORY_CRF || "27";
    const ff = spawnSync("ffmpeg", ["-y", "-loglevel", "error", "-framerate", String(FPS), "-i", path.join(dir, "f%05d.jpg"),
      "-vf", "scale=in_range=full:out_range=tv,format=yuv420p", "-color_range", "tv", "-c:v", "libx264", "-preset", "slow", "-crf", crf, "-profile:v", "high", "-movflags", "+faststart", "-an", out]);
    if (ff.status !== 0) { console.error("ffmpeg failed", ff.stderr.toString()); process.exit(1); }
    console.log("story-" + n, "duration_ms", Math.round(dur), "frames", frames, "bytes", fs.statSync(out).size, "render_s", Math.round((Date.now() - t0) / 1000));
  }
  chrome.kill(); process.exit(0);
})();
