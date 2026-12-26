// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: deep-blue; icon-glyph: circle-notch;
// =====================================================================
// AFM WC 27 · 07a_AFM_WC27_Widget_iPhone_v12.5.js (iPhone 14 Pro Max Dedicated)
// Families: Small (2x2), Medium (4x2), Large (4x4), Lock Screen (accessoryCircular)
// Apple Activity Triple Rings + War-Room P1 Hero + iOS 26/27 Liquid Glass Safe
// Auto-adapts to iOS Light Pearl, OLED Smoked Dark, & Clear/Tinted Modes.
// =====================================================================
// Subject: long-press the widget > Edit Widget > Parameter: FR (or AFM). Empty = DEFAULT_SUBJECT below.
// The other parameters still work: the web app link, or {"url":"…","key":"…","subject":"FR"}.
// =====================================================================

const DEFAULT_WEB_APP_URL = "https://script.google.com/macros/s/AKfycbzr7GMhg3r1L0BXaCjCSb84WyldkdA3keQ2g5UWjInkUNuMacJnY_vZrsazIlBZwzS7/exec";
const KC_URL_KEY = "AFM_WC27_WEB_APP_URL";
const KC_API_KEY = "AFM_WC27_API_KEY";
// Which subject to show when the widget has no parameter: "AFM" or "FR"
const DEFAULT_SUBJECT = "AFM";

// "auto" (follows iOS Light Pearl & OLED Dark), "dark", or "light"
const APPEARANCE_MODE = "auto";
// "obsidian" (Apple Watch dark dial) or "clear" (100% transparent for iOS 26/27 Clear/Tinted Liquid Glass)
const RING_DIAL_STYLE = "obsidian";

const GAS_EXEC_URL_RE = /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]{10,}\/exec$/i;

/** "FR" / "AFM" as the whole parameter, or as "subject" in a JSON one. Anything else: DEFAULT_SUBJECT. */
function widgetSubject_(widgetParam) {
  let v = String(widgetParam || "").trim();
  if (v.startsWith("{")) {
    try { v = String(JSON.parse(v).subject || "").trim(); } catch (e) { v = ""; }
  }
  v = v.toUpperCase();
  return v === "FR" || v === "AFM" ? v : DEFAULT_SUBJECT;
}

function resolveWidgetConfig_(kc, widgetParam, urlValidatorRe, defaultUrl) {
  const re = urlValidatorRe || GAS_EXEC_URL_RE;
  let url = "";
  let key = "";
  let source = "none";

  let kcUrl = "";
  let kcKey = "";
  try {
    if (kc && typeof kc.contains === "function") {
      if (kc.contains(KC_URL_KEY)) kcUrl = String(kc.get(KC_URL_KEY) || "").trim();
      if (kc.contains(KC_API_KEY)) kcKey = String(kc.get(KC_API_KEY) || "").trim();
    }
  } catch (e) {}

  let paramUrl = "";
  let paramKey = "";
  if (widgetParam && typeof widgetParam === "string" && !/^\s*(fr|afm)\s*$/i.test(widgetParam)) {
    const trimmed = widgetParam.trim();
    if (trimmed.startsWith("{")) {
      try {
        const parsed = JSON.parse(trimmed);
        if (parsed && typeof parsed === "object") {
          if (parsed.url) paramUrl = String(parsed.url).trim();
          if (parsed.key) paramKey = String(parsed.key).trim();
        }
      } catch (e) {}
    } else if (trimmed) {
      paramUrl = trimmed;
    }
  }

  if ((kcUrl && !kcKey && paramKey && !paramUrl) || (paramUrl && !paramKey && kcKey && !kcUrl)) {
    return { configured: false, source: "mixed_rejected", webAppUrl: "", apiUrl: "" };
  }

  if (kcUrl) {
    url = kcUrl;
    key = kcKey;
    source = "keychain";
  } else if (paramUrl) {
    url = paramUrl;
    key = paramKey;
    source = "widgetParameter";
  } else if (defaultUrl) {
    url = String(defaultUrl).trim();
    key = kcKey;
    source = "default";
  }

  const validUrl = Boolean(url && re.test(url));
  const configured = Boolean(validUrl && source !== "none");
  const apiUrl = configured
    ? (key ? (url + "?api=1&k=" + encodeURIComponent(key)) : (url + "?api=1"))
    : "";
  return { configured, source, webAppUrl: validUrl ? url : "", apiUrl };
}

const WIDGET_PARAM = typeof args !== "undefined" && args ? args.widgetParameter : "";
const SUBJECT = widgetSubject_(WIDGET_PARAM);
const BRAND = SUBJECT + " WC 27";
const SUBJECT_TAG = SUBJECT === "AFM" ? "" : SUBJECT + " "; // the small sizes have no room for the name
// Each subject keeps its own last copy, so an offline FR widget never shows AFM numbers
const CACHE_FILE = (SUBJECT === "AFM" ? "" : SUBJECT.toLowerCase() + "_") + "afm_wc27_widget_iphone_cache.json";

const __WIDGET_CFG = resolveWidgetConfig_(
  typeof Keychain !== "undefined" ? Keychain : null,
  WIDGET_PARAM,
  GAS_EXEC_URL_RE,
  DEFAULT_WEB_APP_URL
);
const WEB_APP_URL = __WIDGET_CFG.webAppUrl;
const API_URL = __WIDGET_CFG.apiUrl && SUBJECT !== "AFM" ? __WIDGET_CFG.apiUrl + "&subject=" + SUBJECT : __WIDGET_CFG.apiUrl;

// --- ADAPTIVE APPLE FITNESS GLASS PALETTE (Light Pearl <-> OLED Dark) ---
const LIGHT = {
  bg: ["#f8faff", "#eef3fc", "#e3ecfa"],
  glassBg: "#ffffff",
  glassAlpha: 0.86,
  glassBorder: "#ffffff",
  glassBorderAlpha: 1.0,
  tileBg: "#0f172a",
  tileAlpha: 0.045,
  divider: "#0f172a",
  dividerAlpha: 0.09,
  primary: "#0b1220",
  secondary: "#475569",
  tertiary: "#64748b",
  track: "#cbd5e1",
  trackAlpha: 0.6,
  accent: "#0284c7",
  green: "#16a34a",
  amber: "#d97706",
  red: "#e11d48",
  ringTotal: ["#fa114f", "#ff2d78", 0.24],
  ringLec: ["#92e82a", "#b8ff2e", 0.22],
  ringRev: ["#00d4ff", "#00f5ea", 0.24],
  ringInkTotal: "#e11d48",
  ringInkLec: "#15803d",
  ringInkRev: "#0284c7",
  pillAlpha: 0.12,
  pillBorderAlpha: 0.28
};

const DARK = {
  bg: ["#000000", "#070c16", "#0b1324"],
  glassBg: "#ffffff",
  glassAlpha: 0.09,
  glassBorder: "#ffffff",
  glassBorderAlpha: 0.16,
  tileBg: "#ffffff",
  tileAlpha: 0.07,
  divider: "#ffffff",
  dividerAlpha: 0.10,
  primary: "#f8fafc",
  secondary: "#94a3b8",
  tertiary: "#64748b",
  track: "#262c3a",
  trackAlpha: 0.85,
  accent: "#38bdf8",
  green: "#22c55e",
  amber: "#f59e0b",
  red: "#fb7185",
  ringTotal: ["#fa114f", "#ff2d78", 0.24],
  ringLec: ["#92e82a", "#b8ff2e", 0.22],
  ringRev: ["#00d4ff", "#00f5ea", 0.24],
  ringInkTotal: "#fa114f",
  ringInkLec: "#92e82a",
  ringInkRev: "#00d4ff",
  pillAlpha: 0.16,
  pillBorderAlpha: 0.34
};

function isDarkMode_() {
  if (APPEARANCE_MODE === "dark") return true;
  if (APPEARANCE_MODE === "light") return false;
  try {
    if (typeof Device !== "undefined" && typeof Device.isUsingDarkAppearance === "function") {
      return Device.isUsingDarkAppearance();
    }
  } catch (e) {}
  return true;
}

function dynColor(lightHex, darkHex, lightAlpha, darkAlpha) {
  const la = lightAlpha != null ? lightAlpha : 1;
  const da = darkAlpha != null ? darkAlpha : la;
  if (APPEARANCE_MODE === "light") return new Color(lightHex, la);
  if (APPEARANCE_MODE === "dark") return new Color(darkHex, da);
  if (typeof Color !== "undefined" && typeof Color.dynamic === "function") {
    return Color.dynamic(new Color(lightHex, la), new Color(darkHex, da));
  }
  return new Color(isDarkMode_() ? darkHex : lightHex, isDarkMode_() ? da : la);
}

function buildPalette() {
  const dark = isDarkMode_();
  const active = dark ? DARK : LIGHT;
  return {
    dark,
    raw: active,
    bgColors: [
      dynColor(LIGHT.bg[0], DARK.bg[0]),
      dynColor(LIGHT.bg[1], DARK.bg[1]),
      dynColor(LIGHT.bg[2], DARK.bg[2])
    ],
    glassBg: dynColor(LIGHT.glassBg, DARK.glassBg, LIGHT.glassAlpha, DARK.glassAlpha),
    glassBorder: dynColor(LIGHT.glassBorder, DARK.glassBorder, LIGHT.glassBorderAlpha, DARK.glassBorderAlpha),
    tileBg: dynColor(LIGHT.tileBg, DARK.tileBg, LIGHT.tileAlpha, DARK.tileAlpha),
    divider: dynColor(LIGHT.divider, DARK.divider, LIGHT.dividerAlpha, DARK.dividerAlpha),
    primary: (a) => dynColor(LIGHT.primary, DARK.primary, a, a),
    secondary: (a) => dynColor(LIGHT.secondary, DARK.secondary, a, a),
    tertiary: (a) => dynColor(LIGHT.tertiary, DARK.tertiary, a, a),
    ringTotal: (a) => dynColor(LIGHT.ringInkTotal, DARK.ringInkTotal, a, a),
    ringLec: (a) => dynColor(LIGHT.ringInkLec, DARK.ringInkLec, a, a),
    ringRev: (a) => dynColor(LIGHT.ringInkRev, DARK.ringInkRev, a, a),
    semantic: (tone, a) => {
      const lHex = LIGHT[tone] || LIGHT.secondary;
      const dHex = DARK[tone] || DARK.secondary;
      return dynColor(lHex, dHex, a, a);
    },
    pillBg: (tone, a) => {
      const mult = a != null ? a : 1;
      const lHex = LIGHT[tone] || LIGHT.secondary;
      const dHex = DARK[tone] || DARK.secondary;
      return dynColor(lHex, dHex, LIGHT.pillAlpha * mult, DARK.pillAlpha * mult);
    },
    pillBorder: (tone, a) => {
      const mult = a != null ? a : 1;
      const lHex = LIGHT[tone] || LIGHT.secondary;
      const dHex = DARK[tone] || DARK.secondary;
      return dynColor(lHex, dHex, LIGHT.pillBorderAlpha * mult, DARK.pillBorderAlpha * mult);
    }
  };
}

// --- FORMATTERS & TIME STAGE ---
function fmtMins(mins) {
  const m = Math.max(0, Math.round(mins || 0));
  if (m === 0) return "0m";
  const h = Math.floor(m / 60);
  const r = m % 60;
  if (h === 0) return `${r}m`;
  return r === 0 ? `${h}h` : `${h}h ${r}m`;
}

function fmtHrsCompact(mins) {
  const h = Math.max(0, Number(mins || 0)) / 60;
  return h >= 10 ? `${h.toFixed(0)}h` : `${h.toFixed(1)}h`;
}

function getIstNowMins() {
  const now = new Date();
  const ist = new Date(now.getTime() + (now.getTimezoneOffset() + 330) * 60000);
  let m = ist.getHours() * 60 + ist.getMinutes();
  if (ist.getHours() < 1) m += 24 * 60;
  return m;
}

function getTodayIstISO() {
  const now = new Date();
  const shifted = new Date(now.getTime() + (330 - 60) * 60000); // toISOString() is UTC, so the phone's own offset must not be added
  return shifted.toISOString().slice(0, 10);
}

function fmtGeneratedAtIst(genIso) {
  if (!genIso) return "Live";
  const d = new Date(genIso);
  if (isNaN(d.getTime())) return "Live";
  const ist = new Date(d.getTime() + (d.getTimezoneOffset() + 330) * 60000);
  let h = ist.getHours();
  const m = String(ist.getMinutes()).padStart(2, "0");
  const ampm = h >= 12 ? "PM" : "AM";
  h = h % 12 || 12;
  return `${h}:${m} ${ampm}`;
}

function computeExpectedMins(nowM, totalTargetM, isWeekend) {
  if (totalTargetM <= 0) return 0;
  if (isWeekend) {
    const start = 8 * 60;
    const end = 22 * 60;
    if (nowM <= start) return 0;
    if (nowM >= end) return totalTargetM;
    return Math.round(totalTargetM * ((nowM - start) / (end - start)));
  }
  const slots = [
    { s: 5 * 60 + 30, e: 7 * 60 + 30, w: 0.34 },
    { s: 7 * 60 + 30, e: 9 * 60 + 30, w: 0.16 },
    { s: 18 * 60 + 30, e: 20 * 60 + 30, w: 0.16 },
    { s: 21 * 60 + 30, e: 23 * 60 + 45, w: 0.34 }
  ];
  let frac = 0;
  for (let i = 0; i < slots.length; i++) {
    const sl = slots[i];
    if (nowM >= sl.e) frac += sl.w;
    else if (nowM > sl.s) frac += sl.w * ((nowM - sl.s) / (sl.e - sl.s));
  }
  return Math.round(totalTargetM * Math.min(1, frac));
}

// --- DATA FETCH + CACHE ---
async function fetchData() {
  const fm = FileManager.local();
  const cachePath = fm.joinPath(fm.documentsDirectory(), CACHE_FILE);

  if (!__WIDGET_CFG.configured || !API_URL) {
    return { data: null, offline: true, unconfigured: true };
  }

  try {
    const req = new Request(API_URL);
    req.timeoutInterval = 12;
    const data = await req.loadJSON();
    if (data && !data.error) {
      try { fm.writeString(cachePath, JSON.stringify(data)); } catch (e) {}
      return { data, offline: false, unconfigured: false };
    }
  } catch (e) {}

  try {
    if (fm.fileExists(cachePath)) {
      const cached = JSON.parse(fm.readString(cachePath));
      if (cached && !cached.error) return { data: cached, offline: true, unconfigured: false };
    }
  } catch (e) {}

  return { data: null, offline: true, unconfigured: false };
}

// --- CANVAS DRAWING (APPLE ACTIVITY TRIPLE RINGS, LOCK RING, COMPACT 7D BARS) ---
function hexToRgb_(hex) {
  const h = String(hex || "#2563eb").replace("#", "");
  const n = parseInt(h.length === 3 ? h.split("").map(c => c + c).join("") : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHex_(r, g, b) {
  const toH = x => Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, "0");
  return "#" + toH(r) + toH(g) + toH(b);
}

function drawActivityArc_(ctx, cx, cy, radius, pct, stroke, startHex, endHex, trackAlpha, alpha) {
  ctx.setStrokeColor(new Color(startHex, trackAlpha * alpha));
  ctx.setLineWidth(stroke);
  const track = new Path();
  track.addEllipse(new Rect(cx - radius, cy - radius, radius * 2, radius * 2));
  ctx.addPath(track);
  ctx.strokePath();

  const rawPct = Math.max(0, Number(pct) || 0);
  const clamped = Math.min(100, rawPct);
  const startA = -Math.PI / 2;
  const rCap = stroke / 2;

  if (clamped <= 0.5) {
    ctx.setFillColor(new Color(startHex, 0.38 * alpha));
    ctx.fillEllipse(new Rect(cx - rCap, cy - radius - rCap, stroke, stroke));
    return;
  }

  const endA = startA + (clamped / 100) * 2 * Math.PI;
  const c1 = hexToRgb_(startHex);
  const c2 = hexToRgb_(endHex);
  const segs = Math.max(24, Math.round(clamped * 1.3));

  ctx.setLineWidth(stroke);
  for (let i = 0; i < segs; i++) {
    const t0 = i / segs;
    const t1 = Math.min(1, (i + 1.18) / segs);
    const a0 = startA + (endA - startA) * t0;
    const a1 = startA + (endA - startA) * t1;
    const col = rgbToHex_(
      c1[0] + (c2[0] - c1[0]) * t0,
      c1[1] + (c2[1] - c1[1]) * t0,
      c1[2] + (c2[2] - c1[2]) * t0
    );
    const seg = new Path();
    seg.move(new Point(cx + radius * Math.cos(a0), cy + radius * Math.sin(a0)));
    seg.addLine(new Point(cx + radius * Math.cos(a1), cy + radius * Math.sin(a1)));
    ctx.setStrokeColor(new Color(col, alpha));
    ctx.addPath(seg);
    ctx.strokePath();
  }

  ctx.setFillColor(new Color(startHex, alpha));
  ctx.fillEllipse(new Rect(cx + radius * Math.cos(startA) - rCap, cy + radius * Math.sin(startA) - rCap, stroke, stroke));

  const ex = cx + radius * Math.cos(endA);
  const ey = cy + radius * Math.sin(endA);
  if (rawPct >= 86) {
    const shadowA = endA + 0.08;
    const sx = cx + radius * Math.cos(shadowA);
    const sy = cy + radius * Math.sin(shadowA);
    ctx.setFillColor(new Color("#000000", 0.30 * alpha));
    ctx.fillEllipse(new Rect(sx - rCap, sy - rCap, stroke, stroke));
  }

  ctx.setFillColor(new Color(endHex, alpha));
  ctx.fillEllipse(new Rect(ex - rCap, ey - rCap, stroke, stroke));
  ctx.setFillColor(new Color("#ffffff", 0.28 * alpha));
  ctx.fillEllipse(new Rect(ex - rCap * 0.42, ey - rCap * 0.42, stroke * 0.42, stroke * 0.42));
}

function drawTripleRings(size, totalPct, lecPct, revPct, rawTheme, dimAlpha) {
  const a = dimAlpha != null ? dimAlpha : 1;
  const ctx = new DrawContext();
  ctx.size = new Size(size, size);
  ctx.opaque = false;
  ctx.respectScreenScale = true;

  const cx = size / 2;
  const cy = size / 2;

  // Apple Watch Dial Inset: "obsidian" for Light/Dark contrast, or "clear" for iOS 26/27 Clear/Tinted Liquid Glass
  if (RING_DIAL_STYLE !== "clear") {
    const dialPad = 1.5;
    const dialD = size - dialPad * 2;
    ctx.setFillColor(new Color("#090d16", a));
    ctx.fillEllipse(new Rect(dialPad, dialPad, dialD, dialD));

    ctx.setStrokeColor(new Color("#94a3b8", 0.34 * a));
    ctx.setLineWidth(1.25);
    const rim = new Path();
    rim.addEllipse(new Rect(dialPad + 0.5, dialPad + 0.5, dialD - 1, dialD - 1));
    ctx.addPath(rim);
    ctx.strokePath();
  }

  // Exact Apple Activity proportions tucked neatly inside the dark watch dial
  const inset = Math.max(6, Math.round(size * 0.06));
  const innerSize = size - inset * 2;
  const stroke = Math.max(8.5, Math.round(innerSize * 0.116));
  const gap = Math.max(2, Math.round(innerSize * 0.018));
  const rOuter = (innerSize - stroke) / 2 - 1;
  const rMid = rOuter - stroke - gap;
  const rInner = rMid - stroke - gap;

  drawActivityArc_(ctx, cx, cy, rOuter, totalPct, stroke, rawTheme.ringTotal[0], rawTheme.ringTotal[1], rawTheme.ringTotal[2], a);
  drawActivityArc_(ctx, cx, cy, rMid, lecPct, stroke, rawTheme.ringLec[0], rawTheme.ringLec[1], rawTheme.ringLec[2], a);
  drawActivityArc_(ctx, cx, cy, rInner, revPct, stroke, rawTheme.ringRev[0], rawTheme.ringRev[1], rawTheme.ringRev[2], a);

  return ctx.getImage();
}

function drawLockRing(pct, topText, subText) {
  const size = 68;
  const stroke = 6.5;
  const cx = size / 2;
  const cy = size / 2;
  const r = (size - stroke) / 2 - 2;

  const ctx = new DrawContext();
  ctx.size = new Size(size, size);
  ctx.opaque = false;
  ctx.respectScreenScale = true;

  ctx.setStrokeColor(new Color("#ffffff", 0.28));
  ctx.setLineWidth(stroke);
  const bg = new Path();
  bg.addEllipse(new Rect(cx - r, cy - r, r * 2, r * 2));
  ctx.addPath(bg);
  ctx.strokePath();

  const clamped = Math.max(0, Math.min(100, Number(pct) || 0));
  if (clamped > 0) {
    const startA = -Math.PI / 2;
    const endA = startA + (clamped / 100) * 2 * Math.PI;
    const steps = Math.max(18, Math.round(clamped * 1.2));
    const arc = new Path();
    for (let i = 0; i <= steps; i++) {
      const a = startA + ((endA - startA) * i) / steps;
      const x = cx + r * Math.cos(a);
      const y = cy + r * Math.sin(a);
      if (i === 0) arc.move(new Point(x, y));
      else arc.addLine(new Point(x, y));
    }
    ctx.setStrokeColor(new Color("#ffffff", 1));
    ctx.setLineWidth(stroke);
    ctx.addPath(arc);
    ctx.strokePath();
  }

  ctx.setTextAlignedCenter();
  ctx.setTextColor(new Color("#ffffff", 1));
  ctx.setFont(Font.boldSystemFont(13.5));
  ctx.drawTextInRect(topText, new Rect(0, 19, size, 18));

  ctx.setTextColor(new Color("#ffffff", 0.8));
  ctx.setFont(Font.mediumSystemFont(7.5));
  ctx.drawTextInRect(subText, new Rect(0, 38, size, 12));

  return ctx.getImage();
}

function drawWeekBarsCompact(width, height, weekDays, rawTheme, dimAlpha) {
  const a = dimAlpha != null ? dimAlpha : 1;
  const ctx = new DrawContext();
  ctx.size = new Size(width, height);
  ctx.opaque = false;
  ctx.respectScreenScale = true;

  const days = Array.isArray(weekDays) && weekDays.length > 0 ? weekDays.slice(-7) : [];
  if (days.length === 0) {
    ctx.setTextAlignedCenter();
    ctx.setFont(Font.mediumSystemFont(10));
    ctx.setTextColor(new Color(rawTheme.secondary, 0.85 * a));
    ctx.drawTextInRect("No 7-day history yet", new Rect(0, height / 2 - 8, width, 16));
    return ctx.getImage();
  }

  const topPad = 14;
  const botPad = 16;
  const plotW = width - 8;
  const plotH = height - topPad - botPad;
  const maxPct = Math.max(115, ...days.map(d => Math.min(150, Number(d.pct) || 0)));

  const y100 = topPad + plotH * (1 - 100 / maxPct);
  ctx.setStrokeColor(new Color(rawTheme.secondary, 0.32 * a));
  ctx.setLineWidth(1);
  for (let x = 4; x < 4 + plotW; x += 6) {
    const dash = new Path();
    dash.move(new Point(x, y100));
    dash.addLine(new Point(Math.min(4 + plotW, x + 3.5), y100));
    ctx.addPath(dash);
    ctx.strokePath();
  }

  const slotW = plotW / days.length;
  const barW = Math.min(22, Math.max(14, Math.round(slotW * 0.54)));

  days.forEach((d, idx) => {
    const cx = 4 + slotW * idx + slotW / 2;
    const bx = Math.round(cx - barW / 2);
    const pct = Math.max(0, Math.min(maxPct, Number(d.pct) || 0));
    const barH = d.isOff ? 6 : Math.max(4, Math.round((pct / maxPct) * plotH));
    const by = topPad + plotH - barH;

    const tr = new Path();
    tr.addRoundedRect(new Rect(bx, topPad, barW, plotH), 5, 5);
    ctx.setFillColor(new Color(rawTheme.track, (rawTheme.trackAlpha * 0.30) * a));
    ctx.addPath(tr);
    ctx.fillPath();

    let fillHex = rawTheme.ringLec[0];
    let fillAlpha = a;
    if (d.isOff) { fillHex = rawTheme.secondary; fillAlpha = 0.28 * a; }
    else if (pct < 50) fillHex = rawTheme.red;
    else if (pct < 90) fillHex = rawTheme.amber;

    const bp = new Path();
    bp.addRoundedRect(new Rect(bx, by, barW, barH), 5, 5);
    ctx.setFillColor(new Color(fillHex, fillAlpha));
    ctx.addPath(bp);
    ctx.fillPath();

    ctx.setTextAlignedCenter();
    ctx.setFont(Font.semiboldSystemFont(7.5));
    ctx.setTextColor(new Color(d.isToday ? rawTheme.primary : rawTheme.secondary, 0.9 * a));
    ctx.drawTextInRect(d.isOff ? "OFF" : `${Number(d.actualH || 0).toFixed(1)}h`, new Rect(cx - slotW / 2, Math.max(0, by - 11), slotW, 10));

    ctx.setFont(d.isToday ? Font.boldSystemFont(8.5) : Font.mediumSystemFont(8));
    ctx.setTextColor(new Color(d.isToday ? rawTheme.primary : rawTheme.tertiary, a));
    ctx.drawTextInRect(String(d.day || "").slice(0, 3), new Rect(cx - slotW / 2, topPad + plotH + 3, slotW, 11));
  });

  return ctx.getImage();
}

// --- UI PRIMITIVES ---
function addSFSymbol(stack, symbolName, size, tintColor) {
  try {
    if (typeof SFSymbol !== "undefined" && SFSymbol.named) {
      const sym = SFSymbol.named(symbolName);
      sym.applyFont(Font.semiboldSystemFont(size));
      const img = stack.addImage(sym.image);
      img.imageSize = new Size(size, size);
      if (tintColor) img.tintColor = tintColor;
      return img;
    }
  } catch (e) {}
  return null;
}

function roundedBoldFont(size) {
  return (typeof Font.boldRoundedSystemFont === "function")
    ? Font.boldRoundedSystemFont(size)
    : Font.boldSystemFont(size);
}

function statusIconFor_(tone, isOffDay, isUnavailable) {
  if (isUnavailable) return "wifi.slash";
  if (isOffDay) return "moon.stars.fill";
  if (tone === "green") return "checkmark.circle.fill";
  if (tone === "amber") return "clock.fill";
  if (tone === "red") return "exclamationmark.triangle.fill";
  return "sparkles";
}

function addPill(parent, text, tone, p, opts) {
  const o = opts || {};
  const pill = parent.addStack();
  pill.layoutHorizontally();
  pill.centerAlignContent();
  pill.spacing = 4;
  pill.cornerRadius = o.radius != null ? o.radius : 9;
  pill.setPadding(o.py != null ? o.py : 2.5, o.px != null ? o.px : 8, o.py != null ? o.py : 2.5, o.px != null ? o.px : 8);
  pill.backgroundColor = o.neutral ? p.tileBg : p.pillBg(tone, o.alpha);
  if (!o.neutral) {
    pill.borderColor = p.pillBorder(tone, o.alpha);
    pill.borderWidth = 0.75;
  }
  const ink = o.neutral ? p.secondary(o.alpha != null ? o.alpha : 1) : p.semantic(tone, o.alpha != null ? o.alpha : 1);
  if (o.icon) addSFSymbol(pill, o.icon, (o.fontSize != null ? o.fontSize : 10) - 0.5, ink);
  const t = pill.addText(text);
  t.font = Font.semiboldSystemFont(o.fontSize != null ? o.fontSize : 10);
  t.textColor = ink;
  t.lineLimit = 1;
  t.minimumScaleFactor = 0.75;
  return pill;
}

function addWarRoomHeroBox(parent, coachTop, fallbackTitle, fallbackMsg, p, alpha, opts) {
  const o = opts || {};
  const box = parent.addStack();
  box.layoutVertically();
  if (o.width && o.height) box.size = new Size(o.width, o.height);
  box.cornerRadius = o.radius != null ? o.radius : 12;
  box.setPadding(o.py != null ? o.py : 7, o.px != null ? o.px : 10, o.py != null ? o.py : 7, o.px != null ? o.px : 10);
  box.backgroundColor = new Color("#0f1d36", 0.96);
  const lvl = (coachTop && coachTop.level) ? String(coachTop.level) : "info";
  const dotHex = lvl === "alert" ? "#fb7185" : (lvl === "warn" ? "#fbbf24" : "#38bdf8");
  box.borderColor = new Color(dotHex, 0.42);
  box.borderWidth = 0.85;

  const head = box.addStack();
  head.layoutHorizontally();
  head.centerAlignContent();
  head.spacing = 5;
  const dot = head.addStack();
  dot.size = new Size(6, 6);
  dot.cornerRadius = 3;
  dot.backgroundColor = new Color(dotHex, 1);
  const titleTxt = (coachTop && coachTop.title) ? coachTop.title : fallbackTitle;
  const th = head.addText(titleTxt);
  th.font = Font.semiboldSystemFont(o.titleSize != null ? o.titleSize : 9.5);
  th.textColor = new Color("#cbd5e1", alpha);
  th.lineLimit = 1;
  th.minimumScaleFactor = 0.78;

  box.addSpacer(2);

  const msgTxt = (coachTop && coachTop.msg) ? coachTop.msg : fallbackMsg;
  const tm = box.addText(msgTxt);
  tm.font = Font.semiboldSystemFont(o.msgSize != null ? o.msgSize : 10.5);
  tm.textColor = new Color("#f8fafc", alpha);
  tm.lineLimit = o.lines != null ? o.lines : 2;
  tm.minimumScaleFactor = 0.82;
  return box;
}

function addVerticalHairline(parent, height, p) {
  const div = parent.addStack();
  div.size = new Size(1, height);
  div.backgroundColor = p.divider;
  return div;
}

function addMetricCol(parent, label, value, valueColor, p, opts) {
  const o = opts || {};
  const col = parent.addStack();
  col.layoutVertically();
  if (o.width) col.size = new Size(o.width, 0);

  const l = col.addText(label);
  l.font = Font.semiboldSystemFont(o.labelSize != null ? o.labelSize : 9);
  l.textColor = p.tertiary(0.95);
  l.lineLimit = 1;
  l.minimumScaleFactor = 0.75;

  col.addSpacer(o.gap != null ? o.gap : 1);

  const v = col.addText(value);
  v.font = roundedBoldFont(o.valSize != null ? o.valSize : 12);
  v.textColor = valueColor;
  v.lineLimit = 1;
  v.minimumScaleFactor = 0.72;
  return col;
}

function addCompactRingRow(parent, label, doneM, tgtM, pct, ringColor, p, alpha) {
  const row = parent.addStack();
  row.layoutHorizontally();
  row.centerAlignContent();
  row.spacing = 5;

  const dot = row.addStack();
  dot.size = new Size(6.5, 6.5);
  dot.cornerRadius = 3.25;
  dot.backgroundColor = ringColor;

  const lbl = row.addText(label);
  lbl.font = Font.semiboldSystemFont(9.5);
  lbl.textColor = p.secondary(alpha);
  lbl.lineLimit = 1;

  row.addSpacer();

  const val = row.addText(`${fmtHrsCompact(doneM)}/${fmtHrsCompact(tgtM)}`);
  val.font = Font.semiboldSystemFont(10.5);
  val.textColor = p.primary(alpha);
  val.lineLimit = 1;
  val.minimumScaleFactor = 0.78;

  const pctTxt = row.addText(`${Math.round(pct)}%`);
  pctTxt.font = roundedBoldFont(10.5);
  pctTxt.textColor = ringColor;
  pctTxt.lineLimit = 1;
}

// --- MAIN BUILD ---
async function buildWidget() {
  const { data, offline, unconfigured } = await fetchData();
  const p = buildPalette();

  const w = new ListWidget();
  const grad = new LinearGradient();
  grad.locations = [0, 0.52, 1];
  grad.colors = p.bgColors;
  grad.startPoint = new Point(0, 0);
  grad.endPoint = new Point(1, 1);
  w.backgroundGradient = grad;
  if (WEB_APP_URL) w.url = WEB_APP_URL;

  const isUnavailable = !data;
  const d = data || {};
  const todayISO = getTodayIstISO();
  const isStaleDay = !isUnavailable && d.todayISO && d.todayISO !== todayISO;
  const numAlpha = isUnavailable ? 0.5 : (isStaleDay ? 0.65 : 1);

  const lecDoneM = isUnavailable ? 0 : (Number(d.todayWatchedMins) || 0);
  const revDoneM = isUnavailable ? 0 : (Number(d.todayRevDoneMins) || 0);
  const doneM = lecDoneM + revDoneM;
  const lecTgtM = isUnavailable ? 270 : (Number(d.todayTargetMins) || 0);
  const revTgtM = isUnavailable ? 90 : (Number(d.todayRevTargetMins) || 0);
  const totalTargetM = lecTgtM + revTgtM;

  const isOffDay = !isUnavailable && (d.todayIsPlannedOff || d.todayIsRain || totalTargetM <= 0);
  const isWeekend = d.todayDayShort === "Sat" || d.todayDayShort === "Sun";
  const expectedM = isOffDay ? 0 : computeExpectedMins(getIstNowMins(), totalTargetM, isWeekend);

  const totalPct = totalTargetM > 0 ? Math.min(130, (doneM / totalTargetM) * 100) : (isOffDay ? 100 : 0);
  const lecPct = lecTgtM > 0 ? Math.min(130, (lecDoneM / lecTgtM) * 100) : (isOffDay ? 100 : 0);
  const revPct = revTgtM > 0 ? Math.min(130, (revDoneM / revTgtM) * 100) : (isOffDay ? 100 : 0);

  const deltaM = doneM - expectedM;
  let statusTone = "green";
  let deltaText = "On Pace";
  if (unconfigured) {
    statusTone = "amber";
    deltaText = "Setup";
  } else if (isUnavailable) {
    statusTone = "red";
    deltaText = "Offline";
  } else if (isOffDay) {
    statusTone = "accent";
    deltaText = d.todayIsRain ? "Rain Off" : "Rest Day";
  } else if (doneM >= totalTargetM && totalTargetM > 0) {
    statusTone = "green";
    deltaText = "Target Hit";
  } else if (deltaM >= 10) {
    statusTone = "green";
    deltaText = `+${fmtMins(deltaM)} Ahead`;
  } else if (deltaM >= -25) {
    statusTone = "amber";
    deltaText = deltaM < 0 ? `-${fmtMins(Math.abs(deltaM))} Pace` : "On Pace";
  } else {
    statusTone = "red";
    deltaText = `-${fmtMins(Math.abs(deltaM))} Behind`;
  }

  const remainM = Math.max(0, totalTargetM - doneM);
  const needVal = isUnavailable ? "—" : (isOffDay ? "Rest" : (remainM === 0 ? "Done" : fmtMins(remainM)));
  const needTone = isUnavailable ? "secondary" : (remainM === 0 ? "green" : (statusTone === "red" ? "red" : "secondary"));
  const deadlineLbl = (d.deadlineLabel || "CUTOFF").toUpperCase();
  const oddsVal = isUnavailable ? "—" : `${Math.round(Number(d.cutoffProbPct) || 0)}%`;
  const crashPct = (typeof d.crashRiskPct === "number") ? Math.round(d.crashRiskPct) : null;
  const crashVal = crashPct !== null ? `${crashPct}%` : "—";
  const crashTone = crashPct === null ? "secondary" : (crashPct >= 40 ? "red" : (crashPct >= 22 ? "amber" : "green"));
  const sleepDebt = (typeof d.sleepDebt7dHrs === "number") ? `${d.sleepDebt7dHrs.toFixed(1)}h` : "—";
  const unrevDays = Number(d.oldestUnrevDays) || 0;
  const unrevVal = isUnavailable ? "—" : (d.oldestUnrevCode ? `${d.oldestUnrevCode}·${unrevDays}d` : "Clear");

  const scoreStr = isUnavailable ? "—" : String(d.score || "0-0");
  const oppStr = isUnavailable ? "" : `vs ${d.oppCode || "OPP"}`;
  const piVal = isUnavailable ? "—" : String(d.perfScore || 0);
  const updatedTime = isUnavailable ? "No Cache" : fmtGeneratedAtIst(d.generatedAt);
  const weekDays = Array.isArray(d.weekDays) ? d.weekDays : [];
  const coachTop = (d.coachTop && typeof d.coachTop === "object") ? d.coachTop : null;
  const statusIcon = statusIconFor_(statusTone, isOffDay, isUnavailable);

  // --- 1. LOCK SCREEN ACCESSORY CIRCULAR (68x68 pt) ---
  if (config.widgetFamily === "accessoryCircular") {
    w.setPadding(0, 0, 0, 0);
    w.backgroundGradient = null;
    const topTxt = isUnavailable ? "—" : (isOffDay ? "OFF" : fmtHrsCompact(doneM));
    const subTxt = SUBJECT_TAG ? SUBJECT : isUnavailable ? "OFFLINE" : (isOffDay ? "REST" : `/${fmtHrsCompact(totalTargetM)}`);
    const img = w.addImage(drawLockRing(totalPct, topTxt, subTxt));
    img.imageSize = new Size(68, 68);
    return w;
  }

  // --- 2. IPHONE LARGE 4x4 (364x382 pt -> 336x358 usable) ---
  if (config.widgetFamily === "large") {
    w.setPadding(12, 14, 10, 14);

    const topBar = w.addStack();
    topBar.centerAlignContent();
    topBar.spacing = 5;
    addSFSymbol(topBar, "flame.fill", 11.5, p.ringTotal(numAlpha));
    const brand = topBar.addText(BRAND);
    brand.font = Font.semiboldSystemFont(11);
    brand.textColor = p.tertiary(0.95);
    topBar.addSpacer();
    addPill(topBar, `${scoreStr} ${oppStr}`.trim(), "secondary", p, { neutral: true, fontSize: 10, px: 8, py: 2.5, radius: 8, alpha: numAlpha });
    addPill(topBar, `PI ${piVal}`, "secondary", p, { neutral: true, fontSize: 10, px: 8, py: 2.5, radius: 8, alpha: numAlpha });

    w.addSpacer(8);

    const hero = w.addStack();
    hero.centerAlignContent();
    hero.spacing = 12;
    const lRing = hero.addImage(drawTripleRings(116, totalPct, lecPct, revPct, p.raw, numAlpha));
    lRing.imageSize = new Size(116, 116);

    const rInfo = hero.addStack();
    rInfo.layoutVertically();
    rInfo.spacing = 6;
    addPill(rInfo, deltaText, statusTone, p, { icon: statusIcon, fontSize: 10.5, px: 9, py: 3, radius: 9, alpha: numAlpha });
    addCompactRingRow(rInfo, "TOTAL", doneM, totalTargetM, totalPct, p.ringTotal(numAlpha), p, numAlpha);
    addCompactRingRow(rInfo, "LEC", lecDoneM, lecTgtM, lecPct, p.ringLec(numAlpha), p, numAlpha);
    addCompactRingRow(rInfo, "REV", revDoneM, revTgtM, revPct, p.ringRev(numAlpha), p, numAlpha);

    w.addSpacer(8);

    // War-Room P1 Hero Callout Strip (v12.5)
    addWarRoomHeroBox(
      w,
      coachTop,
      "COACH'S READ",
      isUnavailable ? `Offline — open ${BRAND} to sync.` : (isOffDay ? "Planned rest day. Recover clean." : `Need ${needVal} today · ${oddsVal} cutoff odds.`),
      p,
      numAlpha,
      { radius: 12, py: 7, px: 10, titleSize: 9.5, msgSize: 10.5, lines: 2 }
    );

    w.addSpacer(8);

    const barCard = w.addStack();
    barCard.layoutVertically();
    barCard.cornerRadius = 14;
    barCard.setPadding(8, 11, 7, 11);
    barCard.backgroundColor = p.glassBg;
    barCard.borderColor = p.glassBorder;
    barCard.borderWidth = 1;

    const bHead = barCard.addStack();
    bHead.centerAlignContent();
    const bLbl = bHead.addText("7-DAY ATTAINMENT");
    bLbl.font = Font.semiboldSystemFont(9.5);
    bLbl.textColor = p.tertiary(0.95);
    bHead.addSpacer();
    const wkH = Number(d.weekLecHrs) || 0;
    const wkT = Number(d.weekLecTarget) || 32;
    const bVal = bHead.addText(`${wkH.toFixed(1)} / ${wkT}h`);
    bVal.font = roundedBoldFont(10);
    bVal.textColor = p.primary(numAlpha);

    barCard.addSpacer(4);
    const barImg = barCard.addImage(drawWeekBarsCompact(314, 70, weekDays, p.raw, numAlpha));
    barImg.imageSize = new Size(314, 70);

    w.addSpacer(8);

    const kpis = w.addStack();
    kpis.centerAlignContent();
    addMetricCol(kpis, "CRASH", crashVal, p.semantic(crashTone, numAlpha), p, { width: 74, labelSize: 9.5, valSize: 14, alpha: numAlpha });
    kpis.addSpacer();
    addVerticalHairline(kpis, 24, p);
    kpis.addSpacer();
    addMetricCol(kpis, "7D SLEEP", sleepDebt, p.primary(numAlpha), p, { width: 74, labelSize: 9.5, valSize: 14, alpha: numAlpha });
    kpis.addSpacer();
    addVerticalHairline(kpis, 24, p);
    kpis.addSpacer();
    addMetricCol(kpis, deadlineLbl, oddsVal, p.primary(numAlpha), p, { width: 74, labelSize: 9.5, valSize: 14, alpha: numAlpha });
    kpis.addSpacer();
    addVerticalHairline(kpis, 24, p);
    kpis.addSpacer();
    addMetricCol(kpis, "UNREV", unrevVal, unrevDays >= 6 ? p.semantic("amber", numAlpha) : p.primary(numAlpha), p, { width: 74, labelSize: 9.5, valSize: 14, alpha: numAlpha });

    w.addSpacer();

    const foot = w.addStack();
    foot.addSpacer();
    const upd = foot.addText(offline ? `Offline · ${updatedTime}` : `v12.5 · ${updatedTime}`);
    upd.font = Font.mediumSystemFont(9);
    upd.textColor = p.tertiary(0.8);

    return w;
  }

  // --- 3. IPHONE MEDIUM 4x2 (364x170 pt -> 336x148 usable) ---
  if (config.widgetFamily === "medium" || !config.runsInWidget) {
    w.setPadding(12, 14, 10, 14);

    const body = w.addStack();
    body.layoutHorizontally();
    body.centerAlignContent();

    // Left: Apple Triple Rings + Delta Pill
    const left = body.addStack();
    left.layoutVertically();
    left.centerAlignContent();
    left.size = new Size(112, 146);

    const ringRow = left.addStack();
    ringRow.size = new Size(112, 110);
    ringRow.addSpacer();
    const ringImg = ringRow.addImage(drawTripleRings(108, totalPct, lecPct, revPct, p.raw, numAlpha));
    ringImg.imageSize = new Size(108, 108);
    ringRow.addSpacer();

    left.addSpacer(6);

    const pillRow = left.addStack();
    pillRow.size = new Size(112, 22);
    pillRow.centerAlignContent();
    pillRow.addSpacer();
    addPill(pillRow, deltaText, statusTone, p, { icon: statusIcon, fontSize: 9.5, px: 8, py: 2.5, radius: 9, alpha: numAlpha });
    pillRow.addSpacer();

    body.addSpacer(10);
    addVerticalHairline(body, 134, p);
    body.addSpacer(11);

    // Right: Match Header + Apple Fitness 3-Row Legend Card + 3 KPIs
    const right = body.addStack();
    right.layoutVertically();
    right.size = new Size(202, 146);

    const r1 = right.addStack();
    r1.centerAlignContent();
    r1.spacing = 4;
    const scTxt = r1.addText(scoreStr);
    scTxt.font = roundedBoldFont(16.5);
    scTxt.textColor = p.primary(numAlpha);
    const oppTxt = r1.addText(oppStr);
    oppTxt.font = Font.mediumSystemFont(10);
    oppTxt.textColor = p.secondary(numAlpha);
    r1.addSpacer();
    addPill(r1, `PI ${piVal}`, "secondary", p, { neutral: true, fontSize: 9, px: 7, py: 2, radius: 8, alpha: numAlpha });

    right.addSpacer(6);

    const legCard = right.addStack();
    legCard.layoutVertically();
    legCard.cornerRadius = 12;
    legCard.setPadding(6, 9, 6, 9);
    legCard.spacing = 4;
    legCard.backgroundColor = p.glassBg;
    legCard.borderColor = p.glassBorder;
    legCard.borderWidth = 0.75;
    addCompactRingRow(legCard, "TOT", doneM, totalTargetM, totalPct, p.ringTotal(numAlpha), p, numAlpha);
    addCompactRingRow(legCard, "LEC", lecDoneM, lecTgtM, lecPct, p.ringLec(numAlpha), p, numAlpha);
    addCompactRingRow(legCard, "REV", revDoneM, revTgtM, revPct, p.ringRev(numAlpha), p, numAlpha);

    right.addSpacer(7);

    const mRow = right.addStack();
    mRow.centerAlignContent();
    addMetricCol(mRow, "NEED", needVal, needTone === "secondary" ? p.primary(numAlpha) : p.semantic(needTone, numAlpha), p, { width: 62, labelSize: 9, valSize: 12.5, gap: 1, alpha: numAlpha });
    mRow.addSpacer();
    addVerticalHairline(mRow, 20, p);
    mRow.addSpacer();
    addMetricCol(mRow, deadlineLbl, oddsVal, p.primary(numAlpha), p, { width: 60, labelSize: 9, valSize: 12.5, gap: 1, alpha: numAlpha });
    mRow.addSpacer();
    addVerticalHairline(mRow, 20, p);
    mRow.addSpacer();
    addMetricCol(mRow, "CRASH", crashVal, p.semantic(crashTone, numAlpha), p, { width: 58, labelSize: 9, valSize: 12.5, gap: 1, alpha: numAlpha });

    right.addSpacer(3);
    const foot = right.addStack();
    foot.addSpacer();
    const upd = foot.addText(SUBJECT_TAG + (offline ? `Offline · ${updatedTime}` : updatedTime));
    upd.font = Font.mediumSystemFont(8.5);
    upd.textColor = p.tertiary(0.75);

    return w;
  }

  // --- 4. IPHONE SMALL 2x2 (170x170 pt — PURE APPLE ACTIVITY TRIPLE RINGS) ---
  w.setPadding(10, 10, 10, 10);

  w.addSpacer();

  const sRingRow = w.addStack();
  sRingRow.size = new Size(150, 114);
  sRingRow.addSpacer();
  const sRing = sRingRow.addImage(drawTripleRings(112, totalPct, lecPct, revPct, p.raw, numAlpha));
  sRing.imageSize = new Size(112, 112);
  sRingRow.addSpacer();

  w.addSpacer(6);

  const sBot = w.addStack();
  sBot.size = new Size(150, 22);
  sBot.centerAlignContent();
  sBot.addSpacer();
  const hrsTxt = sBot.addText(`${SUBJECT_TAG}${fmtHrsCompact(doneM)}/${fmtHrsCompact(totalTargetM)}`);
  if (SUBJECT_TAG) { hrsTxt.lineLimit = 1; hrsTxt.minimumScaleFactor = 0.7; }
  hrsTxt.font = roundedBoldFont(11);
  hrsTxt.textColor = p.primary(numAlpha);
  sBot.addSpacer(6);
  addPill(sBot, deltaText, statusTone, p, { icon: statusIcon, fontSize: 9.5, px: 7, py: 2, radius: 8, alpha: numAlpha });
  sBot.addSpacer();

  w.addSpacer();

  return w;
}

const widget = await buildWidget();
if (config.runsInWidget) {
  Script.setWidget(widget);
} else {
  await widget.presentMedium();
}
Script.complete();