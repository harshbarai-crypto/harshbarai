// A tiny Google Sheets formula evaluator: only what the Analysis route_type and travel_min formulas use. For tests only.
const isDateText = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s);
const serial = (iso) => Date.parse(iso + 'T00:00:00Z') / 86400000 + 25569;
const isoOf = (n) => new Date((Math.floor(n) - 25569) * 86400000).toISOString().slice(0, 10);
const lift = (f) => (...a) => (a.some(Array.isArray) ? a.find(Array.isArray).map((_, i) => f(...a.map((x) => (Array.isArray(x) ? x[i] : x)))) : f(...a));
const eq = (a, b) => (typeof a === 'string' && typeof b === 'string' ? a.toLowerCase() === b.toLowerCase() : a === b || (a === '' && b === null) || (a === null && b === ''));

/** sheets: { Analysis: { A5: value }, 'Daily Raw': {...} }; a cell of the active sheet can hold a formula. */
export function evaluate(formula, sheets, active, todayISO) {
  const src = formula.replace(/^=/, '');
  const tokens = src.match(/"(?:[^"]|"")*"|'[^']+'!\$?[A-Z]+\$?\d+(?::\$?[A-Z]+(?:\$?\d+)?)?|[A-Za-z]+!\$?[A-Z]+\$?\d+(?::\$?[A-Z]+(?:\$?\d+)?)?|\$?[A-Z]+\$?\d+|[A-Za-z_][A-Za-z_0-9.]*|\d+(?:\.\d+)?|<=|>=|<>|[-+*/(),<>=]/g);
  if (tokens.join('').length !== src.replace(/\s(?=(?:[^"']|"[^"]*"|'[^']*')*$)/g, '').length) throw new Error('unreadable formula part');
  let i = 0;
  const cell = (sheet, ref) => {
    const v = sheets[sheet]?.[ref] ?? null;
    return typeof v === 'string' && v[0] === '=' ? evaluate(v, sheets, sheet, todayISO) : v;
  };
  const ref = (t) => {
    const m = /^(?:'([^']+)'!|([A-Za-z]+)!)?\$?([A-Z]+)\$?(\d+)(?::\$?([A-Z]+)(?:\$?(\d+))?)?$/.exec(t);
    const sheet = m[1] ?? m[2] ?? active;
    if (!m[5]) return cell(sheet, m[3] + m[4]);
    const out = [];
    for (let r = Number(m[4]); r <= Number(m[6] ?? 40); r++) out.push(cell(sheet, m[3] + r));
    return out;
  };
  /** Parses to a function of the LET variables, so IF only runs the branch it needs. */
  const list = () => { const a = []; if (tokens[i] === ')') { i++; return a; } for (;;) { a.push(cmp()); if (tokens[i++] === ')') return a; } };
  const binary = (next, ops) => () => { let l = next(); while (ops[tokens[i]]) { const f = lift(ops[tokens[i++]]), a = l, b = next(); l = (v) => f(a(v), b(v)); } return l; };
  const num = (x) => { if (x === null || x === '') return 0; if (typeof x !== 'number') throw new Error('#VALUE!'); return x; };
  const unary = () => { if (tokens[i] === '-') { i++; const u = unary(); return (v) => -num(u(v)); } return primary(); };
  const mul = binary(unary, { '*': (a, b) => num(a) * num(b), '/': (a, b) => num(a) / num(b) });
  const add = binary(mul, { '+': (a, b) => num(a) + num(b), '-': (a, b) => num(a) - num(b) });
  const cmp = binary(add, { '=': eq, '<>': (a, b) => !eq(a, b), '<': (a, b) => a < b, '>': (a, b) => a > b, '<=': (a, b) => a <= b, '>=': (a, b) => a >= b });
  const primary = () => {
    const t = tokens[i++];
    if (t === '(') { const e = cmp(); i++; return e; }
    if (t[0] === '"') return () => t.slice(1, -1).replace(/""/g, '"');
    if (/^\d/.test(t)) return () => Number(t);
    if (tokens[i] === '(') {
      i++;
      if (t === 'LET') {
        const names = [], vals = [];
        for (;;) { // name, value, ..., result
          if (/^[a-z_]+$/.test(tokens[i]) && tokens[i + 1] === ',') { names.push(tokens[i]); i += 2; vals.push(cmp()); i++; } else { const e = cmp(); i++; return (v) => { const w = { ...v }; names.forEach((n, k) => { w[n] = vals[k](w); }); return e(w); }; }
        }
      }
      const a = list(), all = (v) => a.map((x) => x(v)), flat = (v) => all(v).flat();
      switch (t) {
        case 'IF': return (v) => { const c = a[0](v); return Array.isArray(c) ? lift((x, y, z) => (x ? y : z))(c, a[1](v), a[2](v)) : (c ? a[1](v) : a[2] ? a[2](v) : false); };
        case 'IFERROR': return (v) => { try { return a[0](v); } catch { return a[1](v); } };
        case 'AND': return (v) => all(v).every(Boolean);
        case 'OR': return (v) => all(v).some(Boolean);
        case 'NOT': return (v) => !a[0](v);
        case 'ISNUMBER': return (v) => lift((x) => typeof x === 'number')(a[0](v));
        case 'COUNT': return (v) => flat(v).filter((x) => typeof x === 'number').length;
        case 'TEXT': return (v) => lift((x) => (typeof x === 'string' ? x : isoOf(num(x))))(a[0](v)); // text stays as it is, like in Sheets
        case 'DATEVALUE': return (v) => { const x = a[0](v); if (typeof x !== 'string' || !isDateText(x)) throw new Error('#VALUE!'); return serial(x); };
        case 'TODAY': return () => serial(todayISO);
        case 'ROUND': return (v) => { const p = 10 ** a[1](v); return Math.round(num(a[0](v)) * p) / p; };
        case 'ARRAYFORMULA': return a[0];
        case 'COUNTIF': return (v) => { const k = a[1](v); return a[0](v).filter((x) => eq(x, k)).length; };
        case 'XLOOKUP': return (v) => { const k = a[0](v), at = a[1](v).findIndex((x) => x !== null && eq(x, k)); return at < 0 ? a[3](v) : a[2](v)[at]; };
        default: throw new Error('function not supported: ' + t);
      }
    }
    if (t === 'TRUE' || t === 'FALSE') return () => t === 'TRUE';
    if (/[A-Z]\$?\d/.test(t)) return () => ref(t);
    return (v) => { if (!(t in v)) throw new Error('unknown name: ' + t); return v[t]; };
  };
  const tree = cmp();
  if (i !== tokens.length) throw new Error('formula has text left over at: ' + tokens.slice(i, i + 5).join(''));
  const out = tree({});
  return out === null ? '' : out;
}
