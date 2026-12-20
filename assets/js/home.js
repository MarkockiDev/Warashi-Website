// Warashi home, Sky Hours: the sky of the visitor's own hour, and the Today strip drawn on it.
// site.js already handles the header, reveals, themed screenshots and counts.
(() => {
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

  // The sky by hour (Sky.stops in the app's Tokens.swift).
  const STOPS = [[0, 0x2B3266], [4.5, 0x3A3F78], [6, 0xE9A89A], [7.5, 0xF5CDB0], [9, 0xB4CDF3], [13, 0x93B7EE],
                 [17, 0xA9C2EE], [18.6, 0xF1AE90], [19.6, 0x9A88C8], [21, 0x3E4383], [24, 0x2B3266]];
  const skyAt = (hour) => {
    const h = ((hour % 24) + 24) % 24;
    let i = 0;
    while (i < STOPS.length - 2 && STOPS[i + 1][0] <= h) i++;
    const [h0, c0] = STOPS[i], [h1, c1] = STOPS[i + 1], t = (h - h0) / (h1 - h0);
    return [16, 8, 0].map((s) => Math.round((c0 >> s & 255) + ((c1 >> s & 255) - (c0 >> s & 255)) * t));
  };
  const rgba = (c, a = 1) => `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${a})`;
  const now = new Date();
  const hourNow = now.getHours() + now.getMinutes() / 60;

  // SkyBand: this hour's sky at the top, the next hour's by the middle, then nothing.
  const next = skyAt(hourNow + 1);
  document.documentElement.style.setProperty("--sky-now",
    `linear-gradient(180deg, ${rgba(skyAt(hourNow))}, ${rgba(next, .6)} 45%, ${rgba(next, 0)})`);
  // The spirit sleeps after 22:00 and before 06:00, as in the app.
  document.documentElement.classList.toggle("night", hourNow >= 22 || hourNow < 6);

  // ---------- the Today strip ----------
  const box = document.querySelector(".today");
  if (!box) return;
  const strip = box.querySelector(".today-strip"), canvas = strip.querySelector("canvas"), ctx = canvas.getContext("2d");
  const words = Object.fromEntries([...box.querySelectorAll(".today-words [data-k]")].map((s) => [s.dataset.k, s.textContent]));
  const fill = (k, v) => (words[k] || "").replace(/\{(\w+)\}/g, (_, n) => v[n]);
  const lang = document.documentElement.lang || "en";
  const clock = new Intl.DateTimeFormat(lang, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  const fmt = (m) => clock.format(new Date(2026, 0, 1, Math.floor(m / 60) % 24, Math.round(m % 60)));

  // A made-up but typical working day: five-minute averages from midnight to the visitor's now.
  // Quiet at night, busy in the morning with the day's peak at 10:40, a lunch dip, a calmer afternoon.
  const noise = (i) => { const x = Math.sin(i * 12.9898) * 43758.5453; return x - Math.floor(x); };
  const bump = (m, at, width, height) => height * Math.exp(-(((m - at) / width) ** 2));
  const day = [];
  for (let i = 0; i < 288; i++) {
    const m = i * 5, h = m / 60;
    let v = h < 7 ? 3 : h < 9 ? 3 + (h - 7) * 6 : h < 12 ? 17 : h < 13 ? 9 : h < 18 ? 15 : h < 22 ? 11 : 5;
    v += bump(m, 640, 14, 24) + bump(m, 590, 10, 9) + bump(m, 920, 18, 14) + bump(m, 1010, 12, 8) + bump(m, 1215, 20, 6);
    v += (noise(i) - .5) * (h < 7 ? 1 : 4);
    day.push({ m, v: Math.max(1, Math.min(99, v)) });
  }
  // Five-minute averages read smoothly: a light running mean, as the app's buckets do.
  const raw = day.map((p) => p.v);
  day.forEach((p, i) => { p.v = (raw[Math.max(i - 1, 0)] + raw[i] * 2 + raw[Math.min(i + 1, 287)]) / 4; });
  const nowM = now.getHours() * 60 + now.getMinutes();
  const shown = day.filter((p) => p.m <= nowM);
  if (!shown.length) shown.push(day[0]);
  const peak = shown.reduce((a, b) => (b.v > a.v ? b : a)), last = shown[shown.length - 1];
  const summary = fill("sum", { peak: Math.round(peak.v), time: fmt(peak.m), now: Math.round(last.v) });
  box.querySelector(".today-sum").textContent = summary;
  canvas.setAttribute("aria-label", `${box.querySelector(".today-title").textContent}: ${summary}`);
  box.querySelector(".today-hours").innerHTML = [0, 6, 12, 18, 24]
    .map((h) => `<span style="left:${(h / 24) * 100}%">${fmt(h * 60)}</span>`).join("");

  let scrub = null, progress = reduce ? 1 : 0, W = 0, H = 0;
  const css = (name) => getComputedStyle(document.body).getPropertyValue(name).trim();
  const x = (m) => (m / 1440) * W, y = (v) => H - 3 - (Math.min(Math.max(v, 0), 100) / 100) * (H - 8);

  // A label on the sky: dark text on a white chip, legible on any hour's colour.
  const chip = (text, px, py, ax, ay, quiet = false) => {
    ctx.font = `${quiet ? 500 : 600} ${quiet ? 10.5 : 12}px -apple-system, BlinkMacSystemFont, system-ui, sans-serif`;
    const tw = ctx.measureText(text).width, pw = quiet ? 4 : 6, ph = quiet ? 1.5 : 2.5, bw = tw + pw * 2, bh = (quiet ? 13 : 15) + ph * 2;
    const ox = Math.min(Math.max(px - ax * bw, 2), W - bw - 2), oy = py - ay * bh;
    ctx.fillStyle = quiet ? "rgba(255, 255, 255, .7)" : "rgba(255, 255, 255, .92)";
    ctx.beginPath(); ctx.roundRect(ox, oy, bw, bh, bh / 2); ctx.fill();
    ctx.fillStyle = quiet ? "#58585D" : "#1D1D1F"; ctx.textBaseline = "middle";
    ctx.fillText(text, ox + pw, oy + bh / 2 + .5);
  };

  const draw = () => {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    W = strip.clientWidth; H = strip.clientHeight;
    if (canvas.width !== Math.round(W * dpr)) { canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // Labels read in the page's own direction (Arabic right to left); the day itself always runs left to right.
    ctx.direction = document.documentElement.dir === "rtl" ? "rtl" : "ltr"; ctx.textAlign = "left";
    ctx.clearRect(0, 0, W, H);
    // The sky of every hour, midnight to midnight.
    const g = ctx.createLinearGradient(0, 0, W, 0);
    STOPS.forEach(([h, c]) => g.addColorStop(h / 24, `#${c.toString(16).padStart(6, "0")}`));
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // The rest of the day, washed with the page colour.
    const nowX = x(nowM);
    ctx.fillStyle = css("--paper") || "#F5F5F7"; ctx.globalAlpha = .55; ctx.fillRect(nowX, 0, W - nowX, H); ctx.globalAlpha = 1;
    // 50% and 100%, dashed, when there's room.
    if (H >= 72) {
      ctx.setLineDash([3, 3]); ctx.lineWidth = .75; ctx.strokeStyle = "rgba(0, 0, 0, .18)";
      [50, 100].forEach((l) => { ctx.beginPath(); ctx.moveTo(0, y(l)); ctx.lineTo(W, y(l)); ctx.stroke(); chip(`${l}%`, 6, y(l) + 3, 0, 0, true); });
      ctx.setLineDash([]);
    }
    // The load: a white line over a dark edge, and a soft fill, drawn in up to now.
    const upto = shown.slice(0, Math.max(2, Math.ceil(shown.length * progress)));
    if (upto.length > 1) {
      const pts = upto.map((p) => [x(p.m), y(p.v)]);
      const path = new Path2D(); path.moveTo(...pts[0]);
      for (let i = 1; i < pts.length; i++) { const [ax, ay] = pts[i - 1], [bx, by] = pts[i], mid = (ax + bx) / 2; path.bezierCurveTo(mid, ay, mid, by, bx, by); }
      const area = new Path2D(path); area.lineTo(pts[pts.length - 1][0], H); area.lineTo(pts[0][0], H); area.closePath();
      ctx.fillStyle = "rgba(255, 255, 255, .35)"; ctx.fill(area);
      ctx.lineCap = ctx.lineJoin = "round";
      ctx.strokeStyle = "rgba(0, 0, 0, .35)"; ctx.lineWidth = 4; ctx.stroke(path);
      ctx.strokeStyle = "#fff"; ctx.lineWidth = 2.25; ctx.stroke(path);
    }
    // Now: a line, and a dot where the day has got to.
    if (nowX < W - 1) { ctx.fillStyle = css("--ink") || "#1D1D1F"; ctx.globalAlpha = .55; ctx.fillRect(nowX - .75, 0, 1.5, H); ctx.globalAlpha = 1; }
    if (progress >= 1) {
      const px = x(last.m), py = y(last.v);
      ctx.fillStyle = "rgba(0, 0, 0, .35)"; ctx.beginPath(); ctx.arc(px, py, 4.5, 0, 7); ctx.fill();
      ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(px, py, 3.5, 0, 7); ctx.fill();
      if (scrub === null) {
        const right = px > W - 70;
        chip(fill("now", { now: Math.round(last.v) }), right ? px - 6 : px + 6, Math.max(py - 4, 22), right ? 1 : 0, 1);
        if (peak !== last && peak.v >= last.v + 8) {
          const qx = x(peak.m), qy = y(peak.v), r = qx > W - 90;
          chip(`${Math.round(peak.v)}% · ${fmt(peak.m)}`, r ? qx - 5 : qx + 5, Math.max(qy - 2, 22), r ? 1 : 0, 1);
        }
      }
    }
    // Reading a moment: a hairline, a dot, and a dark pill with the time and the value. Never past now.
    if (scrub !== null) {
      const m = Math.min(Math.max((scrub / W) * 1440, 0), nowM);
      const p = shown.reduce((a, b) => (Math.abs(b.m - m) < Math.abs(a.m - m) ? b : a));
      const px = x(p.m), py = y(p.v);
      ctx.fillStyle = "rgba(255, 255, 255, .85)"; ctx.fillRect(px - .5, 0, 1, H);
      ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(px, py, 4, 0, 7); ctx.fill();
      ctx.fillStyle = css("--clay") || "#C4552B"; ctx.beginPath(); ctx.arc(px, py, 2.5, 0, 7); ctx.fill();
      const text = fill("read", { time: fmt(p.m), value: Math.round(p.v) });
      ctx.font = "500 12px -apple-system, BlinkMacSystemFont, system-ui, sans-serif";
      const bw = ctx.measureText(text).width + 16, bx = Math.min(Math.max(px - bw / 2, 4), W - bw - 4);
      ctx.fillStyle = css("--ink") || "#1D1D1F"; ctx.beginPath(); ctx.roundRect(bx, 4, bw, 22, 11); ctx.fill();
      ctx.fillStyle = css("--paper") || "#F5F5F7"; ctx.textBaseline = "middle"; ctx.fillText(text, bx + 8, 15.5);
    }
  };

  const at = (e) => { const r = strip.getBoundingClientRect(); scrub = e.clientX - r.left; draw(); };
  strip.addEventListener("pointermove", at);
  strip.addEventListener("pointerdown", at);
  strip.addEventListener("pointerleave", () => { scrub = null; draw(); });
  strip.addEventListener("pointerup", (e) => { if (e.pointerType !== "mouse") { scrub = null; draw(); } });
  new ResizeObserver(draw).observe(strip);
  // Redraw when the theme flips (the wash and the now line follow the page colours).
  new MutationObserver(draw).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", draw);

  // The one moment: Today draws in once, when it first comes into view.
  if (!reduce) new IntersectionObserver((entries, o) => {
    if (!entries.some((e) => e.isIntersecting)) return;
    o.disconnect();
    const t0 = performance.now();
    const step = (t) => { progress = Math.min((t - t0) / 900, 1); progress = 1 - (1 - progress) ** 3; draw(); if (progress < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }, { threshold: .4 }).observe(strip);
  draw();
})();
