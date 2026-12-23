// ============================================================================
// BUSINESS FOR NATURE · homepage runtime
// The motion engine follows the Kelder reference runtime (one rAF ticker,
// react-spring-exact springs, Lenis), re-pointed at this page's markup.
// The markup is the static design at rest (what reduced motion gets).
// ============================================================================
(() => {
"use strict";

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const html = document.documentElement;
const REDUCED = matchMedia("(prefers-reduced-motion: reduce)").matches;
const MOTION = !REDUCED;
const FINE_HOVER = "(hover: hover) and (min-width: 1025px)";
const FINE_POINTER = "(hover: hover) and (pointer: fine) and (min-width: 1025px)";
// Phones and tablets: drop effects nobody can see on touch, and draw canvases at a lower resolution.
const TOUCH = matchMedia("(hover: none) and (pointer: coarse)").matches;
const CANVAS_DPR = () => Math.min(TOUCH ? 1.5 : 2, window.devicePixelRatio || 1);
const SVGNS = "http://www.w3.org/2000/svg";
const make = (tag, cls, attrs) => { const el = document.createElement(tag); if (cls) el.className = cls; if (attrs) for (const k in attrs) el.setAttribute(k, attrs[k]); return el; };
const svgEl = (tag, attrs) => { const el = document.createElementNS(SVGNS, tag); for (const k in attrs) el.setAttribute(k, attrs[k]); return el; };
const remPx = () => parseFloat(getComputedStyle(html).fontSize) || 16;

// ---------------------------------------------------------------------------
// Ticker, per-frame helpers
// ---------------------------------------------------------------------------
const subscribers = new Set();
let rafId = null;
const frame = (time) => {
  for (const sub of [...subscribers]) {
    if (!subscribers.has(sub)) continue;
    sub.last = time;
    try { sub.callback(time); } catch (error) { console.error("[ticker]", error); }
  }
  rafId = requestAnimationFrame(frame);
};
const subscribeToTicker = (callback) => {
  const subscriber = { callback, last: performance.now() };
  subscribers.add(subscriber);
  if (rafId === null) rafId = requestAnimationFrame(frame);
  return () => { subscribers.delete(subscriber); if (subscribers.size === 0 && rafId !== null) { cancelAnimationFrame(rafId); rafId = null; } };
};
const perFrame = (k, dt) => 1 - Math.pow(1 - k, Math.max(0, dt) * 60);
const damp = (current, target, lambda, dt) => current + (target - current) * (1 - Math.exp(-lambda * dt));
const createFrameClock = () => {
  let first = -1, last = -1;
  return {
    tick(nowMs) { if (first < 0) first = nowMs; const dt = last < 0 ? 0 : Math.min(0.1, (nowMs - last) / 1000); last = nowMs; return { dt: Math.max(0, dt), t: (nowMs - first) / 1000 }; },
    reset() { last = -1; },
  };
};
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (v) => { const t = clamp01(v); return t * t * (3 - 2 * t); };
const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const scrollFrame = (el, fn, margin = "25% 0px 25% 0px") => {
  const clock = createFrameClock();
  let unsub = null;
  new IntersectionObserver(([entry]) => {
    if (entry.isIntersecting) { if (unsub) return; clock.reset(); unsub = subscribeToTicker((time) => fn(clock.tick(time).dt)); }
    else if (unsub) { fn(0); unsub(); unsub = null; }
  }, { rootMargin: margin }).observe(el);
  fn(0);
};
const media = (query, onChange) => { const mq = matchMedia(query); if (onChange) mq.addEventListener("change", () => onChange(mq.matches)); return mq; };

// ---------------------------------------------------------------------------
// Springs (react-spring v10 integrator; duration configs are eased)
// ---------------------------------------------------------------------------
const easings = {
  linear: (x) => x,
  easeOutCubic: (x) => 1 - Math.pow(1 - x, 3),
  easeInOutCubic: (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2),
};
const SPRING = { calm: { tension: 170, friction: 26 }, slow: { tension: 90, friction: 19 }, quick: { tension: 260, friction: 30 } };
const activeSprings = new Set();
let springRaf = 0;
const springLoop = (now) => { for (const s of [...activeSprings]) s._advance(now); springRaf = activeSprings.size ? requestAnimationFrame(springLoop) : 0; };
const wake = () => { if (!springRaf) springRaf = requestAnimationFrame(springLoop); };
class Spring {
  constructor(value = 0, config = SPRING.calm) { this.value = value; this.velocity = 0; this.config = config; this.listeners = new Set(); this.anim = null; }
  get() { return this.value; }
  onChange(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  _emit() { for (const fn of this.listeners) fn(this.value); }
  set(value) { this.anim = null; activeSprings.delete(this); this.velocity = 0; if (value === this.value) return; this.value = value; this._emit(); }
  start(to, { from, config = this.config, delay = 0, onRest, immediate = false } = {}) {
    if (from !== undefined) { this.velocity = 0; this.value = from; this._emit(); }
    if (REDUCED || immediate) { this.set(to); if (onRest) onRest(); return; }
    if (this.anim && this.anim.to === to && !delay && from === undefined) return;
    this.anim = { to, config, startAt: performance.now() + delay, onRest, began: false };
    activeSprings.add(this); wake();
  }
  _advance(now) {
    const a = this.anim;
    if (!a) { activeSprings.delete(this); return; }
    if (now < a.startAt) return;
    if (!a.began) { a.began = true; a.from = this.value; a.last = a.startAt; if (a.from === a.to && this.velocity === 0) { this._finish(a); return; } }
    const c = a.config;
    if (c.duration !== undefined) {
      const t = c.duration > 0 ? Math.min(1, (now - a.startAt) / c.duration) : 1;
      this.value = t >= 1 ? a.to : a.from + (a.to - a.from) * (c.easing || easings.linear)(t);
    } else {
      const tension = c.tension ?? 170, friction = c.friction ?? 26, mass = c.mass ?? 1;
      const precision = c.precision ?? (a.from === a.to ? 0.005 : Math.min(1, Math.abs(a.to - a.from) * 0.001));
      const steps = Math.ceil(Math.min(64, now - a.last));
      a.last = now;
      let pos = this.value, vel = this.velocity;
      for (let i = 0; i < steps; i++) { vel += (-tension * 0.000001 * (pos - a.to) + -friction * 0.001 * vel) / mass; pos += vel; }
      this.velocity = vel; this.value = pos;
      if (Math.abs(vel) < precision && Math.abs(a.to - pos) < precision) { this.value = a.to; this.velocity = 0; }
    }
    this._emit();
    if (this.value === a.to) this._finish(a);
  }
  _finish(a) { this.anim = null; this.velocity = 0; activeSprings.delete(this); if (a.onRest) a.onRest(); }
}
const bind = (springs, write) => { const run = () => write(...springs.map((s) => s.get())); springs.forEach((s) => s.onChange(run)); run(); return run; };

// ---------------------------------------------------------------------------
// Smooth scroll + scroll lock
// ---------------------------------------------------------------------------
if (!location.hash) window.scrollTo(0, 0);
const lenis = typeof Lenis === "function" ? new Lenis({ smoothWheel: true }) : null;
if (lenis) {
  const lenisRaf = (time) => { lenis.raf(time); requestAnimationFrame(lenisRaf); };
  requestAnimationFrame(lenisRaf);
  new ResizeObserver(() => lenis.resize()).observe(document.body);
}
const scrollToEl = (el) => { if (lenis) lenis.scrollTo(el, { offset: -72 }); else el.scrollIntoView({ behavior: "smooth" }); };
document.addEventListener("click", (e) => {
  const a = e.target.closest('a[href^="#"]');
  if (!a || a.closest("[data-sheet]")) return;
  const href = a.getAttribute("href");
  if (href.length < 2) { e.preventDefault(); return; }
  const el = $(href);
  if (el) { e.preventDefault(); scrollToEl(el); }
});
let locks = 0;
const lockScroll = () => { if (locks++ > 0) return; if (lenis) lenis.stop(); html.style.overflow = "hidden"; };
const unlockScroll = () => { if (--locks > 0) return; locks = 0; if (lenis) lenis.start(); html.style.removeProperty("overflow"); };

// ---------------------------------------------------------------------------
// Preloader store, play-once, hover/focus, in-view
// ---------------------------------------------------------------------------
let preloaderActive = false;
const preloaderListeners = new Set();
const setPreloaderActive = (v) => { if (preloaderActive === v) return; preloaderActive = v; for (const fn of [...preloaderListeners]) fn(v); };
const whenPreloaderDone = (fn) => { if (!preloaderActive) return fn(); const once = (v) => { if (!v) { preloaderListeners.delete(once); fn(); } }; preloaderListeners.add(once); };
const playOnce = (el, onPlay, { inView = true, waitPreloader = false, margin = "0px 0px -4% 0px" } = {}) => {
  const go = () => whenPreloaderDone(() => requestAnimationFrame(() => requestAnimationFrame(onPlay)));
  if (!inView) return go();
  const io = new IntersectionObserver(([entry]) => {
    if (entry.isIntersecting) { io.disconnect(); waitPreloader ? go() : requestAnimationFrame(() => requestAnimationFrame(onPlay)); }
  }, { rootMargin: margin });
  io.observe(el);
};
const hoverFocus = (el, cb, { press = false } = {}) => {
  if (!el) return;
  const fine = matchMedia(FINE_HOVER).matches;
  let on = false;
  const set = (v) => { if (v !== on) { on = v; cb(v); } };
  if (fine) { el.addEventListener("mouseenter", () => set(true)); el.addEventListener("mouseleave", () => set(false)); }
  else if (press) { el.addEventListener("pointerdown", () => set(true)); for (const t of ["pointerup", "pointercancel", "pointerleave"]) el.addEventListener(t, () => set(false)); }
  el.addEventListener("focusin", () => { if (el.matches(":focus-visible") || el.querySelector(":focus-visible")) set(true); });
  el.addEventListener("focusout", () => set(false));
};
const inViewFlag = (el, cb) => new IntersectionObserver(([e]) => cb(e.isIntersecting)).observe(el);

// ---------------------------------------------------------------------------
// MaskLines — heading lines rise from masks (SPRING.slow, delay + line·stagger)
// ---------------------------------------------------------------------------
const maskLines = (el, { delay = 60, stagger = 90 } = {}) => {
  const original = [...el.childNodes].map((n) => n.cloneNode(true));
  const words = [], out = [];
  for (const node of original) {
    if (node.nodeType !== 3) { out.push(node.cloneNode(true)); continue; }
    // CJK has no spaces: split it into short runs so lines still wrap and rise
    const bits = /[\u3400-\u9fff]/.test(node.textContent) ? node.textContent.match(/[\u3400-\u9fff\uff00-\uffef\u3000-\u303f]{1,2}|[^\u3400-\u9fff\uff00-\uffef\u3000-\u303f\s]+|\s+/g) || [] : node.textContent.split(/(\s+)/);
    for (const bit of bits) {
      if (!bit) continue;
      if (/^\s+$/.test(bit)) { out.push(document.createTextNode(bit)); continue; }
      const mask = make("span"); mask.style.cssText = "display:inline-block;clip-path:inset(-0.2em -0.3em -0.3em -0.3em)";
      const inner = make("span"); inner.style.display = "inline-block"; inner.textContent = bit; inner.style.transform = "translateY(140%)";
      mask.appendChild(inner); words.push({ mask, inner }); out.push(mask);
    }
  }
  el.replaceChildren(...out);
  return {
    play() {
      const tops = [];
      const lines = words.map(({ mask }) => { const top = Math.round(mask.offsetTop); let line = tops.findIndex((t) => Math.abs(t - top) < 4); if (line < 0) line = tops.push(top) - 1; return line; });
      let left = words.length;
      words.forEach(({ inner }, i) => {
        const s = new Spring(140, SPRING.slow);
        s.onChange((v) => { inner.style.transform = `translateY(${v}%)`; });
        s.start(0, { delay: delay + lines[i] * stagger, onRest: () => { if (--left === 0) el.replaceChildren(...original.map((n) => n.cloneNode(true))); } });
      });
    },
  };
};

// ---------------------------------------------------------------------------
// CountUp — odometer roll from 55%, 1100 ms easeOutCubic, width never changes
// ---------------------------------------------------------------------------
const parseNumber = (value) => {
  const m = /^(\D{0,3})(\d[\d.,]*\d|\d)(\D{0,8})$/.exec(value.trim());
  if (!m) return null;
  const [, prefix, group, suffix] = m;
  const digits = group.replace(/\D/g, "");
  return { prefix, group, suffix, total: Number.parseInt(digits, 10), length: digits.length };
};
const digitAt = (v, j) => { const p = 10 ** j; const base = Math.floor(v / p); const lower = v - base * p; const frac = j === 0 ? lower : Math.max(0, lower - (p - 1)); return { base, digit: base % 10, frac }; };
const ROW = (f) => `translateY(calc(${f} * (-100% - 0.2em)))`;
const ROW_NEXT = (f) => `translateY(calc(${1 - f} * (100% + 0.2em)))`;
const countUp = (el, { waitPreloader = false } = {}) => {
  const parsed = parseNumber(el.textContent);
  if (!parsed) return;
  const { prefix, group, suffix, total, length } = parsed;
  const start = Math.floor(total * 0.55);
  const host = make("span"); const line = make("span"); line.style.whiteSpace = "nowrap"; host.appendChild(line); line.append(prefix);
  const parts = []; const chars = [...group]; let d = 0;
  chars.forEach((c, i) => {
    if (!/\d/.test(c)) { const prevPlace = length - d; const span = make("span"); span.textContent = c; line.appendChild(span); if (c === "," && prevPlace > 0) parts.push({ kind: "sep", span, prevPlace }); return; }
    const place = length - 1 - d; d += 1;
    const leading = place > 0 && chars[i + 1] !== ".";
    const box = make("span"); box.style.cssText = "position:relative;display:inline-block";
    const final = make("span"); final.textContent = c; final.style.opacity = "0";
    const roll = make("span", "", { "aria-hidden": "true" }); roll.style.cssText = "position:absolute;inset:0;clip-path:inset(-0.1em -0.4em)";
    const cur = make("span"); cur.style.cssText = "position:absolute;inset:0;text-align:center";
    const next = make("span"); next.style.cssText = "position:absolute;inset:0;text-align:center";
    roll.append(cur, next); box.append(final, roll); line.appendChild(box);
    parts.push({ kind: "digit", place, leading, final, roll, cur, next });
  });
  line.append(suffix);
  el.replaceChildren(host);
  const render = (v) => {
    for (const p of parts) {
      if (p.kind === "sep") { p.span.style.opacity = Math.floor(v / 10 ** p.prevPlace) > 0 ? "1" : "0"; continue; }
      const at = digitAt(v, p.place);
      p.roll.style.opacity = p.leading ? (at.base > 0 ? "1" : "0") : "1";
      p.cur.style.transform = ROW(at.frac); p.cur.textContent = String(at.digit);
      p.next.style.transform = ROW_NEXT(at.frac); p.next.textContent = String((at.digit + 1) % 10);
    }
  };
  const settle = () => { for (const p of parts) { if (p.kind === "sep") { p.span.style.removeProperty("opacity"); continue; } p.roll.remove(); p.final.style.removeProperty("opacity"); } };
  const n = new Spring(start, { duration: 1100, easing: easings.easeOutCubic });
  n.onChange(render); render(start);
  playOnce(host, () => n.start(total, { onRest: settle }), { waitPreloader });
};

// ---------------------------------------------------------------------------
// Reveal — blocks rise 48px + fade (slow); heading columns only fade (calm)
// ---------------------------------------------------------------------------
const reveal = (el) => {
  const heading = el.dataset.reveal === "heading";
  const delay = Number(el.dataset.delay || 0);
  const o = new Spring(0, heading ? SPRING.calm : SPRING.slow);
  const y = new Spring(heading ? 0 : 48, SPRING.slow);
  bind([o, y], (ov, yv) => { el.style.opacity = String(ov); if (!heading) el.style.transform = yv ? `translate3d(0,${yv}px,0)` : ""; });
  const io = new IntersectionObserver(([entry]) => { if (!entry.isIntersecting) return; io.disconnect(); o.start(1, { delay }); if (!heading) y.start(0, { delay }); });
  io.observe(el);
};

// ---------------------------------------------------------------------------
// Preloader — the mark is three tiers: the bars rise one after another, the
// tallest lands lime, while the member count rolls to 128; then the mark flies
// into the header logo as the cover dissolves. Skippable. Once per session.
// ---------------------------------------------------------------------------
const MARK = `<rect x="1" y="13" width="5" height="8" rx="1.6" fill="#fff"/><rect x="8.5" y="7" width="5" height="14" rx="1.6" fill="#fff"/><rect x="16" y="1" width="5" height="20" rx="1.6" fill="#daff60"/>`;
const runPreloader = () => {
  if (!html.hasAttribute("data-preloader")) return false;
  clearTimeout(window.__preloaderTimer);
  try { sessionStorage.setItem("bfn-seen", "1"); } catch (e) {}
  setPreloaderActive(true);
  const label = { "zh-Hant": "會員企業", "zh-Hans": "会员企业" }[window.BFN_LANG] || "Member companies";
  const overlay = make("div", "", { "aria-hidden": "true" });
  overlay.style.cssText = "position:fixed;inset:0;z-index:200;overflow:hidden;color:#fff";
  overlay.innerHTML =
    `<div style="position:absolute;inset:0;background:var(--g-hero);background-size:100% 400%"></div>` +
    `<div style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2rem">` +
    `<div style="width:4rem;height:4rem;transform-origin:0 0"><svg viewBox="0 0 22 22" style="width:100%;height:100%;overflow:visible">${MARK}</svg></div>` +
    `<div style="display:flex;flex-direction:column;align-items:center;gap:.5rem"><p class="body-s on-dark-soft">${label}</p><p class="fig-m" style="min-width:4ch;text-align:center;font-variant-numeric:tabular-nums">0</p></div></div>`;
  document.body.appendChild(overlay);
  html.removeAttribute("data-preloader");
  lockScroll();
  const [coverEl, centre] = overlay.children;
  const markEl = centre.children[0];
  const bars = $$("rect", markEl);
  bars.forEach((b) => { b.style.transformBox = "fill-box"; b.style.transformOrigin = "50% 100%"; b.style.transform = "scaleY(0)"; });
  const counter = centre.children[1];
  const figure = counter.children[1];
  const grows = bars.map((b, i) => { const s = new Spring(0, i === 2 ? SPRING.calm : { duration: 480, easing: easings.easeOutCubic }); s.onChange((v) => { b.style.transform = `scaleY(${v})`; }); return s; });
  const count = new Spring(0, { duration: 1200, easing: easings.easeOutCubic });
  count.onChange((v) => { figure.textContent = String(Math.round(v)); });
  const logoMark = () => $("[data-site-header] [data-logo-mark]");
  let finished = false;
  const done = () => { if (finished) return; finished = true; const l = logoMark(); if (l) l.style.visibility = ""; overlay.remove(); unlockScroll(); setPreloaderActive(false); };
  const fly = new Spring(0, { tension: 140, friction: 24 });
  const coverO = new Spring(1, SPRING.slow);
  coverO.onChange((v) => { coverEl.style.opacity = String(v); });
  let flight = { dx: 0, dy: 0, s: 1 };
  fly.onChange((p) => {
    markEl.style.transform = `translate(${flight.dx * p}px, ${flight.dy * p}px) scale(${1 + (flight.s - 1) * p})`;
    counter.style.opacity = String(1 - Math.min(1, p * 3));
    counter.style.transform = `translateY(${p * 12}px)`;
  });
  const onBuilt = () => {
    if (finished) return;
    const mark = markEl.getBoundingClientRect();
    const logo = logoMark();
    const box = logo && logo.getBoundingClientRect();
    if (box && box.width > 0) { logo.style.visibility = "hidden"; flight = { dx: box.left - mark.left, dy: box.top - mark.top, s: box.width / mark.width }; }
    setPreloaderActive(false);
    fly.start(1, { onRest: () => { const l = logoMark(); if (l) l.style.visibility = ""; } });
    coverO.start(0, { delay: 260, onRest: done });
  };
  grows[0].start(1, { delay: 80 });
  grows[1].start(1, { delay: 380 });
  grows[2].start(1, { delay: 720 });
  count.start(128, { delay: 80, onRest: () => setTimeout(onBuilt, 220) });
  const out = new Spring(1, { tension: 300, friction: 32 });
  out.onChange((v) => { overlay.style.opacity = String(v); });
  let skipped = false;
  const skip = () => { if (skipped || finished) return; skipped = true; setPreloaderActive(false); out.start(0, { onRest: done }); };
  window.addEventListener("keydown", skip, { once: true });
  window.addEventListener("wheel", skip, { passive: true, once: true });
  window.addEventListener("touchstart", skip, { passive: true, once: true });
  overlay.addEventListener("pointerdown", skip);
  return true;
};

// ---------------------------------------------------------------------------
// Hero entrance + parallax
// ---------------------------------------------------------------------------
const heroEntrance = (covered) => {
  const title = maskLines($('[data-hero="title"]'), { delay: 60, stagger: 90 });
  if (!covered) { playOnce(null, () => title.play(), { inView: false }); return; }
  const motions = {
    pill: { from: { o: 0, y: 12, s: 1 }, delay: 0, config: SPRING.calm },
    lead: { from: { o: 0, y: 0, s: 1 }, delay: 420, config: SPRING.calm },
    actions: { from: { o: 0, y: 12, s: 1 }, delay: 520, config: SPRING.calm },
    banner: { from: { o: 0, y: 8, s: 1 }, delay: 640, config: SPRING.calm },
    dashboard: { from: { o: 0, y: 40, s: 0.98 }, delay: 600, config: SPRING.slow },
  };
  const runs = [];
  for (const [part, m] of Object.entries(motions)) {
    const el = $(`[data-hero="${part}"]`);
    const o = new Spring(m.from.o, m.config), y = new Spring(m.from.y, m.config), s = new Spring(m.from.s, m.config);
    bind([o, y, s], (ov, yv, sv) => { el.style.opacity = String(ov); el.style.transform = `translateY(${yv}px) scale(${sv})`; });
    runs.push(() => { o.start(1, { delay: m.delay }); y.start(0, { delay: m.delay }); s.start(1, { delay: m.delay }); });
  }
  runs.push(() => title.play());
  playOnce(null, () => runs.forEach((run) => run()), { inView: false, waitPreloader: true });
};
const heroParallax = (el) => {
  const lag = Number(el.dataset.parallax), max = Number(el.dataset.parallaxMax || 0);
  const laptop = media("(width <= 1024px)"), phone = media("(width <= 560px)");
  let last = -1;
  scrollFrame(el, () => {
    const raw = Math.max(0, window.scrollY) * lag;
    const m = max ? max * remPx() * (phone.matches ? 0.1 : laptop.matches ? 0.15 : 0.25) : 0;
    const y = Math.round((m ? m * (1 - Math.exp(-raw / m)) : raw) * 100) / 100;
    if (y === last) return; last = y;
    el.style.translate = y > 0 ? `0 ${y}px` : "";
  });
};

// ---------------------------------------------------------------------------
// Hero halftone — a ring of dots generated in code (1 unit = 1px at 1440),
// redrawn alive: shimmer, wobbly pulse rings from behind the headline, a lens
// under a fine cursor (nearest dots go lime) and a ripple on click/tap.
// Over the photo banner the ring is strongest round the headline and fades
// out toward the edges (dots and pulses alike), so the photo reads clearly
// there. Each new slide sends a wave out from the centre.
// ---------------------------------------------------------------------------
const LENS = 130, RIPPLE_SPEED = 520, RIPPLE_WIDTH = 36, RIPPLE_LIFE = 1.5;
const PULSE_CENTER_Y = 0.52, PULSE_SPEED = 150, PULSE_SPACING = 280, PULSE_FALLOFF = 1100;
const heroHalftone = () => {
  const canvas = $("[data-halftone]");
  const section = canvas.closest("section");
  const fine = matchMedia(FINE_POINTER).matches;
  const ctx = canvas.getContext("2d");
  let dots = null, unit = 1, vw = 1440, vh = 940, cx = 720, cy = 489;
  let scale, boost, lime, pushX, pushY;
  let pointer = null;
  const ripples = [];
  const clock = createFrameClock();
  let now = 0;
  const generate = () => {
    const x = [], y = [], r = [], o = [], f = [];
    // OUT: how fast the ring fades beyond its radius, toward the hero edges
    const PITCH = 18, R = 520, BAND = 260, OUT = 240;
    for (let row = 0, gy = 9; gy < vh; gy += PITCH * 0.866, row++) {
      for (let gx = (row % 2 ? PITCH / 2 : 0) - 9; gx < vw + 9; gx += PITCH) {
        const d = Math.hypot(gx - cx, (gy - cy) * 1.15);
        const band = Math.exp(-(((d - R) / (d < R ? BAND * 0.45 : BAND)) ** 2)) * (0.75 + 0.25 * hash(gx * 0.37 + gy));
        const fadeY = 1 - smooth((gy - vh * 0.62) / (vh * 0.3));
        const k = band * fadeY;
        if (k < 0.07) continue;
        const out = d > R ? Math.exp(-(((d - R) / OUT) ** 2)) : 1;
        if (k * out < 0.05) continue;
        x.push(gx); y.push(gy); r.push(0.6 + 3.2 * k * (0.45 + 0.55 * out)); o.push((0.08 + 0.42 * k) * out); f.push(out);
      }
    }
    const n = x.length;
    dots = { x: Float32Array.from(x), y: Float32Array.from(y), r: Float32Array.from(r), o: Float32Array.from(o), f: Float32Array.from(f) };
    scale = new Float32Array(n).fill(1); boost = new Float32Array(n); lime = new Float32Array(n); pushX = new Float32Array(n); pushY = new Float32Array(n);
  };
  const layout = () => {
    unit = remPx() / 16 * (window.innerWidth <= 1024 ? 1024 / 1440 * 1.2 : 1);
    const w = section.offsetWidth;
    const h = Math.min(section.offsetHeight, 58.75 * remPx());
    vw = w / unit; vh = h / unit; cx = vw / 2; cy = vh * PULSE_CENTER_Y;
    const dpr = CANVAS_DPR();
    Object.assign(canvas.style, { width: `${w}px`, height: `${h}px` });
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr * unit, 0, 0, dpr * unit, 0, 0);
    generate(); draw(0);
  };
  const draw = (dt) => {
    if (!dots) return;
    const { x, y, r, o, f } = dots;
    const k = perFrame(0.16, dt);
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height); ctx.restore();
    for (let i = ripples.length - 1; i >= 0; i--) if (now - ripples[i].t > RIPPLE_LIFE) ripples.splice(i, 1);
    for (let i = 0; i < x.length; i++) {
      const shimmer = 0.9 + 0.1 * Math.sin(now * 0.8 - x[i] * 0.006 - y[i] * 0.004);
      let tScale = 1, tBoost = 0;
      {
        const dx = x[i] - cx, dy = y[i] - cy;
        const dist = Math.hypot(dx, dy), angle = Math.atan2(dy, dx);
        const wobble = 16 * Math.sin(angle * 3 + now * 0.6) + 9 * Math.sin(angle * 5 - now * 0.9);
        const phase = ((dist + wobble - now * PULSE_SPEED) / PULSE_SPACING) * Math.PI * 2;
        const crest = Math.pow((Math.cos(phase) + 1) / 2, 10), echo = Math.pow((Math.cos(phase + 0.9) + 1) / 2, 14);
        const fade = Math.max(0, 1 - dist / PULSE_FALLOFF);
        const b = Math.min(1, (crest + 0.4 * echo) * (0.35 + 0.65 * fade));
        tScale += 0.9 * b * f[i]; tBoost += 0.4 * b * f[i];
      }
      let tLime = 0, tx = 0, ty = 0;
      if (pointer) {
        const dx = x[i] - pointer.x, dy = y[i] - pointer.y, d = Math.hypot(dx, dy);
        if (d < LENS * 2) { const f = Math.exp(-((d / LENS) ** 2)); tScale += 1.1 * f; tBoost += 0.4 * f; tLime = f > 0.72 ? (f - 0.72) / 0.28 : 0; const push = (7 * f) / Math.max(d, 1); tx = dx * push; ty = dy * push; }
      }
      for (const rp of ripples) {
        const age = now - rp.t, d = Math.hypot(x[i] - rp.x, y[i] - rp.y);
        const band = Math.exp(-(((d - age * RIPPLE_SPEED * rp.s) / (RIPPLE_WIDTH * rp.s)) ** 2)) * (1 - age / RIPPLE_LIFE);
        tScale += 1.3 * band; tBoost += 0.5 * band; if (band > 0.6) tLime = Math.max(tLime, (band - 0.6) / 0.4);
      }
      scale[i] += (tScale - scale[i]) * k; boost[i] += (tBoost - boost[i]) * k; lime[i] += (tLime - lime[i]) * k;
      pushX[i] += (tx - pushX[i]) * k; pushY[i] += (ty - pushY[i]) * k;
      const a = Math.min(1, o[i] * shimmer + boost[i] * Math.max(o[i] * 2.2, 0.25));
      if (a < 0.01) continue;
      ctx.globalAlpha = a;
      ctx.fillStyle = lime[i] > 0.5 ? "#daff60" : "#fff";
      ctx.beginPath(); ctx.arc(x[i] + pushX[i], y[i] + pushY[i], r[i] * scale[i], 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  };
  const toLocal = (e) => { const rect = canvas.getBoundingClientRect(); return { x: (e.clientX - rect.left) / unit, y: (e.clientY - rect.top) / unit }; };
  if (fine) { section.addEventListener("pointermove", (e) => { pointer = toLocal(e); }); section.addEventListener("pointerleave", () => { pointer = null; }); }
  section.addEventListener("pointerdown", (e) => { if (e.target.closest("a, button, input, [data-tilt-root]")) return; ripples.push({ ...toLocal(e), t: now, s: 1 }); });
  section.heroWave = () => ripples.push({ x: cx, y: cy, t: now, s: 1.6 });
  let unsubscribe = null;
  const run = (on) => {
    if (on && !unsubscribe) { clock.reset(); unsubscribe = subscribeToTicker((time) => { const { dt, t } = clock.tick(time); now = t; draw(dt); }); }
    else if (!on && unsubscribe) { unsubscribe(); unsubscribe = null; }
  };
  new IntersectionObserver(([entry]) => run(entry.isIntersecting)).observe(section);
  new ResizeObserver(() => layout()).observe(section);
  layout();
};

// ---------------------------------------------------------------------------
// Dashboard tilt — rests tilted back, flattens with the scroll
// ---------------------------------------------------------------------------
const docTop = (el) => { let y = 0; for (let n = el; n; n = n.offsetParent) y += n.offsetTop; return y; };
const dashboardTilt = () => {
  const card = $("[data-tilt-root]"), area = $('[data-tilt-part="area"]'), end = $('[data-tilt-part="end"]');
  card.setAttribute("data-tilt", "card"); area.setAttribute("data-tilt", "area"); end.setAttribute("data-tilt", "end");
  const LAG = 0.15;
  let last = -1;
  const write = (el, k, flat) => { el.style.setProperty("--tilt-k", String(k)); if (!flat) return; if (k <= 0) el.style.setProperty(flat, "none"); else el.style.removeProperty(flat); };
  const apply = (k) => { if (k === last) return; last = k; write(card, k, "transform"); write(area, k); write(end, k, "translate"); };
  if (docTop(card) + card.offsetHeight <= window.innerHeight) {
    const k = new Spring(1, { duration: 1400, easing: easings.easeInOutCubic });
    k.onChange((v) => apply(Math.round(v * 1e4) / 1e4));
    whenPreloaderDone(() => setTimeout(() => k.start(0), 700));
    return;
  }
  scrollFrame(card, () => {
    const vh = window.innerHeight;
    const from = Math.max(0, docTop(card) - vh);
    const flatAt = Math.max(from + vh * 0.25, (docTop(card) + card.offsetHeight / 2 - vh / 2) / (1 - LAG));
    apply(Math.round((1 - smooth((Math.max(0, window.scrollY) - from) / (flatAt - from))) * 1e4) / 1e4);
  });
};

// ---------------------------------------------------------------------------
// Score chart — drawn from data; line wipes in, area fades, guide/point/tip pop
// ---------------------------------------------------------------------------
const SERIES = {
  "2025": [44, 45, 47, 46, 49, 50, 52, 51, 53, 55, 56, 58],
  "2026": [58, 59, 58, 61, 62, 64, 63, 66, 68, 69, 71, 72],
  all: [40, 42, 44, 45, 46, 49, 51, 52, 55, 56, 58, 58, 59, 60, 61, 63, 64, 66, 67, 68, 70, 71, 72, 72],
};
const CHART_REST = { clip: 0, opacity: 1, sy: 1, scale: 1, y: 0 };
const CHART_PLAN = {
  line: { from: { clip: 100 }, delay: 0, config: { tension: 60, friction: 20 } },
  area: { from: { opacity: 0 }, delay: 450, config: SPRING.slow },
  guide: { from: { sy: 0 }, delay: 800, config: SPRING.calm, origin: "50% 100%" },
  point: { from: { scale: 0 }, delay: 900, config: SPRING.calm },
  tooltip: { from: { opacity: 0, y: 8, scale: 0.96 }, delay: 960, config: SPRING.calm },
  end: { from: { scale: 0 }, delay: 1000, config: SPRING.calm },
};
const CHART_REDRAW = { line: { from: { clip: 100 }, delay: 0 }, area: { from: { opacity: 0.35 }, delay: 200 }, end: { from: { scale: 0 }, delay: 650 } };
let chartPlayed = false;
const chartRedraws = [];
const chart = $("[data-chart]");
const yOf = (v) => (240 * (100 - v)) / 75;
const plotSeries = (key) => {
  const data = SERIES[key];
  const n = data.length;
  const pts = data.map((v, i) => [(800 * i) / (n - 1), yOf(v)]);
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 1; i < n; i++) { const [x0, y0] = pts[i - 1], [x1, y1] = pts[i]; const mx = (x0 + x1) / 2; d += ` C${mx},${y0} ${mx},${y1} ${x1},${y1}`; }
  $("[data-line]", chart).setAttribute("d", d);
  $("[data-area]", chart).setAttribute("d", `${d} L800,240 L0,240 Z`);
  const gi = Math.round((8 / 11) * (n - 1));
  const gx = (100 * gi) / (n - 1), gy = (100 * yOf(data[gi])) / 240;
  const guide = $('[data-chart-part="guide"]', chart), point = $('[data-chart-part="point"]', chart), tip = $('[data-chart-part="tooltip"]', chart);
  guide.style.left = `${gx}%`; guide.style.top = `${gy}%`; guide.style.height = `${100 - gy}%`;
  point.style.left = `${gx}%`; point.style.top = `${gy}%`;
  tip.style.left = `${Math.min(gx, 80)}%`; tip.style.top = `calc(${gy}% - 5.5rem)`;
  const ey = (100 * yOf(data[n - 1])) / 240;
  for (const el of $$(".chart__end, .chart__pulse", chart)) { el.style.left = "100%"; el.style.top = `${ey}%`; }
  const months = $(".months");
  months.style.visibility = key === "all" ? "hidden" : "";
};
const dashboardChart = () => {
  plotSeries("2026");
  for (const [part, plan] of Object.entries(CHART_PLAN)) {
    const el = $(`[data-chart-part="${part}"]`, chart);
    const from = { ...CHART_REST, ...plan.from };
    const s = {};
    for (const k in CHART_REST) s[k] = new Spring(from[k], plan.config);
    el.style.transformOrigin = plan.origin ?? "50% 50%";
    const base = part === "tooltip" ? "translateX(-50%) " : "";
    bind([s.clip, s.opacity, s.sy, s.scale, s.y], (c, o, sy, sc, y) => {
      el.style.opacity = String(o);
      el.style.clipPath = c > 0.05 ? `inset(-10% ${c}% -10% 0)` : "none";
      el.style.transform = `${base}translateY(${y}px) scale(${sc}) scaleY(${sy})`;
    });
    const go = (fromVals, delay) => { for (const k in CHART_REST) s[k].start(CHART_REST[k], { from: fromVals ? fromVals[k] : undefined, delay }); };
    playOnce(chart, () => { chartPlayed = true; go(null, plan.delay); });
    const again = CHART_REDRAW[part];
    if (again) chartRedraws.push(() => go({ ...CHART_REST, ...again.from }, again.delay));
  }
  const ring = $("[data-end-pulse]", chart);
  const r = new Spring(1, { tension: 30, friction: 16 });
  r.onChange((v) => { ring.style.opacity = String(0.5 * Math.max(0, 1 - v) * Math.min(1, v * 10)); ring.style.transform = `scale(${1 + v * 1.8})`; });
  ring.style.opacity = "0";
  let timers = [], inView = false;
  const sync = () => {
    timers.forEach(clearTimeout); timers.forEach(clearInterval); timers = [];
    if (!inView || !chartPlayed) return;
    const pulse = () => r.start(1, { from: 0 });
    timers.push(setTimeout(pulse, 1600), setInterval(pulse, 2800));
  };
  inViewFlag(ring, (v) => { inView = v; sync(); });
  playOnce(chart, () => setTimeout(sync, 0));
};
const rangeSwitch = () => {
  const group = $("[data-range]");
  const buttons = $$("button", group);
  const keys = ["2025", "2026", "all"];
  let index = 1, landed = 1, offPrev = null;
  const pill = make("span", "range__pill", { "aria-hidden": "true" });
  group.prepend(pill);
  const cfg = { tension: 240, friction: 30 };
  const s = { x: new Spring(0, cfg), y: new Spring(0, cfg), w: new Spring(0, cfg), h: new Spring(0, cfg) };
  bind([s.x, s.y, s.w, s.h], (x, y, w, h) => { pill.style.transform = `translate3d(${x}px,${y}px,0)`; pill.style.width = `${w}px`; pill.style.height = `${h}px`; });
  const paint = () => buttons.forEach((b, i) => { b.style.color = i === index && landed === i ? "var(--ink)" : "var(--on-dark-soft)"; b.setAttribute("aria-pressed", String(i === index)); });
  const place = (immediate) => {
    const el = buttons[index];
    const to = { x: el.offsetLeft, y: el.offsetTop };
    const span = Math.hypot(to.x - s.x.get(), to.y - s.y.get());
    if (immediate || span < 1) { landed = index; paint(); }
    const target = index;
    if (offPrev) offPrev();
    const off = (offPrev = s.x.onChange(() => { if (Math.hypot(to.x - s.x.get(), to.y - s.y.get()) < span / 2 && landed !== target) { landed = target; paint(); off(); } }));
    s.x.start(to.x, { immediate }); s.y.start(to.y, { immediate }); s.w.start(el.offsetWidth, { immediate }); s.h.start(el.offsetHeight, { immediate });
  };
  place(true); paint();
  new ResizeObserver(() => place(true)).observe(group);
  buttons.forEach((b, i) => b.addEventListener("click", () => {
    if (i === index) return;
    index = i; paint(); place(false);
    plotSeries(keys[i]);
    if (chartPlayed) chartRedraws.forEach((fn) => fn());
  }));
};

// ---------------------------------------------------------------------------
// Card hover + chart stages + dot art + pill icons
// ---------------------------------------------------------------------------
const cardListeners = new WeakMap();
const onCardHover = (el, fn) => { const card = el.closest("[data-card]"); if (!card) return; if (!cardListeners.has(card)) cardListeners.set(card, new Set()); cardListeners.get(card).add(fn); };
const cardHover = (card) => {
  const wide = media(FINE_HOVER);
  let lift = null;
  hoverFocus(card, (hovered) => {
    const on = hovered && wide.matches;
    if (MOTION && (on || lift)) {
      if (!lift) { lift = new Spring(0, SPRING.calm); lift.onChange((y) => { card.style.translate = Math.abs(y) < 0.01 ? "" : `0 ${y}px`; }); }
      lift.start(on ? -3 : 0);
    }
    for (const fn of cardListeners.get(card) ?? []) fn(on);
  });
};
const hoverNudge = (el, index) => { const h = new Spring(0, SPRING.quick); onCardHover(el, (on) => h.start(on ? 1 : 0, { delay: on ? index * 30 : 0 })); return h; };
const chartStage = (stage) => {
  const runs = [];
  for (const el of $$("[data-grow]", stage)) {
    const kind = el.dataset.grow, index = Number(el.dataset.i || 0), after = Number(el.dataset.after || 0);
    const g = new Spring(0, SPRING.calm), h = hoverNudge(el, index);
    el.style.transformOrigin = kind === "x" ? "0% 50%" : "50% 100%";
    const pre = getComputedStyle(el).transform;
    const keep = el.classList.contains("tl__lab") ? "" : "";
    bind([g, h], (gv, hv) => {
      if (kind === "fade") { el.style.opacity = String(gv); el.style.transform = `${keep}translateY(${(1 - gv) * 6}px) scale(${1 + hv * 0.12})`; }
      else { el.style.opacity = "1"; el.style.transform = kind === "y" ? `scaleY(${Math.max(0, gv) * (1 + hv * 0.06)})` : `scaleX(${Math.max(0, gv)})`; }
    });
    void pre;
    runs.push(() => g.start(1, { delay: after + index * 80 }));
  }
  for (const li of $$("[data-tile]", stage)) {
    const index = Number(li.dataset.tile);
    const g = new Spring(0, SPRING.calm), h = hoverNudge(li, index);
    bind([g, h], (gv, hv) => { li.style.opacity = String(clamp01(gv)); li.style.transform = `translateY(${(1 - gv) * 12 - hv * 3}px)`; });
    runs.push(() => g.start(1, { delay: 100 + index * 70 }));
  }
  playOnce(stage, () => runs.forEach((run) => run()));
};
/** Dot fields drawn in code (self-assessment card, steps corners, newsletter, events). */
const dotField = (svg, { w, h, pitch, cx, cy, reach, rMax, opacity = 0.5, fill = "#fff" }) => {
  svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
  for (let y = pitch / 2; y < h; y += pitch) for (let x = pitch / 2; x < w; x += pitch) {
    const d = Math.hypot(x - cx, y - cy);
    const k = Math.max(0, 1 - d / reach) * (0.8 + 0.2 * hash(x * 3.1 + y));
    if (k < 0.05) continue;
    svg.appendChild(svgEl("circle", { cx: x, cy: y, r: (0.5 + rMax * k).toFixed(2), fill, "fill-opacity": (opacity * (0.3 + 0.7 * k)).toFixed(3) }));
  }
};
const fadeInArt = (el) => {
  const p = new Spring(0, SPRING.slow), h = hoverNudge(el, 0);
  bind([p, h], (pv, hv) => { el.style.opacity = String(pv); el.style.transform = `scale(${1.03 - pv * 0.03 + hv * 0.025})`; el.style.transformOrigin = "100% 0"; });
  playOnce(el, () => p.start(1, { delay: 120 }));
};
const pillIcon = (icon) => {
  const settle = { tension: 300, friction: 17 };
  const p = new Spring(0, settle), h = new Spring(0, settle);
  let played = false;
  bind([p, h], (pv, hv) => { icon.style.opacity = String(clamp01(pv * 1.5)); icon.style.transform = `rotate(${(1 - pv) * -60 + hv * 14}deg) scale(${(0.5 + 0.5 * pv) * (1 + hv * 0.08)})`; });
  hoverFocus(icon.closest("[data-pill]"), (on) => h.start(on ? 1 : 0, { immediate: !played }));
  playOnce(icon, () => { played = true; p.start(1, { delay: 120 }); }, { waitPreloader: true });
};

// ---------------------------------------------------------------------------
// Buttons (lime square grows from the left), text links (roll), logo hover
// ---------------------------------------------------------------------------
const LIGHT_LABEL = new Set(["outline", "dark"]);
const OUTLINED = new Set(["outline", "outline-ink"]);
const buttonFill = (link) => {
  const variant = link.dataset.btn, primary = variant === "primary";
  link.style.position = "relative"; link.style.isolation = "isolate";
  const radius = parseFloat(getComputedStyle(link).borderTopLeftRadius) || 16;
  const fill = make("span", "", { "aria-hidden": "true" });
  fill.style.cssText = `position:absolute;z-index:-1;pointer-events:none;inset:${OUTLINED.has(variant) ? "-1px" : "0"};background:${primary ? "var(--ink)" : "var(--lime)"};border-radius:inherit`;
  const label = make("span"); label.style.cssText = "display:inline-flex;align-items:center;gap:.75rem";
  const icons = [];
  for (const node of [...link.childNodes]) {
    if (node.nodeType === 1 && node.tagName.toLowerCase() === "svg") { const w = make("span"); w.style.display = "inline-flex"; w.appendChild(node); label.appendChild(w); icons.push(w); }
    else label.appendChild(node);
  }
  link.replaceChildren(fill, label);
  const h = new Spring(0, SPRING.quick);
  const paint = (v) => {
    const k = 1 - v;
    const r = Math.min(radius, link.offsetHeight / 2 || radius);
    fill.style.clipPath = `inset(calc(${k * 50}% - ${k * 4}px) calc(${k * 100}% - ${k * 32}px) calc(${k * 50}% - ${k * 4}px) ${k * 24}px round ${2 + v * (r - 2)}px)`;
    fill.style.opacity = v < 0.01 ? "0" : "1";
    label.style.color = v > 0.6 ? (primary ? "var(--on-dark)" : "var(--ink)") : "inherit";
    for (const ic of icons) ic.style.transform = `translateX(${v * 3}px)`;
  };
  void LIGHT_LABEL;
  h.onChange(paint); paint(0);
  if (matchMedia(FINE_HOVER).matches) { link.addEventListener("mouseenter", () => h.start(1)); link.addEventListener("mouseleave", () => h.start(0)); }
  link.addEventListener("focus", () => { if (link.matches(":focus-visible")) h.start(1); });
  link.addEventListener("blur", () => h.start(0));
};
const rollLabel = (link, { press = false } = {}) => {
  let target = link;
  const inner = link.querySelector("[data-i18n]");
  if (inner && inner.parentElement === link) target = inner;
  const textNode = [...target.childNodes].find((n) => n.nodeType === 3 && n.textContent.trim());
  if (!textNode) return;
  const arrow = [...link.querySelectorAll('span[aria-hidden="true"]')].find((s) => s.textContent === "↑");
  const raw = textNode.textContent, text = raw.trim();
  const box = make("span"); box.style.cssText = "position:relative;display:inline-block;white-space:nowrap;clip-path:inset(-0.1em -0.2em -0.28em)";
  const a = make("span"); a.style.display = "inline-block"; a.textContent = text;
  const b = make("span", "", { "aria-hidden": "true" }); b.style.cssText = "position:absolute;top:0;left:0;display:inline-block"; b.textContent = text;
  box.append(a, b);
  const nodes = [box];
  if (/\s$/.test(raw)) nodes.push(document.createTextNode(" "));
  textNode.replaceWith(...nodes);
  const p = new Spring(0, SPRING.slow);
  p.onChange((v) => { a.style.transform = `translateY(${-v * 140}%)`; b.style.transform = `translateY(${(1 - v) * 140}%)`; });
  a.style.transform = "translateY(0%)"; b.style.transform = "translateY(140%)";
  let n = null;
  if (arrow) { n = new Spring(0, SPRING.quick); n.onChange((v) => { arrow.style.transform = `translateY(${-v * 3}px)`; }); }
  hoverFocus(link, (on) => { p.start(on ? 1 : 0); if (n) n.start(on ? 1 : 0); }, { press });
};
const logoLink = (a) => {
  const bars = $$("rect", a);
  const springs = bars.map(() => new Spring(0, SPRING.quick));
  springs.forEach((s, i) => s.onChange((v) => { bars[i].style.transform = `translateY(${v}px)`; }));
  hoverFocus(a, (on) => {
    springs.forEach((s, i) => {
      if (on) s.start(-2.5, { delay: i * 70, config: { tension: 520, friction: 26 }, onRest: () => s.start(0, { config: { tension: 320, friction: 16 } }) });
    });
  });
};
const enhanceLinks = (root) => {
  if (!MOTION) return;
  const fresh = (el) => (el.dataset.live ? false : (el.dataset.live = "1"));
  $$("[data-btn]", root).filter(fresh).forEach(buttonFill);
  $$("a[data-nav]", root).filter(fresh).forEach((a) => rollLabel(a));
  $$("a[data-logo]", root).filter(fresh).forEach(logoLink);
};

// ---------------------------------------------------------------------------
// Header bar (past the hero) + menu sheet (≤768)
// ---------------------------------------------------------------------------
const headerScrollBar = () => {
  const bar = make("div", "bar", { "aria-hidden": "true" });
  bar.inert = true;
  const src = $("[data-site-header]").cloneNode(true);
  $$("[data-live]", src).forEach((n) => n.removeAttribute("data-live"));
  const wrap = make("div", "px-page"); wrap.appendChild(src); bar.appendChild(wrap);
  src.removeAttribute("data-site-header");
  document.body.appendChild(bar);
  const p = new Spring(0, SPRING.calm);
  p.onChange((v) => { bar.style.transform = `translateY(${(v - 1) * 105}%)`; });
  // The hero has its own header. Past it, the bar slides in when the reader
  // scrolls up (to reach the menu) and slides away when they scroll down.
  const siteHeader = $("[data-site-header]");
  const headerEnd = () => siteHeader.getBoundingClientRect().bottom + window.scrollY;
  let shown = false, raf = 0, lastY = window.scrollY;
  const set = (next) => { if (next === shown) return; shown = next; bar.setAttribute("aria-hidden", String(!shown)); bar.inert = !shown; p.start(shown ? 1 : 0); };
  const update = () => {
    raf = 0;
    const y = Math.max(0, window.scrollY), dy = y - lastY;
    if (y <= headerEnd()) { lastY = y; set(false); return; }
    if (Math.abs(dy) < 6) return;
    lastY = y;
    set(dy < 0);
  };
  window.addEventListener("scroll", () => { if (!raf) raf = requestAnimationFrame(update); }, { passive: true });
  update();
  return bar;
};
const mobileMenu = () => {
  const navLinks = $$(".nav a", $("[data-site-header]"));
  const sheet = make("div", "sheet", { role: "dialog", "aria-modal": "true", "aria-label": "Menu", "data-sheet": "", "data-lenis-prevent": "" });
  sheet.innerHTML =
    `<div class="sheet__dim" data-dim></div><div class="sheet__panel"><div class="sheet__top">` +
    `<a class="logo" href="#top"><img src="img/op-logo-50.webp" width="823" height="283" alt="Ocean Park Hong Kong 香港海洋公園 · 50th anniversary" style="width:auto;height:2.75rem"></a>` +
    `<button type="button" class="menu-btn" style="display:flex;border-color:var(--ink)" aria-label="Close" data-close><svg viewBox="0 0 20 20" fill="none"><path d="M1 6.5h18" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/><path d="M1 13.5h18" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg></button></div>` +
    `<nav>${navLinks.map((a) => `<div style="opacity:0;transform:translateY(8px)"><a class="dashes-x" href="${a.getAttribute("href")}">${a.textContent}</a></div>` +
      // pages the demo has get a sub-link under their section
      (MEGA[megaKey(a)] || { pages: [] }).pages.filter((p) => p[2]).map((p) => `<div style="opacity:0;transform:translateY(8px)"><a class="sheet__sub" href="${p[2]}"><span>${megaText(p[0])}</span><em class="mega__live">${megaText(MEGA_LIVE)}</em></a></div>`).join("")).join("")}</nav>` +
    `<div class="lang"></div>` +
    `<div class="sheet__actions dashes-x"><a class="btn btn--outline-ink" href="#" data-btn="outline-ink">${$(".login").textContent}</a><a class="btn btn--primary" href="${$(".header .btn--outline").getAttribute("href")}" data-btn="primary">${$(".header .btn--outline").textContent}</a></div></div>`;
  $(".lang", sheet).replaceWith($("[data-lang]").cloneNode(true));
  $$("[data-set-lang]", sheet).forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.setLang === window.BFN_LANG)));
  document.body.appendChild(sheet);
  enhanceLinks(sheet);
  const dim = $("[data-dim]", sheet), panel = $(".sheet__panel", sheet);
  const s = new Spring(0, SPRING.calm);
  s.onChange((v) => { dim.style.opacity = String(v); panel.style.transform = `translateY(${(v - 1) * 100}%)`; });
  const rows = $$("nav > div", sheet).map((row) => { const o = new Spring(0, SPRING.calm); o.onChange((v) => { row.style.opacity = String(v); row.style.transform = `translateY(${(1 - v) * 8}px)`; }); return o; });
  const [p1, p2] = $$("[data-close] path", sheet);
  const closeT = new Spring(0, SPRING.calm);
  closeT.onChange((t) => { p1.setAttribute("transform", `translate(0 ${3.5 * t}) rotate(${45 * t} 10 6.5)`); p2.setAttribute("transform", `translate(0 ${-3.5 * t}) rotate(${-45 * t} 10 13.5)`); });
  let open = false, opener = null;
  const show = (from) => {
    if (open) return; open = true; opener = from;
    sheet.style.display = "block"; sheet.inert = false;
    $$("[data-menu-toggle]").forEach((t) => t.setAttribute("aria-expanded", "true"));
    lockScroll();
    s.start(1, { config: SPRING.calm }); rows.forEach((o, i) => o.start(1, { delay: 160 + i * 70 })); closeT.start(1, { delay: 120 });
    const first = $("a, button", panel); if (first) first.focus({ preventScroll: true });
  };
  const hide = () => {
    if (!open) return; open = false; sheet.inert = true;
    $$("[data-menu-toggle]").forEach((t) => t.setAttribute("aria-expanded", "false"));
    unlockScroll();
    rows.forEach((o) => o.start(0)); closeT.start(0);
    s.start(0, { config: SPRING.quick, onRest: () => { if (open) return; sheet.style.display = "none"; if (opener && opener.offsetParent !== null) opener.focus(); } });
  };
  sheet.addEventListener("click", (e) => {
    if (e.target.closest("[data-dim]") || e.target.closest("[data-close]")) { hide(); return; }
    const a = e.target.closest("a"); if (!a) return;
    const href = a.getAttribute("href") || "";
    if (href.startsWith("#")) { e.preventDefault(); hide(); const el = href.length > 1 && $(href); if (el) setTimeout(() => scrollToEl(el), 80); }
  });
  document.addEventListener("keydown", (e) => {
    if (!open) return;
    if (e.key === "Escape") { e.preventDefault(); hide(); return; }
    if (e.key !== "Tab") return;
    const items = $$("a[href], button", panel).filter((el) => el.offsetParent !== null);
    const first = items[0], last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });
  document.addEventListener("click", (e) => { const t = e.target.closest("[data-menu-toggle]"); if (t) show(t); });
  media("(min-width: 769px)", (wide) => { if (wide) hide(); });
};

// ---------------------------------------------------------------------------
// OpenUp — framed blocks flatten from a tilt as they scroll in (scrubbed)
// ---------------------------------------------------------------------------
const openUp = (el) => {
  if (TOUCH) return; // the 3D flatten repaints the whole block every frame on phones
  const RANGE = 0.7;
  let pose = { tilt: 0, from: 1 }, last = "";
  const readPose = () => { const css = getComputedStyle(html); pose = { tilt: parseFloat(css.getPropertyValue("--tilt-angle")) || 0, from: parseFloat(css.getPropertyValue("--tilt-scale")) || 1 }; last = ""; };
  readPose(); media("(width <= 560px)", readPose); media("(width <= 768px)", readPose);
  const isGrid = el.classList.contains("duo");
  scrollFrame(el, () => {
    const vh = window.innerHeight;
    const p = Math.round(smooth((vh - el.getBoundingClientRect().top) / (vh * RANGE)) * 1e4) / 1e4;
    const { tilt, from } = pose;
    const key = `${p}/${from}/${tilt}`;
    if (key === last) return; last = key;
    const parent = el.parentElement;
    if (p >= 1) { for (const prop of ["rotate", "scale", "border-radius", "transform-origin"]) el.style.removeProperty(prop); parent.style.removeProperty("perspective"); parent.style.removeProperty("perspective-origin"); return; }
    el.style.transformOrigin = "50% 0";
    el.style.scale = String(from + (1 - from) * p);
    el.style.rotate = `x ${tilt * (1 - p)}deg`;
    const pb = parent.getBoundingClientRect(), bb = el.getBoundingClientRect();
    parent.style.setProperty("perspective", "var(--tilt-perspective)");
    parent.style.setProperty("perspective-origin", `${(bb.left + bb.right) / 2 - pb.left}px ${bb.top - pb.top + el.offsetHeight / 2}px`);
    if (!isGrid) el.style.borderRadius = `calc(var(--r-card) + (var(--r-card-closed) - var(--r-card)) * ${1 - p})`;
  });
};

// ---------------------------------------------------------------------------
// LineFlow — silk ribbons of blue strands on the dark blocks (as reference)
// ---------------------------------------------------------------------------
const PER_SEGMENT = 28, PULSES = 3, SPECKS = 14;
const REVEAL_LINE = 0.8, REVEAL_FOLLOW = 0.08, TIP_GATHER = 0.14, TIP_WIDTH = 0.7, TIP_FADE = 0.18, TIP_ALPHA = 0.45, TIP_STAGGER = 0.16;
const withAlpha = (hex, a) => { const m = /^#?([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(hex.trim()); if (!m) return hex; return `rgb(${parseInt(m[1], 16)} ${parseInt(m[2], 16)} ${parseInt(m[3], 16)} / ${a})`; };
const FLOWS = {
  recall: { spine: [[0.76, 0, -0.04, 0], [0.66, 0, 0.28, 0], [0.8, 0, 0.5, 0], [1.18, 0, 0.68, 0]], spread: { from: 0.06, to: 0.32, unit: "w" }, avoid: "right", reveal: "down", twist: 0.83, fan: 0, strands: 30 },
  left: { spine: [[0, 18.7, 0, -1.5], [0, 17.1, 0, 4.8], [0, 9.2, 0, 13.2], [0, 5.5, 0, 23.3], [0, 8.5, 0, 37.4], [0, 5.2, 0, 48.5], [0, -0.5, 0, 57.3], [0, -3, 0, 62]], spread: { from: 1.4, to: 5.5, unit: "rem" }, avoid: "left", reveal: "down", twist: 3.5, fan: 0, strands: 22 },
  right: { spine: [[1, 0.5, 0, 20.5], [1, -3.9, 0, 33.9], [1, -4.8, 0, 38.3], [1, -7.9, 0, 44.9], [1, -12.7, 0, 50.2], [1, -15.2, 0, 57.3], [1, -15.5, 0, 62]], spread: { from: 1.6, to: 5, unit: "rem" }, avoid: "right", reveal: "up", twist: 1.6, fan: 0.9, strands: 22 },
};
const lineFlow = (canvas) => {
  const { spine, spread, avoid, reveal: revealDir, twist, fan, strands: count } = FLOWS[canvas.dataset.flow];
  const near = new IntersectionObserver(([entry]) => { if (!entry.isIntersecting) return; near.disconnect(); setup(); }, { rootMargin: "100% 0px" });
  near.observe(canvas);
  function setup() {
    const ctx = canvas.getContext("2d");
    const block = canvas.parentElement;
    let w = 0, h = 0, rem = 16, dpr = 1, clockNow = 0, shiftX = 0, shiftTo = 0;
    const n = spine.length;
    const P = new Float32Array(n * 2);
    const SAMPLES = Math.max(56, (n - 1) * PER_SEGMENT);
    const colors = ["#a3c6f6", "#6fa3f0", "#3d7fe6"];
    const at = (t, i) => {
      const f = clamp01(t) * (n - 1), seg = Math.min(n - 2, Math.floor(f)), u = f - seg;
      const p1 = P[seg * 2 + i], p2 = P[(seg + 1) * 2 + i];
      const p0 = seg > 0 ? P[(seg - 1) * 2 + i] : 2 * p1 - p2;
      const p3 = seg < n - 2 ? P[(seg + 2) * 2 + i] : 2 * p2 - p1;
      return 0.5 * (2 * p1 + (p2 - p0) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u + (3 * p1 - p0 - 3 * p2 + p3) * u * u * u);
    };
    const tAtY = (y) => { let lo = 0, hi = 1; for (let k = 0; k < 20; k++) { const mid = (lo + hi) / 2; if (at(mid, 1) < y) lo = mid; else hi = mid; } return (lo + hi) / 2; };
    const width = (t) => (spread.from + (spread.to - spread.from) * t) * (spread.unit === "w" ? w : rem);
    const rippleOf = (t) => (0.35 + 0.55 * t) * rem;
    const strands = Array.from({ length: count }, (_, j) => ({ u: j / (count - 1) - 0.5, color: j % 7 === 3 ? 0 : j % 3 === 0 ? 1 : 2, alpha: j % 7 === 3 ? 0.85 : 0.24 + 0.24 * hash(j), phase: hash(j + 50) * Math.PI * 2, width: j % 7 === 3 ? 1.1 : 0.8, lead: (hash(j + 800) - 0.5) * TIP_STAGGER }));
    const pulses = Array.from({ length: PULSES }, (_, k) => ({ strand: Math.floor(((k + 0.5) * count) / PULSES), p: hash(k + 90), speed: 0.22 + 0.08 * hash(k + 9) }));
    const specks = Array.from({ length: SPECKS }, (_, k) => ({ t: hash(k + 200), off: (hash(k + 300) - 0.5) * 1.6, r: 0.8 + 2.4 * hash(k + 400), a: 0.16 + 0.26 * hash(k + 500), speed: 0.02 + 0.03 * hash(k + 600), tw: hash(k + 700) * Math.PI * 2 }));
    const pts = new Float32Array(SAMPLES * 2);
    const place = () => {
      const origin = canvas.getBoundingClientRect();
      const kx = origin.width ? w / origin.width : 1, ky = origin.height ? h / origin.height : 1;
      const lines = [];
      const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
      const range = document.createRange();
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (!node.textContent.trim()) continue;
        range.selectNodeContents(node);
        for (const r of range.getClientRects()) { if (!r.width || !r.height) continue; lines.push({ top: (r.top - origin.top) * ky, bottom: (r.bottom - origin.top) * ky, left: (r.left - origin.left) * kx, right: (r.right - origin.left) * kx }); }
      }
      const gap = 1.5 * rem;
      let need = 0;
      for (let k = 0; k <= SAMPLES; k++) {
        const t = k / SAMPLES, x = at(t, 0), y = at(t, 1), reach = width(t) / 2 + rippleOf(t);
        for (const l of lines) {
          if (y + reach < l.top || y - reach > l.bottom) continue;
          if (avoid === "right" && l.left < x) need = Math.max(need, l.right + gap - (x - reach));
          if (avoid === "left" && l.right > x) need = Math.max(need, x + reach - (l.left - gap));
        }
      }
      shiftTo = avoid === "right" ? need : -need;
    };
    const refresh = (snap = false) => {
      rem = remPx();
      spine.forEach(([sx, rx, sy, ry], i) => { P[i * 2] = sx * w + rx * rem; P[i * 2 + 1] = sy * h + ry * rem; });
      if (snap || !block.style.rotate) place();
      if (snap) shiftX = shiftTo;
    };
    const layout = () => { w = canvas.offsetWidth; h = canvas.offsetHeight; dpr = CANVAS_DPR(); canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); refresh(true); };
    let front = Number.NaN, progress = 1, edge = revealDir === "up" ? 1 : 0;
    const advance = (dt) => {
      progress = 1;
      if (!revealDir || REDUCED) return;
      const box = canvas.getBoundingClientRect();
      const target = (window.innerHeight * REVEAL_LINE - box.top) * (box.height ? h / box.height : 1);
      front = Number.isNaN(front) ? target : front + (target - front) * perFrame(REVEAL_FOLLOW, dt);
      const y0 = at(0, 1), y1 = at(1, 1);
      progress = y1 > y0 ? clamp01((front - y0) / (y1 - y0)) : 1;
      edge = revealDir === "down" ? tAtY(y0 + progress * (y1 - y0)) : tAtY(y1 - progress * (y1 - y0));
    };
    let tipK = 0;
    const span = (lead) => {
      tipK = revealDir ? smooth((1 - progress) / 0.15) : 0;
      if (!revealDir || progress >= 1) return { a: 0, b: 1, tip: false };
      const off = lead * (1 - progress);
      return revealDir === "down" ? { a: 0, b: clamp01(edge + off), tip: true } : { a: clamp01(edge - off), b: 1, tip: true };
    };
    const trace = (s, now, a, b, tip) => {
      for (let k = 0; k < SAMPLES; k++) {
        const t = a + ((b - a) * k) / (SAMPLES - 1);
        const x = at(t, 0) + shiftX, y = at(t, 1), d = 0.001;
        const tx = at(Math.min(1, t + d), 0) - at(Math.max(0, t - d), 0), ty = at(Math.min(1, t + d), 1) - at(Math.max(0, t - d), 1);
        const len = Math.hypot(tx, ty) || 1;
        const turn = Math.cos(t * twist * Math.PI - now * 0.35 + s.u * fan * Math.PI);
        const ripple = rippleOf(t) * Math.sin(t * 7 + now * 0.9 + s.phase);
        const gather = tip ? 1 - (1 - TIP_WIDTH) * tipK * (1 - smooth((revealDir === "down" ? b - t : t - a) / TIP_GATHER)) : 1;
        const off = (width(t) * s.u * turn + ripple) * gather;
        pts[k * 2] = x + (-ty / len) * off; pts[k * 2 + 1] = y + (tx / len) * off;
      }
    };
    const paint = (color, a, b, tip) => {
      if (!tip) return color;
      const f = Math.min(1, TIP_FADE / Math.max(b - a, 1e-4)), lastI = SAMPLES - 1;
      const k = Math.round((revealDir === "down" ? 1 - f : f) * lastI);
      const [from, to] = revealDir === "down" ? [k, lastI] : [k, 0];
      const g = ctx.createLinearGradient(pts[from * 2], pts[from * 2 + 1], pts[to * 2], pts[to * 2 + 1]);
      g.addColorStop(0, color); g.addColorStop(1, withAlpha(color, 1 - (1 - TIP_ALPHA) * tipK));
      return g;
    };
    const stroke = (from = 0, to = SAMPLES - 1) => {
      ctx.beginPath(); ctx.moveTo(pts[from * 2], pts[from * 2 + 1]);
      for (let k = from + 1; k <= to; k++) { const mx = (pts[(k - 1) * 2] + pts[k * 2]) / 2, my = (pts[(k - 1) * 2 + 1] + pts[k * 2 + 1]) / 2; ctx.quadraticCurveTo(pts[(k - 1) * 2], pts[(k - 1) * 2 + 1], mx, my); }
      ctx.lineTo(pts[to * 2], pts[to * 2 + 1]); ctx.stroke();
    };
    const draw = (now, dt) => {
      advance(dt);
      shiftX += (shiftTo - shiftX) * perFrame(0.06, dt);
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height);
      if (progress <= 0) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.globalCompositeOperation = "lighter"; ctx.lineCap = "round";
      for (const s of strands) {
        const { a, b, tip } = span(s.lead);
        if (b - a < 0.004) continue;
        trace(s, now, a, b, tip);
        ctx.strokeStyle = paint(colors[s.color], a, b, tip);
        if (s.color === 0) { ctx.globalAlpha = 0.1; ctx.lineWidth = 5; stroke(); }
        ctx.globalAlpha = s.alpha; ctx.lineWidth = s.width; stroke();
      }
      ctx.lineWidth = 1.5;
      for (const p of pulses) {
        p.p = (p.p + p.speed * dt) % 1.25;
        const s = strands[p.strand];
        const { a, b, tip } = span(s.lead);
        if (b - a < 0.05) continue;
        trace(s, now, a, b, tip);
        ctx.strokeStyle = paint(colors[0], a, b, tip);
        const head = Math.round(p.p * (SAMPLES - 1));
        for (let k = 1; k <= 8; k++) { const lo = head - k, hi = head - k + 1; if (hi < 1 || lo > SAMPLES - 2) continue; ctx.globalAlpha = 0.6 * (1 - k / 9); stroke(Math.max(0, lo), Math.min(SAMPLES - 1, hi)); }
      }
      ctx.fillStyle = colors[1];
      for (const sp of specks) {
        sp.t = (sp.t + sp.speed * dt) % 1;
        const t = sp.t;
        if (revealDir && progress < 1 && (revealDir === "down" ? t > edge : t < edge)) continue;
        const x = at(t, 0) + shiftX + sp.off * width(t) * 0.5, y = at(t, 1);
        const fade = Math.min(1, t / 0.15, (1 - t) / 0.15);
        ctx.globalAlpha = sp.a * fade * (0.6 + 0.4 * Math.sin(now * 1.3 + sp.tw));
        ctx.beginPath(); ctx.arc(x, y, sp.r, 0, Math.PI * 2); ctx.fill();
      }
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
    };
    layout(); draw(0, 0);
    new ResizeObserver(() => { layout(); draw(clockNow, 0); }).observe(canvas);
    if (REDUCED) return;
    const clock = createFrameClock();
    let frames = 0, unsubscribe = null;
    new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting && !unsubscribe) { clock.reset(); unsubscribe = subscribeToTicker((time) => { const { dt } = clock.tick(time); clockNow += dt; if (++frames % 90 === 0) refresh(); draw(clockNow, dt); }); }
      else if (!entry.isIntersecting && unsubscribe) { unsubscribe(); unsubscribe = null; }
    }).observe(canvas);
  }
};

// ---------------------------------------------------------------------------
// Self-assessment timeline — white dot, a lime pulse down the rule, lime dot
// ---------------------------------------------------------------------------
const recallTimeline = (ol) => {
  const items = $$(":scope > li", ol);
  const last = items[items.length - 1];
  const pulseEl = make("span", "", { "aria-hidden": "true" });
  pulseEl.style.cssText = "position:absolute;top:0;left:-.21875rem;width:.375rem;height:.75rem;border-radius:99rem;background:var(--lime)";
  ol.prepend(pulseEl);
  const ringEl = make("span", "dot", { "aria-hidden": "true" }); ringEl.style.background = "var(--lime)";
  const whiteDot = $(".dot", items[0]), limeDot = $(".dot", last);
  last.insertBefore(ringEl, limeDot);
  const white = new Spring(0), lime = new Spring(0), pulse = new Spring(0), ring = new Spring(1);
  let y0 = 0, y1 = 0;
  white.onChange((v) => { whiteDot.style.transform = `scale(${v})`; });
  lime.onChange((v) => { limeDot.style.transform = `scale(${v})`; });
  const drawPulse = (p) => { pulseEl.style.opacity = String(Math.max(0, Math.min(1, p * 8, (1 - p) * 5))); pulseEl.style.transform = `translateY(${y0 + (y1 - y0) * p - 6}px)`; };
  pulse.onChange(drawPulse);
  ring.onChange((r) => { ringEl.style.opacity = String(0.45 * Math.max(0, 1 - r) * Math.min(1, r * 12)); ringEl.style.transform = `scale(${1 + r * 1.6})`; });
  whiteDot.style.transform = "scale(0)"; limeDot.style.transform = "scale(0)"; drawPulse(0); ringEl.style.opacity = "0";
  const travel = { tension: 70, friction: 20 };
  let played = false;
  playOnce(ol, () => {
    played = true; y0 = items[0].offsetTop + 10; y1 = last.offsetTop + 10;
    white.start(1, { delay: 150, config: SPRING.calm });
    pulse.start(1, { from: 0, delay: 450, config: travel });
    lime.start(1, { delay: 1050, config: SPRING.calm });
    ring.start(1, { from: 0, delay: 1050, config: SPRING.slow });
  });
  hoverFocus(ol.closest("article"), (on) => {
    if (!on || !played) return;
    pulse.start(1, { from: 0, config: travel });
    lime.start(0.7, { delay: 480, config: SPRING.quick, onRest: () => lime.start(1, { config: SPRING.quick }) });
    ring.start(1, { from: 0, delay: 600, config: SPRING.slow });
  });
};

// ---------------------------------------------------------------------------
// Tier pixel art — a 32×22 grid of 2px dots; the picture grows out of it.
// Each picture says what the tier means. Supporter: hands hold a seedling
// (a commitment), the hands first, then the seedling rises. Partner: two arms
// clasp and a leaf grows from the handshake (working together). Champion: a
// lighthouse builds up, then its light spreads out (leading the way).
// ---------------------------------------------------------------------------
const ART = {
  supporter: [
    ".......##...##.......",
    "......####.####......",
    ".....#####.#####.....",
    ".....#####.#####.....",
    "......####.####......",
    "........##.##........",
    "..........#..........",
    "..........#..........",
    "........#####........",
    "#.....#########.....#",
    "##...###########...##",
    "###.#############.###",
    ".#########.#########.",
    "..########.########..",
    "....######.######....",
    "......####.####......",
  ],
  partner: [
    "..........#..........",
    ".........###.........",
    "........##.##........",
    ".......###.###.......",
    ".......###.###.......",
    "........##.##........",
    ".........###.........",
    "..........#..........",
    "..........#..........",
    ".......#######.......",
    ".....###########.....",
    "....####.#.#.####....",
    "..######.#.#.######..",
    ".####..#######..####.",
    "###...............###",
    "##.................##",
  ],
  champion: [
    "...........#...........",
    ".#........###........#.",
    "#.#.#....#####....#.#.#",
    "########.#.#.#.########",
    "#.#.#....#####....#.#.#",
    ".#......#######......#.",
    "..........###..........",
    "..........###..........",
    ".........#####.........",
    ".........#...#.........",
    ".........#####.........",
    "........#######........",
    "........#.....#........",
    "........#######........",
    ".......#########.......",
    ".#####################.",
  ],
};
const tierArt = (svg) => {
  const kind = svg.dataset.art, map = ART[kind];
  const PITCH = 14, ORIGIN = 7, COLS = 32, ROWS = 22, DOT_R = 1, PIXEL_R = 5, DOT_OPACITY = 0.4, GROW = 0.4;
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) svg.appendChild(svgEl("circle", { cx: ORIGIN + c * PITCH, cy: ORIGIN + r * PITCH, r: DOT_R, fill: "#fff", "fill-opacity": DOT_OPACITY }));
  const offC = Math.floor((COLS - map[0].length) / 2), offR = Math.floor((ROWS - map.length) / 2);
  const cells = [];
  map.forEach((row, r) => [...row].forEach((ch, c) => { if (ch === "#") cells.push([c + offC, r + offR]); }));
  const circles = cells.map(([c, r]) => { const el = svgEl("circle", { cx: ORIGIN + c * PITCH, cy: ORIGIN + r * PITCH, r: DOT_R, fill: "#fff", "fill-opacity": DOT_OPACITY }); svg.appendChild(el); return el; });
  const cx = cells.reduce((s, [c]) => s + c, 0) / cells.length, cy = cells.reduce((s, [, r]) => s + r, 0) / cells.length;
  const order = {
    supporter: (c, r) => -r + hash(c) * 0.4,
    partner: (c, r) => (r - offR >= 9 ? -Math.abs(c - cx) : 40 - r) + hash(c + r) * 0.3,
    champion: (c, r) => (r - offR <= 6 && Math.abs(c - cx) > 3 ? 60 + Math.abs(c - cx) : -r) + hash(c) * 0.3,
  }[kind];
  const keys = cells.map(([c, r]) => order(c, r));
  const lo = Math.min(...keys), range = Math.max(1e-6, Math.max(...keys) - lo);
  const starts = keys.map((k) => ((k - lo) / range) * (1 - GROW));
  const a = new Spring(REDUCED ? 1 : 0, { duration: 1400, easing: easings.easeInOutCubic });
  const w = new Spring(1, { tension: 40, friction: 18 });
  let oc = 0, or = 0;
  const render = () => {
    const av = a.get(), wv = w.get();
    circles.forEach((el, i) => {
      const g = smooth(clamp01((av - starts[i]) / GROW));
      let rad = DOT_R + (PIXEL_R - DOT_R) * g;
      if (wv < 1) { const d = Math.hypot(cells[i][0] - oc, cells[i][1] - or); rad *= 1 - 0.38 * Math.exp(-((d - wv * 26) ** 2) / (2 * 1.6 * 1.6)) * (1 - wv); }
      const rv = rad.toFixed(2); if (el.__r !== rv) { el.__r = rv; el.setAttribute("r", rv); el.setAttribute("fill-opacity", (DOT_OPACITY + (1 - DOT_OPACITY) * g).toFixed(3)); }
    });
  };
  a.onChange(render); w.onChange(render); render();
  playOnce(svg, () => a.start(1, { delay: 250 }));
  if (!matchMedia(FINE_HOVER).matches) return;
  let lastFire = 0;
  const fire = (e) => {
    const now = performance.now(); if (now - lastFire < 1100) return; lastFire = now;
    const box = svg.getBoundingClientRect();
    oc = (((e.clientX - box.left) / box.width) * 448 - ORIGIN) / PITCH; or = (((e.clientY - box.top) / box.height) * 308 - ORIGIN) / PITCH;
    w.start(1, { from: 0 });
  };
  const card = svg.closest("article");
  card.addEventListener("mouseenter", fire); card.addEventListener("mousemove", fire);
};

// ---------------------------------------------------------------------------
// About — growth row: four dot-matrix pictures on the tier grid, seed to tree
// (self-assessment, then the three tiers). When the section comes into view the
// stages rise one after another, each picture grows from the ground up, then
// the title, text and link follow (CSS, --d). A fine pointer over a stage
// sends a ripple up through its dots.
// ---------------------------------------------------------------------------
const GROW_ART = {
  seed: [
    ".............",
    ".....###.....",
    "....#####....",
    ".....###.....",
    ".###########.",
  ],
  sprout: [
    "..##.....##..",
    ".####...####.",
    "..####.####..",
    "....##.##....",
    "......#......",
    "......#......",
    "......#......",
    ".###########.",
  ],
  sapling: [
    "......#......",
    ".....###.....",
    "....#####....",
    ".....###.....",
    ".##...#...##.",
    "####..#..####",
    ".####.#.####.",
    "...#######...",
    "......#......",
    "......#......",
    "......#......",
    ".###########.",
  ],
  tree: [
    "....#####....",
    "..#########..",
    ".###########.",
    "#############",
    "#############",
    "#############",
    ".###########.",
    "..#########..",
    "....#####....",
    "....##.##....",
    "......#......",
    "......#......",
    "......#......",
    "......#......",
    ".....###.....",
    ".###########.",
  ],
};
const aboutGrowth = () => {
  const root = $("[data-about]");
  if (!root) return;
  const PITCH = 14, ORIGIN = 7, DOT_R = 1.1, PIXEL_R = 5, GROW = 0.45;
  const fine = matchMedia(FINE_HOVER).matches;
  const stages = $$("[data-growth]", root).map((svg, n) => {
    const map = GROW_ART[svg.dataset.growth], cols = map[0].length, rows = map.length;
    svg.setAttribute("viewBox", `0 0 ${cols * PITCH} ${rows * PITCH}`);
    svg.style.setProperty("--rows", rows);
    const cells = [];
    map.forEach((row, r) => [...row].forEach((ch, c) => {
      const el = svgEl("circle", { cx: ORIGIN + c * PITCH, cy: ORIGIN + r * PITCH, r: DOT_R, class: ch === "#" ? "grow__px" : "grow__dot" });
      svg.appendChild(el);
      if (ch === "#") cells.push({ el, r, start: ((rows - 1 - r) / Math.max(1, rows - 1)) * (1 - GROW) * 0.9 + hash(c + r * 7 + n) * (1 - GROW) * 0.1 });
    }));
    const a = new Spring(REDUCED ? 1 : 0, { duration: 900 + rows * 30, easing: easings.easeInOutCubic });
    const w = new Spring(1, { tension: 60, friction: 20 });
    const render = () => {
      const av = a.get(), wv = w.get();
      cells.forEach(({ el, r, start }) => {
        const g = smooth(clamp01((av - start) / GROW));
        let rad = DOT_R + (PIXEL_R - DOT_R) * g;
        if (wv < 1) rad *= 1 + 0.32 * Math.exp(-(((rows - 1 - r) - wv * (rows + 4)) ** 2) / 3) * (1 - wv * 0.6);
        const rv = rad.toFixed(2); if (el.__r === rv) return; el.__r = rv; el.setAttribute("r", rv); el.style.opacity = (0.25 + 0.75 * g).toFixed(3);
      });
    };
    a.onChange(render); w.onChange(render); render();
    if (fine) svg.closest("li").addEventListener("mouseenter", () => { if (a.get() > 0.99) w.start(1, { from: 0 }); });
    return a;
  });
  playOnce(root, () => {
    root.classList.add("is-in");
    stages.forEach((a, n) => a.start(1, { delay: 750 + n * 200 }));
  });
};

// ---------------------------------------------------------------------------
// Steps timeline — "the front" (viewport centre over the track, damped 12/s)
// draws the connector, crossfades tiles to lime, and glides the glass plate.
// Connector and markers are placed from the real tile centres.
// ---------------------------------------------------------------------------
const offsetIn = (el, ol) => { let y = 0; for (let n = el; n && n !== ol; n = n.offsetParent) y += n.offsetTop; return y; };
const stepsTrack = (ol) => {
  const listeners = [];
  let front = -1, version = 0;
  const emit = () => { if (front >= 0) for (const fn of listeners) fn(front, version); };
  const tiles = $$("[data-step-tile]", ol);
  const desktop = ol.classList.contains("steps");
  // the timeline line + markers, measured
  let line = $("[data-steps-line]", ol);
  if (!line) { line = make("span", "steps__line dashes-y", { "data-steps-line": "" }); ol.appendChild(line); }
  const marks = $$(".steps__mark", ol);
  const placeTrack = () => {
    if (!tiles.length || !tiles[0].offsetParent) return;
    const ys = tiles.map((t) => offsetIn(t, ol) + t.offsetHeight / 2);
    const x = desktop ? ol.offsetWidth / 2 : offsetIn(tiles[0], ol) * 0 + tiles[0].offsetLeft + tiles[0].offsetWidth / 2 + (tiles[0].closest("li")?.offsetLeft || 0);
    line.style.left = `${x}px`; line.style.top = `${ys[0]}px`; line.style.height = `${ys[ys.length - 1] - ys[0]}px`;
    marks.forEach((m, i) => { m.style.top = `${ys[i] - m.offsetHeight / 2}px`; m.style.left = `${x}px`; });
  };
  placeTrack();
  for (const tile of tiles) {
    const fill = make("span", "tile__fill", { "aria-hidden": "true" });
    fill.textContent = tile.textContent; fill.style.opacity = "0"; fill.style.transform = "scale(0.92)";
    tile.appendChild(fill);
    let measured = -1, mark = 0, range = 1, prev = -1;
    listeners.push((f, v) => {
      if (v !== measured) { measured = v; mark = offsetIn(tile, ol) + tile.offsetHeight / 2; range = (tile.closest("li")?.offsetHeight ?? tile.offsetHeight) * 0.6; }
      const o = Math.round(smooth((f - (mark - range / 2)) / range) * 1000) / 1000;
      if (o === prev) return; prev = o;
      fill.style.opacity = String(o); fill.style.transform = `scale(${0.92 + o * 0.08})`;
    });
  }
  line.style.transformOrigin = "50% 0%"; line.style.transform = "scaleY(0)";
  { let measured = -1, top = 0, height = 1, prev = -1;
    listeners.push((f, v) => {
      if (v !== measured) { measured = v; top = offsetIn(line, ol); height = line.offsetHeight || 1; }
      const r = Math.round(clamp01((f - top) / height) * 10000) / 10000;
      if (r !== prev) { prev = r; line.style.transform = `scaleY(${r})`; }
    }); }
  const plate = $("[data-steps-plate]", ol);
  let prevKey = "", rows = [], measuredRows = -1;
  const placePlate = (y, h) => { const key = `${y.toFixed(2)}/${h.toFixed(2)}`; if (key === prevKey) return; prevKey = key; plate.style.transform = `translateY(${y.toFixed(2)}px)`; plate.style.height = `${h.toFixed(2)}px`; plate.style.opacity = "1"; };
  listeners.push((f, v) => {
    if (v !== measuredRows) { measuredRows = v; rows = $$(":scope > li", ol).map((row) => { const tile = $("[data-step-tile]", row); return { y: row.offsetTop, h: row.offsetHeight, mark: tile ? offsetIn(tile, ol) + tile.offsetHeight / 2 : row.offsetTop + row.offsetHeight / 2 }; }); }
    if (!rows.length) return;
    let k = 0;
    while (k < rows.length - 1 && f >= rows[k + 1].mark) k++;
    const a = rows[k], b = rows[Math.min(k + 1, rows.length - 1)];
    const t = b === a || f <= a.mark ? 0 : smooth((f - a.mark) / (b.mark - a.mark));
    placePlate(a.y + (b.y - a.y) * t, a.h + (b.h - a.h) * t);
  });
  new ResizeObserver(() => { version += 1; placeTrack(); emit(); }).observe(ol);
  scrollFrame(ol, (dt) => {
    const target = Math.min(ol.offsetHeight, Math.max(0, window.innerHeight / 2 - ol.getBoundingClientRect().top));
    const next = front < 0 || dt === 0 ? target : damp(front, target, 12, dt);
    const settled = Math.abs(next - target) < 0.05 ? target : next;
    if (settled === front) return; front = settled; emit();
  });
};

// ---------------------------------------------------------------------------
// Rails, directory cube, envelope, newsletter, footer, cursor dots
// ---------------------------------------------------------------------------
const cardRail = (rail) => {
  const thumb = $("[data-rail-thumb]", rail.nextElementSibling);
  const update = () => {
    const max = rail.scrollWidth - rail.clientWidth;
    const ratio = rail.scrollWidth > 0 ? Math.min(1, rail.clientWidth / rail.scrollWidth) : 0.73;
    thumb.style.width = `${ratio * 100}%`; thumb.style.marginLeft = `${(max > 0 ? rail.scrollLeft / max : 0) * (1 - ratio) * 100}%`;
  };
  update(); rail.addEventListener("scroll", update, { passive: true }); new ResizeObserver(update).observe(rail);
};
const directoryCube = (svg) => {
  const lid = $("[data-lid]", svg), shade = $("[data-lid-shade]", svg);
  const l = new Spring(0, { tension: 120, friction: 18 });
  l.onChange((v) => { lid.style.transform = `translateY(${-v}px)`; shade.style.opacity = String(Math.min(0.5, v / 20)); });
  let up = false, hover = false, inView = false, timer = 0;
  const target = () => l.start(hover ? 22 : up ? 10 : 0);
  const sync = () => { clearInterval(timer); if (!inView || hover) { up = false; target(); return; } timer = setInterval(() => { up = !up; target(); }, 3200); };
  inViewFlag(svg, (v) => { inView = v; sync(); });
  hoverFocus(svg.closest("article"), (on) => { hover = on; sync(); target(); });
};
const newsletterEnvelope = (box) => {
  const pose = $("[data-envelope-pose]", box), section = box.closest("section");
  const REST = { roll: -3, pitch: 14, yaw: -20 }, cfg = { tension: 110, friction: 20 };
  const s = { pitch: new Spring(REST.pitch, cfg), yaw: new Spring(REST.yaw, cfg), roll: new Spring(REST.roll, cfg) };
  bind([s.pitch, s.yaw, s.roll], (p, y, r) => { pose.style.transform = `rotateX(${p}deg) rotateY(${y}deg) rotate(${r}deg)`; });
  if (!matchMedia(FINE_POINTER).matches) return;
  const clamp = (v) => Math.max(-1, Math.min(1, v));
  let inView = false;
  const rest = () => { s.pitch.start(REST.pitch); s.yaw.start(REST.yaw); s.roll.start(REST.roll); };
  inViewFlag(box, (v) => { inView = v; if (!v) rest(); });
  section.addEventListener("pointermove", (e) => {
    if (!inView) return;
    const r = box.getBoundingClientRect();
    const nx = clamp((e.clientX - (r.left + r.width / 2)) / 520), ny = clamp((e.clientY - (r.top + r.height / 2)) / 520);
    s.yaw.start(nx * 28); s.pitch.start(-ny * 20); s.roll.start(-nx * 4);
  });
  section.addEventListener("pointerleave", rest);
};
const newsletterForm = (form) => {
  const rule = $("[data-focus-rule]", form);
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const btn = $("button", form);
    const msg = { "zh-Hant": "已訂閱 ✓", "zh-Hans": "已订阅 ✓" }[window.BFN_LANG] || "Subscribed ✓";
    const label = btn.querySelector("span:last-child") || btn; label.textContent = msg;
  });
  if (!MOTION) { rule.remove(); return; }
  const p = new Spring(0, SPRING.calm);
  p.onChange((v) => { rule.style.transform = `scaleX(${v})`; rule.style.opacity = String(Math.min(1, v * 3)); });
  const input = $("input", form);
  input.addEventListener("focus", () => p.start(1)); input.addEventListener("blur", () => p.start(0));
};
const footerReveal = () => {
  const cover = $("[data-footer-cover]"), under = $("[data-footer-under]"), end = $("[data-footer-end]");
  const word = $("[data-wordmark]"), textSpan = word.firstElementChild;
  const chars = [...textSpan.textContent];
  const START = 0.02, SPAN = 0.45;
  const turn = chars.length > 1 ? (1 - START - SPAN) / (chars.length - 1) : 0;
  let fits = false, tuck = 0, shown = 0, letters = [], mode = null;
  const measure = () => {
    const node = textSpan.firstChild, box = word.getBoundingClientRect();
    const top = (word.parentElement?.getBoundingClientRect().top ?? box.top) - box.top;
    const range = document.createRange(); let i = 0;
    return { top, xs: chars.map((ch) => { range.setStart(node, i); range.setEnd(node, i + ch.length); i += ch.length; return range.getBoundingClientRect().left - box.left; }) };
  };
  const split = () => {
    letters.forEach((l) => l.remove());
    const { top, xs } = measure();
    letters = chars.map((ch, i) => { const s = make("span", "", { "aria-hidden": "true" }); s.style.cssText = `position:absolute;left:${xs[i]}px;top:${top}px;white-space:pre`; s.textContent = ch; word.appendChild(s); return s; });
    textSpan.style.opacity = "0";
  };
  const scrub = () => letters.forEach((s, i) => { s.style.transform = `translateY(${(1 - smooth((shown - START - i * turn) / SPAN)) * 105}%)`; });
  const check = () => {
    tuck = parseFloat(getComputedStyle(under).paddingTop) || 0;
    const next = under.offsetHeight - tuck <= window.innerHeight;
    if (next === fits && mode) { if (mode === "scrub") { split(); scrub(); } return; }
    fits = next;
    under.classList.toggle("is-sticky", fits);
    if (fits) { mode = "scrub"; split(); scrub(); }
    else if (mode !== "rise") {
      mode = "rise"; split();
      letters.forEach((s) => { s.style.opacity = "0"; s.style.transform = "translateY(40%)"; });
      let left = letters.length;
      playOnce(word, () => letters.forEach((s, i) => {
        const p = new Spring(0, SPRING.slow);
        p.onChange((v) => { s.style.opacity = String(v); s.style.transform = `translateY(${(1 - v) * 40}%)`; });
        p.start(1, { delay: 150 + i * 70, onRest: () => { if (--left === 0 && mode === "rise") { letters.forEach((l) => l.remove()); letters = []; textSpan.style.removeProperty("opacity"); } } });
      }));
    }
  };
  document.fonts.ready.then(check);
  check();
  new ResizeObserver(check).observe(under);
  scrollFrame(end, () => {
    if (!fits) return;
    const h = under.offsetHeight - tuck; if (h <= 0) return;
    const v = Math.round(clamp01((window.innerHeight - cover.getBoundingClientRect().bottom) / h) * 1e4) / 1e4;
    if (v === shown) return; shown = v; scrub();
  }, "0px 0px 25% 0px");
};
const cursorDots = () => {
  if (TOUCH) { $("[data-cursor-dots]").remove(); return; }
  const canvas = $("[data-cursor-dots]"), main = canvas.closest("main"), ctx = canvas.getContext("2d");
  const fine = matchMedia(FINE_POINTER);
  const PITCH = 1.25, DOT = 0.22, WIDTH = 3.5, ALPHA = 0.4, TRAIL_LIFE = 0.8, TRAIL_STEP = 0.5, TRAIL_MAX = 140, FOLLOW = 0.35;
  let rem = 16, dpr = 1;
  const color = "#1a5edb";
  const measure = () => { rem = remPx(); dpr = CANVAS_DPR(); canvas.width = Math.round(canvas.clientWidth * dpr); canvas.height = Math.round(canvas.clientHeight * dpr); };
  measure();
  const pointer = { x: 0, y: 0, in: false }, head = { x: 0, y: 0 }, anchor = { x: 0, y: 0 }, trail = [];
  const clock = createFrameClock();
  let now = 0, unsubscribe = null;
  const draw = (dt) => {
    const k = perFrame(FOLLOW, dt);
    head.x += (pointer.x - head.x) * k; head.y += (pointer.y - head.y) * k;
    const step = TRAIL_STEP * rem;
    if (pointer.in) {
      const gap = Math.hypot(head.x - anchor.x, head.y - anchor.y), n = Math.floor(gap / step);
      if (n > 0) { const sx = anchor.x, sy = anchor.y; for (let i = 1; i <= n; i++) { const f = (i * step) / gap; trail.push({ x: sx + (head.x - sx) * f, y: sy + (head.y - sy) * f, t: now }); } const tip = trail[trail.length - 1]; anchor.x = tip.x; anchor.y = tip.y; while (trail.length > TRAIL_MAX) trail.shift(); }
    }
    while (trail.length && now - trail[0].t > TRAIL_LIFE) trail.shift();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!trail.length) { if (!pointer.in || Math.hypot(pointer.x - head.x, pointer.y - head.y) < 0.5) { if (unsubscribe) unsubscribe(); unsubscribe = null; } return; }
    const W = WIDTH * rem, pitch = PITCH * rem, box = main.getBoundingClientRect();
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const p of trail) { x0 = Math.min(x0, p.x - 2 * W); x1 = Math.max(x1, p.x + 2 * W); y0 = Math.min(y0, p.y - 2 * W); y1 = Math.max(y1, p.y + 2 * W); }
    x0 = Math.max(x0, box.left, 0); x1 = Math.min(x1, box.right, window.innerWidth); y0 = Math.max(y0, box.top, 0); y1 = Math.min(y1, box.bottom, window.innerHeight);
    if (x1 <= x0 || y1 <= y0) return;
    ctx.save(); ctx.scale(dpr, dpr);
    const at = canvas.getBoundingClientRect(); ctx.translate(-at.left, -at.top);
    ctx.fillStyle = color;
    const ox = box.left, oy = box.top;
    for (let gy = Math.ceil((y0 - oy) / pitch) * pitch + oy; gy <= y1; gy += pitch) for (let gx = Math.ceil((x0 - ox) / pitch) * pitch + ox; gx <= x1; gx += pitch) {
      let v = 0;
      for (const p of trail) { const life = 1 - (now - p.t) / TRAIL_LIFE, r = W * (0.3 + 0.7 * life), d = Math.hypot(gx - p.x, gy - p.y); if (d > 2 * r) continue; v = Math.max(v, Math.pow(life, 1.3) * Math.exp(-((d / r) ** 2))); }
      if (v < 0.05) continue;
      ctx.globalAlpha = ALPHA * v; ctx.beginPath(); ctx.arc(gx, gy, DOT * rem * (0.4 + 0.6 * v), 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  };
  const run = () => { if (unsubscribe) return; clock.reset(); unsubscribe = subscribeToTicker((time) => { const { dt } = clock.tick(time); now += dt; draw(dt); }); };
  window.addEventListener("pointermove", (e) => {
    if (!fine.matches || e.pointerType !== "mouse") return;
    if (!pointer.in) { head.x = anchor.x = e.clientX; head.y = anchor.y = e.clientY; }
    pointer.x = e.clientX; pointer.y = e.clientY; pointer.in = true; run();
  }, { passive: true });
  html.addEventListener("pointerleave", () => { pointer.in = false; });
  window.addEventListener("resize", measure);
};

// ---------------------------------------------------------------------------
// TNFD survey pop-up — slides up once the reader is 40% down (or after 25 s),
// once per session; dismissible; the answer only shows a thank-you (no backend).
// ---------------------------------------------------------------------------
const tnfdSurvey = () => {
  const box = $("[data-survey]");
  try { if (sessionStorage.getItem("bfn-survey")) return; } catch (e) {}
  const s = new Spring(0, SPRING.calm);
  s.onChange((v) => { box.style.transform = `translateY(${(1 - v) * 130}%)`; box.style.opacity = String(Math.min(1, v * 2)); });
  let shown = false;
  const show = () => { if (shown) return; shown = true; box.hidden = false; s.start(1); };
  const close = () => { try { sessionStorage.setItem("bfn-survey", "1"); } catch (e) {} s.start(0, { config: SPRING.quick, onRest: () => { box.hidden = true; } }); };
  window.addEventListener("scroll", () => { const max = document.documentElement.scrollHeight - innerHeight; if (max > 0 && scrollY / max > 0.4) show(); }, { passive: true });
  setTimeout(() => whenPreloaderDone(show), 25000);
  $("[data-survey-close]", box).addEventListener("click", close);
  $("[data-survey-opts]", box).addEventListener("click", (e) => {
    if (!e.target.closest("button")) return;
    $("[data-survey-opts]", box).hidden = true; $("[data-survey-thanks]", box).hidden = false;
    setTimeout(close, 2200);
  });
};

// ---------------------------------------------------------------------------
// Mega menu (desktop) — hovering a nav item drops a full-width panel that
// previews that section's sub-pages: big section title, a rule, the page list
// and a photo. The sub-pages are a preview only (not links in the demo).
// One panel per header: the hero header and the scroll bar.
// ---------------------------------------------------------------------------
const MEGA = {
  about: {
    img: "img/about-mangrove.jpg",
    title: ["About", "關於計劃", "关于计划"],
    lead: ["What Business for Nature is, and why Ocean Park runs it.", "認識「與自然同行企業計劃」，以及海洋公園推動它的原因。", "认识“与自然同行企业计划”，以及海洋公园推动它的原因。"],
    pages: [
      [["Scheme overview", "計劃簡介", "计划简介"], ["Aims, timeline and who can join", "目標、時間表及參加資格", "目标、时间表及参加资格"]],
      [["Ocean Park and conservation", "海洋公園與保育", "海洋公园与保育"], ["Nearly 50 years caring for Hong Kong's nature", "近 50 年守護香港自然", "近 50 年守护香港自然"]],
      [["Partners", "合作夥伴", "合作伙伴"], ["Organisations that back the scheme", "支持計劃的機構", "支持计划的机构"]],
      [["FAQ", "常見問題", "常见问题"], ["Eligibility, data and privacy", "參加資格、資料及私隱", "参加资格、资料及隐私"]],
    ],
  },
  why: {
    img: "img/hero-cleanup.jpg",
    title: ["Why join", "為何加入", "为何加入"],
    lead: ["What a company gets from taking part.", "企業參與可以得到甚麼。", "企业参与可以得到什么。"],
    pages: [
      [["Member benefits", "會員權益", "会员权益"], ["Recognition, events and expert support", "認可、活動及專家支援", "认可、活动及专家支援"]],
      [["Self-assessment", "自我評估", "自我评估"], ["Twelve questions, a score in three minutes", "十二道問題，三分鐘得出分數", "十二道问题，三分钟得出分数"]],
      [["Member dashboard", "會員主頁", "会员主页"], ["Track progress towards the next tier", "追蹤升級進度", "追踪升级进度"]],
      [["Reporting and TNFD", "匯報與 TNFD", "汇报与 TNFD"], ["How the scheme supports your disclosures", "計劃如何配合企業披露", "计划如何配合企业披露"]],
    ],
  },
  scheme: {
    img: "img/hero-coral.jpg",
    title: ["Scheme", "認可計劃", "认可计划"],
    lead: ["Three tiers and one clear path upward.", "三個級別，一條清晰的晉升路徑。", "三个级别，一条清晰的晋升路径。"],
    pages: [
      [["The three tiers", "三個級別", "三个级别"], ["Supporter, Partner, Champion", "支持者、夥伴、領航者", "支持者、伙伴、领航者"]],
      [["Assessment criteria", "評審準則", "评审准则"], ["What Ocean Park looks for at each tier", "每個級別的評審重點", "每个级别的评审重点"]],
      [["How to apply", "申請流程", "申请流程"], ["From account to recognition in about four weeks", "由開戶到獲得認可約四星期", "由开户到获得认可约四星期"]],
      [["Annual renewal", "年度續期", "年度续期"], ["Keep your tier, or move up a level", "保留級別或晉升一級", "保留级别或晋升一级"]],
    ],
  },
  members: {
    img: "img/hero-coast.jpg",
    title: ["Members", "會員", "会员"],
    lead: ["The companies already acting for nature.", "已經為自然行動的企業。", "已经为自然行动的企业。"],
    pages: [
      [["Member directory", "會員名錄", "会员名录"], ["Search by sector, district and tier", "按行業、地區及級別搜尋", "按行业、地区及级别搜索"]],
      [["Member stories", "會員故事", "会员故事"], ["What members did this year", "會員今年的行動", "会员今年的行动"]],
      [["Annual impact report", "年度影響報告", "年度影响报告"], ["The scheme's results in numbers", "以數字看計劃成果", "以数字看计划成果"]],
      [["Member login", "會員登入", "会员登录"], ["Upload documents and book activities", "上傳文件及報名活動", "上传文件及报名活动"]],
    ],
  },
  activities: {
    img: "img/hero-turtle.jpg",
    title: ["Activities", "活動", "活动"],
    lead: ["Field days, talks and projects with Ocean Park.", "與海洋公園一起的實地活動、講座及項目。", "与海洋公园一起的实地活动、讲座及项目。"],
    pages: [
      [["Activity calendar", "活動日曆", "活动日历"], ["What's on this month, by tier", "本月活動，按級別開放", "本月活动，按级别开放"]],
      [["Conservation field days", "保育實地活動", "保育实地活动"], ["Beach clean-ups, planting and surveys", "海灘清潔、植樹及生態調查", "海滩清洁、植树及生态调查"], "event.html"],
      [["Talks and workshops", "講座與工作坊", "讲座与工作坊"], ["Learn from Ocean Park's specialists", "向海洋公園專家學習", "向海洋公园专家学习"]],
      [["News and resources", "新聞與資源", "新闻与资源"], ["Updates, guides and downloads", "最新消息、指南及下載", "最新消息、指南及下载"]],
    ],
  },
};
const MEGA_KEY = { "#about": "about", "#why": "why", "#tiers": "scheme", "#directory": "members", "#activities": "activities" };
// inner pages link to "index.html#about"; both forms open the same panel
const megaKey = (a) => MEGA_KEY[(a.getAttribute("href") || "").replace("index.html", "")];
const MEGA_LIVE = ["Sample page", "示範頁面", "示范页面"];
const MEGA_SOON = ["Opens in the full site", "正式網站開放", "正式网站开放"];
const MEGA_NOTE = ["Preview of the section's pages", "此欄目的頁面預覽", "此栏目的页面预览"];
const megaText = (t) => t[{ "zh-Hant": 1, "zh-Hans": 2 }[window.BFN_LANG] || 0];

const megaMenu = (header, host, { inBar = false } = {}) => {
  const links = $$(".nav a", header).filter(megaKey);
  if (!links.length) return;
  const panel = make("div", "mega" + (inBar ? " mega--bar" : ""), { role: "region", "aria-label": "Section pages", "aria-hidden": "true" });
  panel.innerHTML = `<div class="mega__inner px-page"></div>`;
  const inner = panel.firstChild;
  host.appendChild(panel);
  const icon = `<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M5 11 11 5M6 5h5v5" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  const view = (key) => {
    const d = MEGA[key];
    const v = make("div", "mega__view");
    v.innerHTML =
      `<div class="mega__head"><p class="mega__title"><span>${megaText(d.title)}</span></p><p class="mega__lead">${megaText(d.lead)}</p></div>` +
      `<span class="mega__rule" aria-hidden="true"></span>` +
      `<ul class="mega__list">${d.pages.map((p, i) => p[2]
        // a page the demo has: a real link, tagged so visitors know it opens
        ? `<li style="--i:${i}" class="is-live"><a href="${p[2]}"><span class="mega__n">0${i + 1}</span><span class="mega__txt"><b>${megaText(p[0])}<em class="mega__live">${megaText(MEGA_LIVE)}</em></b><span>${megaText(p[1])}</span></span><span class="mega__go">${icon}</span></a></li>`
        : `<li style="--i:${i}" aria-disabled="true"><span class="mega__n">0${i + 1}</span><span class="mega__txt"><b>${megaText(p[0])}</b><span>${megaText(p[1])}</span></span><span class="mega__go">${icon}</span><span class="mega__soon">${megaText(MEGA_SOON)}</span></li>`).join("")}</ul>` +
      `<figure class="mega__media"><img src="${d.img}" alt=""><figcaption>${megaText(MEGA_NOTE)}</figcaption></figure>`;
    // sub-pages are a preview: a click only flashes "opens in the full site"
    $$("li[aria-disabled]", v).forEach((li) => li.addEventListener("click", () => { li.classList.remove("is-soon"); void li.offsetWidth; li.classList.add("is-soon"); }));
    return v;
  };
  let open = null, closeT = 0;
  const place = () => {
    if (inBar) return;
    const top = header.getBoundingClientRect().bottom - host.getBoundingClientRect().top;
    panel.style.paddingTop = `calc(${top}px + 2.5rem)`;
  };
  const show = (key, link) => {
    clearTimeout(closeT);
    links.forEach((a) => a.classList.toggle("is-current", a === link));
    if (open === key) return;
    const prev = $(".mega__view.is-in", inner);
    if (prev) { prev.classList.remove("is-in"); prev.classList.add("is-out"); setTimeout(() => prev.remove(), 260); }
    const v = view(key); inner.appendChild(v);
    requestAnimationFrame(() => v.classList.add("is-in"));
    if (!open) { place(); panel.classList.add("is-open"); header.classList.add("is-mega"); panel.setAttribute("aria-hidden", "false"); }
    open = key;
  };
  const hide = () => {
    clearTimeout(closeT);
    closeT = setTimeout(() => {
      open = null;
      panel.classList.remove("is-open"); header.classList.remove("is-mega"); panel.setAttribute("aria-hidden", "true");
      links.forEach((a) => a.classList.remove("is-current"));
      setTimeout(() => { if (!open) inner.replaceChildren(); }, 450);
    }, 160);
  };
  const fine = matchMedia(FINE_HOVER);
  links.forEach((a) => {
    const key = megaKey(a);
    a.addEventListener("mouseenter", () => { if (fine.matches) show(key, a); });
    a.addEventListener("focus", () => { if (fine.matches) show(key, a); });
    a.addEventListener("click", () => hide());
  });
  // other header items (logo, language, login) close it
  $$(".header__side", header).forEach((el) => el.addEventListener("mouseenter", hide));
  header.addEventListener("mouseleave", (e) => { if (!panel.contains(e.relatedTarget)) hide(); });
  panel.addEventListener("mouseenter", () => clearTimeout(closeT));
  panel.addEventListener("mouseleave", (e) => { if (!header.contains(e.relatedTarget)) hide(); });
  header.addEventListener("focusout", (e) => { if (!header.contains(e.relatedTarget)) hide(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && open) hide(); });
  if (inBar) new MutationObserver(() => { if (host.getAttribute("aria-hidden") === "true" && open) hide(); }).observe(host, { attributes: true, attributeFilter: ["aria-hidden"] });
};

// ---------------------------------------------------------------------------
// Hero roller banner — photos crossfade behind the hero copy (CSS does the fade
// and the slow push-in); the bars show time left on the current slide.
// Pauses on hover, off-screen and in a hidden tab; swipe on touch.
// ---------------------------------------------------------------------------
const rollerBanner = () => {
  const root = $("[data-banner]"), imgs = $$("[data-banner-photos] img"), btns = $$("button", root), cap = $("[data-banner-cap]", root);
  if (!root || imgs.length < 2) return;
  const DURATION = 5000;
  const capOf = (b) => (window.BFN_TX && window.BFN_TX(b.dataset.cap)) || b.dataset.capEn;
  const capO = new Spring(1, SPRING.quick);
  capO.onChange((v) => { cap.parentElement.style.opacity = String(v); cap.parentElement.style.transform = `translateY(${(1 - v) * 4}px)`; });
  let index = 0, elapsed = 0, hovered = false, inView = true;
  const setCaption = (text) => { if (!MOTION) { cap.textContent = text; return; } capO.start(0, { onRest: () => { cap.textContent = text; capO.start(1); } }); };
  cap.textContent = capOf(btns[0]);
  const show = (n) => {
    const next = (n + imgs.length) % imgs.length;
    if (next === index) return;
    imgs[index].classList.remove("is-on"); btns[index].removeAttribute("aria-current"); btns[index].style.removeProperty("--p");
    index = next; elapsed = 0;
    imgs[index].classList.add("is-on"); btns[index].setAttribute("aria-current", "true");
    setCaption(capOf(btns[index]));
    root.closest("section").heroWave?.();
  };
  btns.forEach((b, i) => b.addEventListener("click", () => show(i)));
  hoverFocus(root, (on) => { hovered = on; });
  let x0 = null;
  const hero = root.closest("section");
  hero.addEventListener("pointerdown", (e) => { if (e.pointerType !== "mouse") x0 = e.clientX; }, { passive: true });
  hero.addEventListener("pointerup", (e) => { if (x0 === null) return; const dx = e.clientX - x0; x0 = null; if (Math.abs(dx) > 50) show(index + (dx < 0 ? 1 : -1)); }, { passive: true });
  if (!MOTION) return; // reduced motion: no auto-advance, the bars still switch slides
  const clock = createFrameClock();
  let unsub = null;
  const run = (on) => {
    if (on && !unsub) { clock.reset(); unsub = subscribeToTicker((t) => {
      const { dt } = clock.tick(t);
      if (hovered || document.hidden || preloaderActive) return;
      elapsed += dt * 1000;
      btns[index].style.setProperty("--p", String(Math.min(1, elapsed / DURATION)));
      if (elapsed >= DURATION) show(index + 1);
    }); }
    else if (!on && unsub) { unsub(); unsub = null; }
  };
  new IntersectionObserver(([e]) => { inView = e.isIntersecting; run(inView); }).observe(hero);
};

// ---------------------------------------------------------------------------
// Decorative dot fields
// ---------------------------------------------------------------------------
const decorate = () => {
  const art = $(".art-dots"); if (art) dotField(art, { w: 352, h: 288, pitch: 16, cx: 352, cy: 0, reach: 330, rMax: 3.2, opacity: 0.55 });
  const tl = $('[data-dots="tl"]'); if (tl) dotField(tl, { w: 420, h: 380, pitch: 18, cx: 0, cy: 0, reach: 420, rMax: 3.4, opacity: 0.5 });
  const br = $('[data-dots="br"]'); if (br) dotField(br, { w: 400, h: 360, pitch: 18, cx: 400, cy: 360, reach: 400, rMax: 3.4, opacity: 0.45 });
  const big = $("[data-bigdots]"); if (big) dotField(big, { w: 700, h: 520, pitch: 22, cx: 350, cy: 260, reach: 520, rMax: 4.5, opacity: 0.9 });
  for (const svg of $$("[data-evart]")) {
    const kind = svg.dataset.evart;
    if (kind === "wave") for (let y = 12; y < 192; y += 16) for (let x = 8; x < 400; x += 16) { const k = 0.5 + 0.5 * Math.sin(x / 40 + y / 30); svg.appendChild(svgEl("circle", { cx: x, cy: y + 10 * Math.sin(x / 50), r: (0.8 + 2.6 * k).toFixed(2), fill: "#fff", "fill-opacity": (0.15 + 0.45 * k).toFixed(2) })); }
    if (kind === "grid") dotField(svg, { w: 400, h: 192, pitch: 16, cx: 120, cy: 192, reach: 340, rMax: 3.6, opacity: 0.6 });
    if (kind === "rings") for (let y = 8; y < 192; y += 16) for (let x = 8; x < 400; x += 16) { const d = Math.hypot(x - 300, y - 96); const k = Math.pow((Math.cos(d / 14) + 1) / 2, 3) * Math.max(0, 1 - d / 320); if (k < 0.05) continue; svg.appendChild(svgEl("circle", { cx: x, cy: y, r: (0.6 + 3 * k).toFixed(2), fill: k > 0.8 ? "#daff60" : "#fff", "fill-opacity": (0.2 + 0.6 * k).toFixed(2) })); }
  }
};

// ============================================================================
// Boot
// ============================================================================
decorate();
// inner pages (event.html) have no hero, chart or survey: homepage-only parts run only on the homepage
const HOME = !!$("[data-halftone]");
if (HOME) heroHalftone();
mobileMenu();
const scrollBar = headerScrollBar();
megaMenu($("[data-site-header]"), $(".hero") || $(".ev-top"));
megaMenu($(".header", scrollBar), scrollBar, { inBar: true });
if (HOME) rangeSwitch();
$$("[data-rail]").forEach(cardRail);
$$("[data-newsletter]").forEach(newsletterForm);
$$("[data-card]").forEach(cardHover);
$$("[data-flow]").forEach(lineFlow);
$$("[data-art]").forEach(tierArt);
if (HOME) { aboutGrowth(); tnfdSurvey(); rollerBanner(); }
if (REDUCED) {
  if (HOME) plotSeries("2026");
  $("[data-cursor-dots]").remove();
  $$("[data-end-pulse], [data-steps-plate], [data-lid-shade]").forEach((el) => el.remove());
  return;
}
html.classList.add("js-motion");
const covered = runPreloader();
if (HOME) heroEntrance(covered);
enhanceLinks(document);
$$("[data-pill-icon]").forEach(pillIcon);
$$("[data-reveal]").forEach(reveal);
$$("[data-heading]").forEach((frame) => { const m = $("[data-mask]", frame); if (!m) return; const lines = maskLines(m, { delay: 60, stagger: 90 }); playOnce(frame, () => lines.play()); });
$$("[data-count]").forEach((el) => countUp(el, { waitPreloader: el.dataset.count === "preloader" }));
$$("[data-parallax]").forEach(heroParallax);
if (HOME) { dashboardTilt(); dashboardChart(); }
$$("[data-stage]").forEach(chartStage);
$$("[data-fade-art]").forEach(fadeInArt);
$$("[data-recall]").forEach(recallTimeline);
$$("[data-openup]").forEach(openUp);
$$("[data-steps]").forEach(stepsTrack);
$$("[data-cube]").forEach(directoryCube);
$$("[data-envelope]").forEach(newsletterEnvelope);
footerReveal();
cursorDots();
})();
