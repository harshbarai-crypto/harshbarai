// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: deep-blue; icon-glyph: circle-notch;
// =====================================================================
// AFM WC 27 · 07b_AFM_WC27_Widget_iPad_v12.5.js (iPad Air M2 13" Dedicated)
// Layout: Extra-Large Triple-Ring Fitness Desk (715x345 pt) + Large Fallback
// Apple Activity Triple Rings + War-Room P1 Hero + 7-Day Bars + Risk Tiles
// Auto-adapts to iPadOS Light Pearl, OLED Smoked Dark, & Clear/Tinted Modes.
// =====================================================================
// Subject: long-press the widget > Edit Widget > Parameter: FR (or AFM). Empty = DEFAULT_SUBJECT below.
// The other parameters still work: the web app link, or {"url":"…","key":"…","subject":"FR"}.
// =====================================================================

const DEFAULT_WEB_APP_URL = "https://script.google.com/macros/s/AKfycbzr7GMhg3r1L0BXaCjCSb84WyldkdA3keQ2g5UWjInkUNuMacJnY_vZrsazIlBZwzS7/exec";
const KC_URL_KEY = "AFM_WC27_WEB_APP_URL";
const KC_API_KEY = "AFM_WC27_API_KEY";
// Which subject to show when the widget has no parameter: "AFM" or "FR"
const DEFAULT_SUBJECT = "AFM";

// "auto" (follows iPadOS Light Pearl & OLED Dark), "dark", or "light"
const APPEARANCE_MODE = "auto";
// "obsidian" (Apple Watch dark dial) or "clear" (100% transparent for iPadOS 26/27 Clear/Tinted Liquid Glass)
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
// Each subject keeps its own last copy, so an offline FR widget never shows AFM numbers
const CACHE_FILE = (SUBJECT === "AFM" ? "" : SUBJECT.toLowerCase() + "_") + "afm_wc27_widget_ipad_cache.json";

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
  tileAlpha: 0.04,
  tileBorder: "#0f172a",
  tileBorderAlpha: 0.07,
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
  // Apple Activity Triple Ring Colors (Light-tuned for crisp daylight contrast)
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
  glassAlpha: 0.085,
  glassBorder: "#ffffff",
  glassBorderAlpha: 0.15,
  tileBg: "#ffffff",
  tileAlpha: 0.06,
  tileBorder: "#ffffff",
  tileBorderAlpha: 0.11,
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
  // Signature Apple Watch Activity Ring Colors (OLED Dark)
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
    tileBorder: dynColor(LIGHT.tileBorder, DARK.tileBorder, LIGHT.tileBorderAlpha, DARK.tileBorderAlpha),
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

// --- CANVAS DRAWING (1: APPLE ACTIVITY TRIPLE RINGS, 2: 7-DAY ATTAINMENT BARS) ---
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
  // 1. Color-matched tinted track (authentic Apple Fitness look)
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

  // At 0%, show a subtle start-cap indicator at 12 o'clock so ring reads alive
  if (clamped <= 0.5) {
    ctx.setFillColor(new Color(startHex, 0.38 * alpha));
    ctx.fillEllipse(new Rect(cx - rCap, cy - radius - rCap, stroke, stroke));
    return;
  }

  const endA = startA + (clamped / 100) * 2 * Math.PI;
  const c1 = hexToRgb_(startHex);
  const c2 = hexToRgb_(endHex);
  const segs = Math.max(28, Math.round(clamped * 1.4));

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

  // Rounded start cap
  ctx.setFillColor(new Color(startHex, alpha));
  ctx.fillEllipse(new Rect(cx + radius * Math.cos(startA) - rCap, cy + radius * Math.sin(startA) - rCap, stroke, stroke));

  // Apple Activity overlapping endcap depth shadow when approaching/closing ring
  const ex = cx + radius * Math.cos(endA);
  const ey = cy + radius * Math.sin(endA);
  if (rawPct >= 86) {
    const shadowA = endA + 0.08;
    const sx = cx + radius * Math.cos(shadowA);
    const sy = cy + radius * Math.sin(shadowA);
    ctx.setFillColor(new Color("#000000", 0.30 * alpha));
    ctx.fillEllipse(new Rect(sx - rCap, sy - rCap, stroke, stroke));
  }

  // Rounded leading endcap + subtle specular highlight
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

function drawWeekBars(width, height, weekDays, rawTheme, dimAlpha) {
  const a = dimAlpha != null ? dimAlpha : 1;
  const ctx = new DrawContext();
  ctx.size = new Size(width, height);
  ctx.opaque = false;
  ctx.respectScreenScale = true;

  const days = Array.isArray(weekDays) && weekDays.length > 0 ? weekDays.slice(-7) : [];
  if (days.length === 0) {
    ctx.setTextAlignedCenter();
    ctx.setFont(Font.mediumSystemFont(11));
    ctx.setTextColor(new Color(rawTheme.secondary, 0.85 * a));
    ctx.drawTextInRect("No 7-day history yet", new Rect(0, height / 2 - 10, width, 20));
    return ctx.getImage();
  }

  const topPad = 18;
  const botPad = 20;
  const leftPad = 6;
  const rightPad = 28;
  const plotW = width - leftPad - rightPad;
  const plotH = height - topPad - botPad;
  const maxPct = Math.max(115, ...days.map(d => Math.min(150, Number(d.pct) || 0)));

  // 100% Target dashed reference line
  const y100 = topPad + plotH * (1 - 100 / maxPct);
  ctx.setStrokeColor(new Color(rawTheme.secondary, 0.35 * a));
  ctx.setLineWidth(1);
  for (let x = leftPad; x < leftPad + plotW; x += 7) {
    const dash = new Path();
    dash.move(new Point(x, y100));
    dash.addLine(new Point(Math.min(leftPad + plotW, x + 4), y100));
    ctx.addPath(dash);
    ctx.strokePath();
  }
  ctx.setFont(Font.semiboldSystemFont(8));
  ctx.setTextColor(new Color(rawTheme.tertiary, 0.9 * a));
  ctx.setTextAlignedLeft();
  ctx.drawTextInRect("100%", new Rect(leftPad + plotW + 3, y100 - 5, 25, 11));

  // 7 rounded pill bars
  const slotW = plotW / days.length;
  const barW = Math.min(28, Math.max(16, Math.round(slotW * 0.56)));

  days.forEach((d, idx) => {
    const cx = leftPad + slotW * idx + slotW / 2;
    const bx = Math.round(cx - barW / 2);
    const pct = Math.max(0, Math.min(maxPct, Number(d.pct) || 0));
    const barH = d.isOff ? 8 : Math.max(4, Math.round((pct / maxPct) * plotH));
    const by = topPad + plotH - barH;

    // Track column backdrop
    const tr = new Path();
    tr.addRoundedRect(new Rect(bx, topPad, barW, plotH), 6, 6);
    ctx.setFillColor(new Color(rawTheme.track, (rawTheme.trackAlpha * 0.32) * a));
    ctx.addPath(tr);
    ctx.fillPath();

    // Active bar color
    let fillHex = rawTheme.green;
    let fillAlpha = a;
    if (d.isOff) {
      fillHex = rawTheme.secondary;
      fillAlpha = 0.28 * a;
    } else if (pct < 50) {
      fillHex = rawTheme.red;
    } else if (pct < 90) {
      fillHex = rawTheme.amber;
    } else {
      fillHex = rawTheme.ringLec[0];
    }

    const bp = new Path();
    bp.addRoundedRect(new Rect(bx, by, barW, barH), 6, 6);
    ctx.setFillColor(new Color(fillHex, fillAlpha));
    ctx.addPath(bp);
    ctx.fillPath();

    // Subtle top highlight for Today
    if (d.isToday) {
      ctx.setStrokeColor(new Color(rawTheme.primary, 0.85 * a));
      ctx.setLineWidth(1.5);
      ctx.addPath(bp);
      ctx.strokePath();
    }

    // Hour value above bar
    ctx.setTextAlignedCenter();
    ctx.setFont(Font.semiboldSystemFont(8.5));
    const valTxt = d.isOff ? "OFF" : (d.actualH > 0 ? `${Number(d.actualH).toFixed(1)}h` : "0h");
    ctx.setTextColor(new Color(d.isToday ? rawTheme.primary : rawTheme.secondary, (d.isOff ? 0.65 : 0.92) * a));
    ctx.drawTextInRect(valTxt, new Rect(cx - slotW / 2, Math.max(0, by - 13), slotW, 12));

    // Day label below bar
    const isSun = String(d.day || "").toLowerCase().startsWith("sun");
    ctx.setFont(d.isToday ? Font.boldSystemFont(9.5) : Font.mediumSystemFont(9));
    ctx.setTextColor(new Color(d.isToday ? rawTheme.primary : (isSun && !d.isOff && pct < 50 ? rawTheme.red : rawTheme.tertiary), a));
    ctx.drawTextInRect(String(d.day || "").slice(0, 3), new Rect(cx - slotW / 2, topPad + plotH + 4, slotW, 13));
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

function addRingLegendRow(parent, label, doneM, tgtM, pct, ringColor, p, alpha) {
  const row = parent.addStack();
  row.layoutHorizontally();
  row.centerAlignContent();
  row.spacing = 6;

  const dot = row.addStack();
  dot.size = new Size(8, 8);
  dot.cornerRadius = 4;
  dot.backgroundColor = ringColor;

  const lbl = row.addText(label);
  lbl.font = Font.semiboldSystemFont(10.5);
  lbl.textColor = p.secondary(alpha);
  lbl.lineLimit = 1;

  row.addSpacer();

  const val = row.addText(`${fmtHrsCompact(doneM)} / ${fmtHrsCompact(tgtM)}`);
  val.font = Font.semiboldSystemFont(11);
  val.textColor = p.primary(alpha);
  val.lineLimit = 1;
  val.minimumScaleFactor = 0.8;

  const pctTxt = row.addText(`${Math.round(pct)}%`);
  pctTxt.font = roundedBoldFont(11);
  pctTxt.textColor = ringColor;
  pctTxt.lineLimit = 1;
}

function addSignalTile(parent, width, height, iconName, label, value, sub, valColor, p, alpha) {
  const tile = parent.addStack();
  tile.layoutVertically();
  tile.size = new Size(width, height);
  tile.cornerRadius = 12;
  tile.setPadding(6, 9, 6, 9);
  tile.backgroundColor = p.tileBg;
  tile.borderColor = p.tileBorder;
  tile.borderWidth = 0.75;

  const top = tile.addStack();
  top.centerAlignContent();
  top.spacing = 4;
  addSFSymbol(top, iconName, 9.5, valColor);
  const l = top.addText(label);
  l.font = Font.semiboldSystemFont(9.5);
  l.textColor = p.tertiary(0.95);
  l.lineLimit = 1;
  l.minimumScaleFactor = 0.75;

  tile.addSpacer();

  const v = tile.addText(value);
  v.font = roundedBoldFont(16.5);
  v.textColor = valColor;
  v.lineLimit = 1;
  v.minimumScaleFactor = 0.72;

  tile.addSpacer(2);

  const s = tile.addText(sub);
  s.font = Font.mediumSystemFont(9.5);
  s.textColor = p.secondary(0.9 * alpha);
  s.lineLimit = 1;
  s.minimumScaleFactor = 0.75;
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
    deltaText = "Setup Needed";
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

  // Signal values
  const scoreStr = isUnavailable ? "—" : `IND ${d.score || "0-0"}`;
  const piVal = isUnavailable ? "—" : String(d.perfScore || 0);
  const wkH = Number(d.weekLecHrs) || 0;
  const wkT = Number(d.weekLecTarget) || 32;
  const weekPill = isUnavailable ? "— / —" : `${wkH.toFixed(1)} / ${wkT}h`;
  const deadlineLbl = (d.deadlineLabel || "DEADLINE").toUpperCase();
  const oddsVal = isUnavailable ? "—" : `${Math.round(Number(d.cutoffProbPct) || 0)}%`;

  const crashPct = (typeof d.crashRiskPct === "number") ? Math.round(d.crashRiskPct) : null;
  const crashVal = crashPct !== null ? `${crashPct}%` : "—";
  const crashTone = crashPct === null ? "secondary" : (crashPct >= 40 ? "red" : (crashPct >= 22 ? "amber" : "green"));
  const crashSub = d.wakeLabel ? `Wake ${d.wakeLabel}` : (d.todayDayShort === "Sun" ? "Sun Cliff" : "Wake Signal");

  const sleepDebt = (typeof d.sleepDebt7dHrs === "number") ? d.sleepDebt7dHrs : null;
  const sleepMin = (typeof d.sleepMin === "number") ? d.sleepMin : null;
  const sleepVal = sleepDebt !== null ? `${sleepDebt.toFixed(1)}h` : (sleepMin !== null ? fmtMins(sleepMin) : "—");
  const sleepTone = sleepDebt !== null ? (sleepDebt >= 5 ? "red" : (sleepDebt >= 2.5 ? "amber" : "green")) : "secondary";
  const sleepSub = sleepMin !== null ? `Last ${fmtMins(sleepMin)}` : "7d Deficit";

  const unrevDays = Number(d.oldestUnrevDays) || 0;
  const unrevVal = isUnavailable ? "—" : (d.oldestUnrevCode ? `${d.oldestUnrevCode} · ${unrevDays}d` : "All Clear");
  const unrevTone = unrevDays >= 6 ? "red" : (unrevDays >= 3 ? "amber" : "green");
  const revDrought = Number(d.revDroughtDays) || 0;
  const unrevSub = revDrought > 0 ? `${revDrought}d Rev Gap` : "Rev Active";

  const updatedTime = isUnavailable ? "No Cache" : fmtGeneratedAtIst(d.generatedAt);
  const weekDays = Array.isArray(d.weekDays) ? d.weekDays : [];
  const coachTop = (d.coachTop && typeof d.coachTop === "object") ? d.coachTop : null;
  const statusIcon = statusIconFor_(statusTone, isOffDay, isUnavailable);

  // --- 1. IPAD EXTRA-LARGE TRIPLE-RING FITNESS DESK (715x345 pt -> 687x321 usable) ---
  if (config.widgetFamily === "extraLarge" || !config.runsInWidget) {
    w.setPadding(12, 14, 12, 14);

    const row = w.addStack();
    row.layoutHorizontally();
    row.topAlignContent();
    row.spacing = 12;

    // LEFT GLASS CARD (264x321 pt): Apple Activity Triple Rings + Color-Coded Readouts
    const leftCard = row.addStack();
    leftCard.layoutVertically();
    leftCard.size = new Size(264, 321);
    leftCard.cornerRadius = 20;
    leftCard.setPadding(12, 14, 12, 14);
    leftCard.backgroundColor = p.glassBg;
    leftCard.borderColor = p.glassBorder;
    leftCard.borderWidth = 1;

    const lHead = leftCard.addStack();
    lHead.centerAlignContent();
    lHead.spacing = 5;
    addSFSymbol(lHead, "flame.fill", 11, p.ringTotal(numAlpha));
    const lTitle = lHead.addText("TODAY'S RINGS");
    lTitle.font = Font.semiboldSystemFont(10.5);
    lTitle.textColor = p.tertiary(0.95);
    lHead.addSpacer();
    addPill(lHead, deltaText, statusTone, p, { icon: statusIcon, fontSize: 10, px: 8, py: 2.5, radius: 8, alpha: numAlpha });

    leftCard.addSpacer(6);

    const ringWrap = leftCard.addStack();
    ringWrap.size = new Size(236, 174);
    ringWrap.centerAlignContent();
    ringWrap.addSpacer();
    const ringImg = ringWrap.addImage(drawTripleRings(172, totalPct, lecPct, revPct, p.raw, numAlpha));
    ringImg.imageSize = new Size(172, 172);
    ringWrap.addSpacer();

    leftCard.addSpacer(8);

    const legend = leftCard.addStack();
    legend.layoutVertically();
    legend.spacing = 6;
    addRingLegendRow(legend, "TOTAL", doneM, totalTargetM, totalPct, p.ringTotal(numAlpha), p, numAlpha);
    addRingLegendRow(legend, "LECTURES", lecDoneM, lecTgtM, lecPct, p.ringLec(numAlpha), p, numAlpha);
    addRingLegendRow(legend, "REVISION", revDoneM, revTgtM, revPct, p.ringRev(numAlpha), p, numAlpha);

    // RIGHT COLUMN (411x321 pt): 7-Day Bars (136) + War-Room P1 Hero (58) + 4 Signal Tiles (107) + 2x10 spacing = 321 pt
    const rightCol = row.addStack();
    rightCol.layoutVertically();
    rightCol.size = new Size(411, 321);
    rightCol.spacing = 10;

    // TOP CARD (411x136 pt): 7-Day Mon-Sun Attainment Bars
    const topCard = rightCol.addStack();
    topCard.layoutVertically();
    topCard.size = new Size(411, 136);
    topCard.cornerRadius = 20;
    topCard.setPadding(9, 14, 8, 14);
    topCard.backgroundColor = p.glassBg;
    topCard.borderColor = p.glassBorder;
    topCard.borderWidth = 1;

    const tHead = topCard.addStack();
    tHead.centerAlignContent();
    tHead.spacing = 6;
    addSFSymbol(tHead, "chart.bar.fill", 11, p.ringLec(numAlpha));
    const tTitle = tHead.addText("7-DAY ATTAINMENT");
    tTitle.font = Font.semiboldSystemFont(10.5);
    tTitle.textColor = p.tertiary(0.95);
    tHead.addSpacer();
    addPill(tHead, weekPill, wkH >= wkT ? "green" : "secondary", p, { neutral: wkH < wkT, fontSize: 10, px: 8, py: 2.5, radius: 8, alpha: numAlpha });
    addPill(tHead, scoreStr, "secondary", p, { neutral: true, fontSize: 10, px: 8, py: 2.5, radius: 8, alpha: numAlpha });

    topCard.addSpacer(5);

    const barsImg = topCard.addImage(drawWeekBars(383, 88, weekDays, p.raw, numAlpha));
    barsImg.imageSize = new Size(383, 88);

    // MIDDLE CARD (411x58 pt): War-Room P1 Hero Callout Strip (v12.5)
    addWarRoomHeroBox(
      rightCol,
      coachTop,
      "COACH'S READ · P1",
      isUnavailable ? `Offline — open ${BRAND} to sync.` : (isOffDay ? "Planned rest day. Recover clean." : `On pace for ${oddsVal} cutoff odds · PI ${piVal}.`),
      p,
      numAlpha,
      { width: 411, height: 58, radius: 16, py: 7, px: 12, titleSize: 9.5, msgSize: 11, lines: 2 }
    );

    // BOTTOM CARD (411x107 pt): 4 Concentric Signal Tiles + Slim Footer
    const botCard = rightCol.addStack();
    botCard.layoutVertically();
    botCard.size = new Size(411, 107);
    botCard.cornerRadius = 20;
    botCard.setPadding(8, 10, 7, 10);
    botCard.backgroundColor = p.glassBg;
    botCard.borderColor = p.glassBorder;
    botCard.borderWidth = 1;

    const sigRow = botCard.addStack();
    sigRow.layoutHorizontally();
    sigRow.spacing = 8;
    addSignalTile(sigRow, 91, 70, "exclamationmark.triangle.fill", "CRASH", crashVal, crashSub, p.semantic(crashTone, numAlpha), p, numAlpha);
    addSignalTile(sigRow, 91, 70, "moon.zzz.fill", "7D SLEEP", sleepVal, sleepSub, p.semantic(sleepTone, numAlpha), p, numAlpha);
    addSignalTile(sigRow, 91, 70, "flag.checkered", deadlineLbl, oddsVal, `PI ${piVal}`, p.primary(numAlpha), p, numAlpha);
    addSignalTile(sigRow, 91, 70, "arrow.triangle.2.circlepath", "UNREVISED", unrevVal, unrevSub, p.semantic(unrevTone, numAlpha), p, numAlpha);

    botCard.addSpacer();

    const foot = botCard.addStack();
    foot.centerAlignContent();
    const brand = foot.addText(`${BRAND} · iPad Desk v12.5`);
    brand.font = Font.semiboldSystemFont(9);
    brand.textColor = p.tertiary(0.8);
    foot.addSpacer();
    const upd = foot.addText(offline ? `Offline · ${updatedTime}` : `Updated ${updatedTime}`);
    upd.font = Font.mediumSystemFont(9);
    upd.textColor = p.tertiary(0.8);

    return w;
  }

  // --- 2. IPAD LARGE FALLBACK (345x345 pt -> 317x321 usable) ---
  w.setPadding(12, 14, 12, 14);
  const topBar = w.addStack();
  topBar.centerAlignContent();
  topBar.spacing = 5;
  addSFSymbol(topBar, "flame.fill", 11, p.ringTotal(numAlpha));
  const brand = topBar.addText(BRAND);
  brand.font = Font.semiboldSystemFont(10);
  brand.textColor = p.tertiary(0.95);
  topBar.addSpacer();
  addPill(topBar, deltaText, statusTone, p, { icon: statusIcon, fontSize: 10, px: 8, py: 2.5, radius: 8, alpha: numAlpha });

  w.addSpacer(8);

  const hero = w.addStack();
  hero.centerAlignContent();
  hero.spacing = 12;
  const lRing = hero.addImage(drawTripleRings(126, totalPct, lecPct, revPct, p.raw, numAlpha));
  lRing.imageSize = new Size(126, 126);

  const lLeg = hero.addStack();
  lLeg.layoutVertically();
  lLeg.spacing = 7;
  addRingLegendRow(lLeg, "TOT", doneM, totalTargetM, totalPct, p.ringTotal(numAlpha), p, numAlpha);
  addRingLegendRow(lLeg, "LEC", lecDoneM, lecTgtM, lecPct, p.ringLec(numAlpha), p, numAlpha);
  addRingLegendRow(lLeg, "REV", revDoneM, revTgtM, revPct, p.ringRev(numAlpha), p, numAlpha);

  w.addSpacer(8);

  addWarRoomHeroBox(
    w,
    coachTop,
    "COACH'S READ · P1",
    isUnavailable ? `Offline — open ${BRAND} to sync.` : (isOffDay ? "Planned rest day. Recover clean." : `Cutoff ${oddsVal} · Crash ${crashVal}.`),
    p,
    numAlpha,
    { radius: 12, py: 6, px: 10, titleSize: 9.5, msgSize: 10.5, lines: 2 }
  );

  w.addSpacer(8);

  const lBars = w.addImage(drawWeekBars(317, 82, weekDays, p.raw, numAlpha));
  lBars.imageSize = new Size(317, 82);

  w.addSpacer();

  const lFoot = w.addStack();
  lFoot.centerAlignContent();
  const lMeta = lFoot.addText(`Crash ${crashVal} · Cutoff ${oddsVal} · ${unrevVal}`);
  lMeta.font = Font.semiboldSystemFont(9);
  lMeta.textColor = p.secondary(numAlpha);
  lFoot.addSpacer();
  const lUpd = lFoot.addText(offline ? `Off · ${updatedTime}` : updatedTime);
  lUpd.font = Font.mediumSystemFont(8.5);
  lUpd.textColor = p.tertiary(0.8);

  return w;
}

const widget = await buildWidget();
if (config.runsInWidget) {
  Script.setWidget(widget);
} else {
  await widget.presentExtraLarge();
}
Script.complete();