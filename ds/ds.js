// ============================================================================
// Business for Nature · design system site
// Side menu → one page at a time (#hash). Swatches and type specimens read
// their values from the live css/bfn.css, so they never drift from the site.
// Motion demos replay the site's springs and curves with the same numbers.
// ============================================================================
(() => {
"use strict";
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const css = getComputedStyle(document.documentElement);
const token = (name) => css.getPropertyValue(name).trim();
const REDUCED = matchMedia("(prefers-reduced-motion: reduce)").matches;

// ---- routing ---------------------------------------------------------------
const pages = $$(".ds-page");
const links = $$(".ds-nav a[href^='#']");
const show = () => {
  const id = location.hash.slice(1) || "overview";
  const page = pages.find((p) => p.id === id) || pages[0];
  pages.forEach((p) => p.classList.toggle("is-on", p === page));
  links.forEach((a) => { if (a.getAttribute("href") === `#${page.id}`) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); });
  document.title = `${$("h1", page).textContent} · BfN design system`;
  // after the browser's own jump to the #anchor: desktop → top; phone → top of the page, below the menu
  requestAnimationFrame(() => window.scrollTo(0, matchMedia("(max-width: 900px)").matches && location.hash ? $(".ds-main").offsetTop : 0));
  page.dispatchEvent(new Event("ds:show"));
};
window.addEventListener("hashchange", show);

// ---- menu search -------------------------------------------------------------
$(".ds-search").addEventListener("input", (e) => {
  const q = e.target.value.trim().toLowerCase();
  links.forEach((a) => { const page = $(a.getAttribute("href")); const text = (a.textContent + " " + (page ? page.textContent : "")).toLowerCase(); a.hidden = q !== "" && !text.includes(q); });
  $$(".ds-group").forEach((g) => { g.hidden = $$("a", g).every((a) => a.hidden); });
});

// ---- copy -----------------------------------------------------------------------
const toast = document.createElement("div"); toast.className = "ds-toast"; document.body.appendChild(toast);
let toastT = 0;
const copy = (text) => {
  navigator.clipboard?.writeText(text).catch(() => {});
  toast.textContent = `Copied ${text}`; toast.classList.add("is-on");
  clearTimeout(toastT); toastT = setTimeout(() => toast.classList.remove("is-on"), 1400);
};

// ---- swatches (from the live tokens) ------------------------------------------------
$$("[data-swatches]").forEach((grid) => {
  grid.dataset.swatches.split(/\s+/).forEach((spec) => {
    const [name, note] = spec.split("|");
    const value = token(name);
    const grad = value.includes("gradient");
    const el = document.createElement("button");
    el.type = "button"; el.className = "ds-sw" + (grad ? " ds-sw--grad" : "");
    el.innerHTML = `<span class="ds-sw__chip" style="background:var(${name})"></span><span class="ds-sw__meta"><b>${name}</b><span>${grad ? "gradient" : value}</span>${note ? `<span>${note.replace(/_/g, " ")}</span>` : ""}</span>`;
    el.addEventListener("click", () => copy(`var(${name})`));
    grid.appendChild(el);
  });
});

// ---- type specimens (sizes measured from the site at 1440 wide) -------------------
// The site's rem is 16px at 1440 wide, which is what the docs use too.
$$("[data-type]").forEach((row) => {
  const sample = $(".ds-type__sample", row);
  const s = getComputedStyle(sample);
  const meta = $(".ds-type__meta", row);
  meta.insertAdjacentHTML("beforeend", `<br>${parseFloat(s.fontSize)}px / ${s.lineHeight === "normal" ? "normal" : Math.round(parseFloat(s.lineHeight)) + "px"}<br>weight ${s.fontWeight} · tracking ${s.letterSpacing === "normal" ? "0" : (parseFloat(s.letterSpacing) / parseFloat(s.fontSize)).toFixed(3) + "em"}`);
});

// ---- springs: same integrator as the site (react-spring v10, mass 1) ----------------
const simulate = ({ tension, friction }, from = 0, to = 1) => {
  const out = []; let x = from, v = 0; const dt = 1 / 120;
  for (let t = 0; t < 3; t += dt) {
    const f = -tension * (x - to) - friction * v; v += f * dt; x += v * dt; out.push(x);
    if (Math.abs(x - to) < 1e-4 && Math.abs(v) < 1e-3 && t > 0.1) break;
  }
  return out;
};
const SPRINGS = { calm: { tension: 170, friction: 26 }, slow: { tension: 90, friction: 19 }, quick: { tension: 260, friction: 30 } };
const curvePath = (vals, w = 280, h = 120) => {
  const max = Math.max(1.12, ...vals);
  return vals.map((v, i) => `${i ? "L" : "M"}${(i / (vals.length - 1)) * w},${h - (v / max) * (h - 8)}`).join(" ");
};
$$("[data-spring-curve]").forEach((svg) => {
  const vals = simulate(SPRINGS[svg.dataset.springCurve]);
  svg.innerHTML = `<line class="ds-axis" x1="0" y1="120" x2="280" y2="120"/><line class="ds-axis" x1="0" y1="${120 - (1 / Math.max(1.12, ...vals)) * 112}" x2="280" y2="${120 - (1 / Math.max(1.12, ...vals)) * 112}" stroke-dasharray="3 4"/><path d="${curvePath(vals)}"/>`;
  svg.nextElementSibling.textContent = `${Math.round(vals.length / 120 * 1000)} ms to settle`;
});
const bezier = (x1, y1, x2, y2) => (x) => {
  let t = x;
  for (let i = 0; i < 8; i++) { const cx = 3 * x1 * t * (1 - t) ** 2 + 3 * x2 * t * t * (1 - t) + t ** 3 - x; const d = 3 * x1 * (1 - t) ** 2 + 6 * (x2 - x1) * t * (1 - t) + 3 * (1 - x2) * t * t; if (Math.abs(d) < 1e-6) break; t -= cx / d; t = Math.min(1, Math.max(0, t)); }
  return 3 * y1 * t * (1 - t) ** 2 + 3 * y2 * t * t * (1 - t) + t ** 3;
};
$$("[data-ease-curve]").forEach((svg) => {
  const [a, b, c, d] = svg.dataset.easeCurve.split(",").map(Number);
  const f = bezier(a, b, c, d); const vals = Array.from({ length: 121 }, (_, i) => f(i / 120));
  svg.innerHTML = `<line class="ds-axis" x1="0" y1="120" x2="280" y2="120"/><path d="${curvePath(vals)}"/>`;
});

// play buttons: move the dot along its track with the given spring or curve
const animate = (dur, fn, done) => {
  if (REDUCED) { fn(1); done?.(); return; }
  const t0 = performance.now();
  const step = (now) => { const p = Math.min(1, (now - t0) / dur); fn(p); if (p < 1) requestAnimationFrame(step); else done?.(); };
  requestAnimationFrame(step);
};
$$("[data-play]").forEach((btn) => btn.addEventListener("click", () => {
  const demo = btn.closest(".ds-demo");
  $$(".ds-track", demo).forEach((track) => {
    const dot = $("i", track), w = track.clientWidth - dot.offsetWidth - 96; // keep clear of the label
    if (track.dataset.spring) {
      const vals = simulate(SPRINGS[track.dataset.spring]);
      animate(vals.length / 120 * 1000, (p) => { const v = vals[Math.min(vals.length - 1, Math.floor(p * (vals.length - 1)))]; dot.style.transform = `translateX(${v * w}px)`; });
    } else {
      const [a, b, c, d] = track.dataset.ease.split(",").map(Number); const f = bezier(a, b, c, d);
      animate(Number(track.dataset.dur || 600), (p) => { dot.style.transform = `translateX(${f(p) * w}px)`; });
    }
  });
  const replay = demo.dataset.replay;
  if (replay) REPLAYS[replay](demo);
}));

// ---- replays of the site's entrance motions ------------------------------------------
const springTo = (cfg, cb, delay = 0) => { const vals = simulate(cfg); setTimeout(() => animate(vals.length / 120 * 1000, (p) => cb(vals[Math.min(vals.length - 1, Math.floor(p * (vals.length - 1)))])), delay); };
const REPLAYS = {
  // MaskLines: words rise from 140% under a clip mask, SPRING.slow, 60 ms + 90 ms per line
  mask(demo) {
    const el = $(".ds-mask-demo", demo);
    if (!el.dataset.split) { el.innerHTML = el.textContent.trim().split(/\s+/).map((w) => `<span style="display:inline-block;clip-path:inset(-0.2em -0.3em -0.3em -0.3em)"><span style="display:inline-block">${w}</span></span>`).join(" "); el.dataset.split = "1"; }
    const inners = $$("span > span", el);
    inners.forEach((s) => { s.style.transform = "translateY(140%)"; });
    requestAnimationFrame(() => {
      const tops = [...new Set(inners.map((s) => s.parentElement.offsetTop))];
      inners.forEach((s) => { const line = tops.indexOf(s.parentElement.offsetTop); springTo(SPRINGS.slow, (v) => { s.style.transform = `translateY(${(1 - v) * 140}%)`; }, 60 + line * 90); });
    });
  },
  // Reveal: blocks rise 48px and fade in, SPRING.slow, data-delay per block
  reveal(demo) {
    $$(".ds-box", demo).forEach((b, i) => { b.style.opacity = 0; b.style.transform = "translateY(48px)"; springTo(SPRINGS.slow, (v) => { b.style.opacity = v; b.style.transform = `translateY(${(1 - v) * 48}px)`; }, i * 100); });
  },
  // CountUp: rolls from 55% of the value, 1100 ms easeOutCubic
  count(demo) {
    const el = $("[data-count-demo]", demo), total = Number(el.dataset.countDemo), from = Math.floor(total * 0.55);
    animate(1100, (p) => { el.textContent = Math.round(from + (total - from) * (1 - (1 - p) ** 3)).toLocaleString("en"); });
  },
  // Stagger: About growth row, 0.2 s apart after a 0.6 s lead, 0.6 s ease-in-out each
  stagger(demo) {
    $$(".ds-box", demo).forEach((b, i) => { b.style.transition = "none"; b.style.opacity = 0; b.style.transform = "translateY(1.25rem)"; void b.offsetWidth; b.style.transition = `opacity .6s ease-in-out ${0.6 + i * 0.2}s, transform .6s ease-in-out ${0.6 + i * 0.2}s`; b.style.opacity = 1; b.style.transform = "none"; });
  },
  // Mega menu panel: clip-path wipe down, .6 s ease-in-out token
  panel(demo) {
    const p = $(".ds-panel", demo); p.style.transition = "none"; p.style.clipPath = "inset(0 0 100% 0)"; void p.offsetWidth;
    p.style.transition = "clip-path .6s var(--ease-in-out)"; p.style.clipPath = "inset(0 0 0 0)";
  },
};

// ---- pixel art (same maps and grid as the site) -----------------------------------------
const drawArt = (svg, map, { pitch = 14, color = "#fff", faint = 0.35, cols, rows, dot = 1.1, px = 5 } = {}) => {
  cols = cols || map[0].length; rows = rows || map.length;
  const offC = Math.floor((cols - map[0].length) / 2), offR = Math.floor((rows - map.length) / 2);
  svg.setAttribute("viewBox", `0 0 ${cols * pitch} ${rows * pitch}`);
  let out = "";
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const on = map[r - offR]?.[c - offC] === "#";
    out += `<circle cx="${pitch / 2 + c * pitch}" cy="${pitch / 2 + r * pitch}" r="${on ? px : dot}" fill="${color}" fill-opacity="${on ? 1 : faint}"/>`;
  }
  svg.innerHTML = out;
};
const ART = window.BFN_ART || {};
$$("[data-pix]").forEach((svg) => {
  const [set, key] = svg.dataset.pix.split(".");
  const map = ART[set]?.[key]; if (!map) return;
  if (set === "tier") drawArt(svg, map, { cols: 32, rows: 22 });
  else drawArt(svg, map, { color: svg.dataset.color || token("--brand"), faint: 0.3 });
});

show();
})();
