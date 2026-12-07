// In-memory stand-ins for the Apps Script services the server uses. Evaluated inside the test vm context,
// so Date / Array here are the same constructors the server code sees.
/* eslint-disable */
var __NOW = 0;
var __RealDate = Date;
Date = class extends __RealDate {
  constructor(...a) { if (a.length === 0) super(__NOW); else super(...a); }
  static now() { return __NOW; }
};
var __log = [];
var __props = {};
var __cache = {};
var __books = {};
var __activeBook = null;
var __triggers = [];
var __files = [];
var __lockOk = true;
var __ownerEmail = 'owner@example.com';
var __activeEmail = '';

function __pad(n, w) { return String(n).padStart(w || 2, '0'); }
function __parts(d, tz) {
  const f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', weekday: 'short' });
  const o = {};
  for (const p of f.formatToParts(d)) o[p.type] = p.value;
  return o;
}
var Utilities = {
  formatDate(d, tz, pattern) {
    const p = __parts(d, tz);
    const MON = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
    return pattern.replace(/yyyy|MMM|MM|dd|d|HH|mm|ss|EEE/g, (t) => {
      switch (t) {
        case 'yyyy': return p.year;
        case 'MMM': return MON[Number(p.month) - 1];
        case 'MM': return p.month;
        case 'dd': return p.day;
        case 'd': return String(Number(p.day));
        case 'HH': return p.hour;
        case 'mm': return p.minute;
        case 'ss': return p.second;
        case 'EEE': return p.weekday;
      }
      return t;
    });
  }
};

function __cell(v) { return v === undefined || v === null ? '' : v; }
function __display(v) {
  if (v instanceof Date) return Utilities.formatDate(v, 'Asia/Kolkata', 'yyyy-MM-dd');
  return String(__cell(v));
}
class __Range {
  constructor(sheet, r, c, nr, nc) { this.sheet = sheet; this.r = r; this.c = c; this.nr = nr || 1; this.nc = nc || 1; }
  getValues() {
    const out = [];
    for (let i = 0; i < this.nr; i++) {
      const row = [];
      for (let j = 0; j < this.nc; j++) row.push(__cell((this.sheet.values[this.r - 1 + i] || [])[this.c - 1 + j]));
      out.push(row);
    }
    return out;
  }
  getDisplayValues() { return this.getValues().map((r) => r.map(__display)); }
  getValue() { return this.getValues()[0][0]; }
  setValues(vals) {
    __log.push(['setValues', this.sheet.name, this.r, this.c, JSON.stringify(vals)]);
    for (let i = 0; i < vals.length; i++) for (let j = 0; j < vals[i].length; j++) this.sheet.put(this.r + i, this.c + j, vals[i][j]);
    return this;
  }
  setValue(v) { __log.push(['setValue', this.sheet.name, this.r, this.c, JSON.stringify(v)]); this.sheet.put(this.r, this.c, v); return this; }
  getRow() { return this.r; }
  getColumn() { return this.c; }
  getNumRows() { return this.nr; }
  getNumColumns() { return this.nc; }
  getSheet() { return this.sheet; }
}
class __Sheet {
  constructor(book, name, values) { this.book = book; this.name = name; this.values = values || []; this.hidden = false; }
  getName() { return this.name; }
  getParent() { return this.book; }
  put(r, c, v) {
    while (this.values.length < r) this.values.push([]);
    const row = this.values[r - 1];
    while (row.length < c) row.push('');
    row[c - 1] = v;
  }
  getLastRow() {
    for (let i = this.values.length; i > 0; i--) if ((this.values[i - 1] || []).some((v) => v !== '' && v !== null && v !== undefined)) return i;
    return 0;
  }
  getLastColumn() { return this.values.reduce((m, r) => Math.max(m, r.length), 0); }
  getRange(r, c, nr, nc) { return new __Range(this, r, c, nr, nc); }
  getDataRange() { return new __Range(this, 1, 1, Math.max(1, this.getLastRow()), Math.max(1, this.getLastColumn())); }
  appendRow(row) { __log.push(['appendRow', this.name, JSON.stringify(row)]); this.values.splice(this.getLastRow(), 0, row.slice()); return this; }
  hideSheet() { this.hidden = true; return this; }
  isSheetHidden() { return this.hidden; }
}
class __Book {
  constructor(id) { this.id = id; this.sheets = []; }
  add(name, values) { const s = new __Sheet(this, name, values); this.sheets.push(s); return s; }
  getSheetByName(n) { return this.sheets.find((s) => s.name === n) || null; }
  getSheets() { return this.sheets.slice(); }
  insertSheet(n) { __log.push(['insertSheet', n]); return this.add(n, []); }
}
var SpreadsheetApp = {
  openById(id) { if (!__books[id]) throw new Error('Spreadsheet not found: ' + id); return __books[id]; },
  getActiveSpreadsheet() { return __activeBook; },
  flush() {}
};
var __failProps = []; // keys whose setProperty throws (to test quota failures)
var PropertiesService = {
  getScriptProperties() {
    return {
      getProperty(k) { return Object.prototype.hasOwnProperty.call(__props, k) ? __props[k] : null; },
      setProperty(k, v) {
        if (__failProps.includes(k)) throw new Error('Service invoked too many times for one day: properties write.');
        __props[k] = String(v);
        return this;
      },
      deleteProperty(k) { delete __props[k]; return this; }
    };
  }
};
var CacheService = {
  getScriptCache() {
    return {
      get(k) { return Object.prototype.hasOwnProperty.call(__cache, k) ? __cache[k] : null; },
      put(k, v) { __cache[k] = String(v); },
      remove(k) { delete __cache[k]; }
    };
  }
};
var LockService = {
  getScriptLock() {
    return {
      tryLock() { return __lockOk; },
      waitLock() { if (!__lockOk) throw new Error('Lock timeout'); },
      releaseLock() {}
    };
  }
};
var ScriptApp = {
  WeekDay: { MONDAY: 'MONDAY' },
  getProjectTriggers() { return __triggers.map((fn) => ({ getHandlerFunction: () => fn })); },
  deleteTrigger(t) { __triggers = __triggers.filter((fn) => fn !== t.getHandlerFunction()); },
  newTrigger(fn) {
    const b = { timeBased: () => b, atHour: () => b, everyDays: () => b, onWeekDay: () => b, inTimezone: () => b, create: () => { __triggers.push(fn); return b; } };
    return b;
  }
};
var Session = {
  getActiveUser() { return { getEmail: () => __activeEmail }; },
  getEffectiveUser() { return { getEmail: () => __ownerEmail }; }
};
var Logger = { log(m) { __log.push(['Logger', String(m)]); } };
var MimeType = { CSV: 'text/csv' };
var DriveApp = {
  getFoldersByName() { let done = false; return { hasNext: () => !done && __files.length > 0, next: () => { done = true; return DriveApp.__folder; } }; },
  createFolder() { return DriveApp.__folder; },
  __folder: { createFile(name, content) { __files.push({ name, content }); } }
};
var ContentService = {
  MimeType: { JSON: 'json' },
  createTextOutput(s) { return { text: s, setMimeType() { return this; } }; }
};
var HtmlService = {
  XFrameOptionsMode: { DEFAULT: 'DEFAULT' },
  createHtmlOutputFromFile(n) { return { getContent: () => '<!-- ' + n + ' -->' }; },
  createTemplateFromFile(n) {
    const t = { file: n, evaluate() { return { kind: 'html', file: n, setTitle() { return this; }, addMetaTag() { return this; }, setXFrameOptionsMode() { return this; } }; } };
    return t;
  }
};
var console = { error(...a) { __log.push(['console.error', a.map(String).join(' ')]); }, log() {}, warn() {} };
