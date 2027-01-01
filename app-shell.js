'use strict';
  const C = window.Core;
  const pad = (n) => String(n).padStart(2, '0');
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // French display: 1 234,56 € (narrow no-break space between thousands, no-break space before the sign); negatives carry a minus sign
  const frNum = (n, dec, max) => n.toLocaleString('en-US', { minimumFractionDigits: dec || 0, maximumFractionDigits: max == null ? (dec || 0) : max });
  // money everywhere: #,###;(#,###);-  (whole euros, negatives in brackets, zero as a dash)
  const eur = (v) => {
    if (v == null || isNaN(v)) return '–';
    const r = Math.round(v); if (r === 0) return '–';
    const s = frNum(Math.abs(r), 0) + ' €';
    return r < 0 ? `(${s})` : s;
  };
  const eurT = (v) => (Math.round(v) === 0 ? '0 €' : eur(v)); // zero as 0 € in sentences; tables keep the dash
  const eurSigned = (v) => (Math.round(v) > 0 ? '+' : '') + eur(v);
  // lists of payments: plain amounts, inflows marked with +
  const eurL = (v, dec) => (v > 0 ? '+' + eur(v, dec) : eur(Math.abs(v), dec));
  const todayISO = () => isoD(new Date());
  const isoD = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
  const pctS = (v) => `${Math.round(v * 100)}%`;
  const pct1 = (v) => (v == null ? '<span class="muted">–</span>' : `${(v * 100).toFixed(1)}%`); // returns and rates
  const tmNum = (v, tot) => (v == null ? '<span class="muted">–</span>' : Math.abs(v) < 0.5 && !tot ? '<span class="muted">–</span>' : eur(v).replace(/[\s\u00a0\u202f]*€/, ''));
  const fmtDate = C.fmtDate;
  const ML = C.monthLabel;
  const uid8 = () => Math.random().toString(36).slice(2, 10);

  // ---------- icons ----------
  const ICON = { filter: 'M4 6h16M7 12h10M10 18h4', paste: 'M9 4H6v17h12V4h-3M9 2.5h6v4H9z',
    doc: 'M7 3h7l5 5v13H7z M14 3v5h5', pen: 'M4 20l4-1 11-11-3-3L5 16z', alert: 'M12 4l9 16H3z M12 10v4 M12 17v.5', check: 'M5 12.5l4.5 4.5L19 7.5',
    tag: 'M3 12V4h8l10 10-8 8z M7.5 7.5h.01', up: 'M4 17l6-6 4 4 6-7 M14 8h6v6', save: 'M12 3v12 M7 10l5 5 5-5 M5 21h14', card: 'M3 6h18v12H3z M3 10h18',
    repeat: 'M17 2l3 3-3 3 M4 11V9a4 4 0 0 1 4-4h12 M7 22l-3-3 3-3 M20 13v2a4 4 0 0 1-4 4H4', big: 'M12 3v18 M16 7.5C15 6 13.6 5.5 12 5.5c-2.2 0-3.8 1.1-3.8 2.8 0 4 7.8 2.3 7.8 6.6 0 1.8-1.7 3.1-4 3.1-1.8 0-3.3-.7-4.2-2',
    person: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M4 21a8 8 0 0 1 16 0', family: 'M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M17 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z M2 20a6 6 0 0 1 12 0 M14.5 20a4 4 0 0 1 7.5 0',
    arrow: 'M4 12h15 M13 6l6 6-6 6',
    info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M12 11v5 M12 7.5v.01',
    overview: 'M4 13h6V4H4z M14 20h6v-9h-6z M4 20h6v-3H4z M14 7h6V4h-6z', months: 'M4 6h16 M4 12h16 M4 18h10', plan: 'M3 16l5-5 4 4 9-9 M3 21h18',
    outlook: 'M5 20V12 M10 20V7 M15 20v-6 M20 20V4', tax: 'M6 3h12v18l-3-2-3 2-3-2-3 2z M9 8h6 M9 12h6 M9 16h3', import: 'M12 4v11 M7 10l5 5 5-5 M4 20h16', setup: 'M4 7h10 M18 7h2 M4 17h4 M12 17h8 M16 4v6 M10 14v6',
    x: 'M6 6l12 12 M18 6L6 18', plus: 'M12 5v14 M5 12h14', cloud: 'M7 18h10a4 4 0 0 0 .5-8A6 6 0 0 0 6 9.5 4.3 4.3 0 0 0 7 18z', device: 'M7 3h10v18H7z M11 18h2',
  };
  const icon = (k, cls) => `<svg class="ic ${cls || ''}" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON[k] || ''}"/></svg>`;
  Object.assign(ICON, {
    now: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M12 7v5l3 2', copy: 'M9 9h11v11H9z M5 15H4V4h11v1',
    report: 'M6 3h9l4 4v14H6z M14 3v5h5 M9 13h6 M9 17h4', cash: 'M3 7h18v10H3z M12 12m-2.5 0a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0-5 0 M6 10v4 M18 10v4',
    worth: 'M4 20h16 M6 20V10 M10 20V6 M14 20v-8 M18 20V4', forecast: 'M3 17l5-6 4 3 8-9 M14 5h6v6', close: 'M5 12.5l4.5 4.5L19 7.5 M4 4h16v16H4z',
    flag: 'M5 21V4 M5 4h11l-2 4 2 4H5', edit: 'M4 20h4L19 9l-4-4L4 16v4 M13.5 6.5l4 4', chevD: 'M6 9l6 6 6-6', chevR: 'M9 6l6 6-6 6', chevL: 'M15 6l-6 6 6 6',
  });
  ICON.assump = ICON.setup; Object.assign(ICON, { cash: 'M4 4v16h16 M8 14l3-3 3 2 4-5', hold: 'M12 3a9 9 0 1 0 9 9 M12 3v9h9 M15 3.5A9 9 0 0 1 20.5 9H15z', setup: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M12 2v3 M12 19v3 M2 12h3 M19 12h3 M4.9 4.9l2.1 2.1 M17 17l2.1 2.1 M4.9 19.1L7 17 M17 7l2.1-2.1' });
  // six pages. Older page names (hashes, links, handlers) still work: they redirect to the page that now holds them, at the section that holds them.
  const VIEWS = [['report', 'Month'], ['time', 'Over time'], ['worth', 'Wealth'], ['forecast', 'Forecast'], ['update', 'Update'], ['setup', 'Settings']];
  const ALIAS = { now: ['report', null], bills: ['report', 'steer'], lines: ['report', 'transactions'], cash: ['time', 'sec-chart'], 'plan-years': ['forecast', 'sec-table'], 'plan-inputs': ['forecast', null], assume: ['forecast', null], close: ['update', null], recon: ['update', 'recon'] };
  const resolveView = (h) => { const k = String(h || '').replace(/^#/, ''); if (k === 'now' || k === 'bills') ui.month = null; /* Today is Month on the current cycle */ if (k === 'assume' || k === 'plan-inputs') ui.fcTab = 'as'; if (VIEWS.some(([v]) => v === k)) return { view: k, sect: null }; return ALIAS[k] ? { view: ALIAS[k][0], sect: ALIAS[k][1] } : null; };

  // ---------- state: S is the saved data, D what the pages read from the engine, ui what is open on the screen ----------
  // S = { accounts, balances, rules, corrections, loans, plan, settings, files, entries } (README, "Saved data")
  const emptyData = () => ({ schemaVersion: 2, accounts: [], balances: [], rules: [], corrections: {}, loans: [], plan: { income: [], costs: [], order: [], inflation: 0.02, marginalRate: 0.3, goals: [] }, settings: { monthStart: 23, usualMonths: 6, categories: [], buckets: {}, closed: {} }, files: {}, entries: {} });
  let S = emptyData(), D = null;
  const ui = { dOpen: {}, view: 'report', month: null, cat: null, bucket: null, q: '', pending: [], csv: null, armed: null, ruleOffer: null, busy: null };

  // ---------- saving: every read and write goes through Store (storage.js) ----------
  // keys: ledger (everything but the two below), file/<id> (one bank file with its lines), entry/<id> (one typed entry), safety/* (copies taken before an import or an update)
  const APP_VERSION = '13.0', SCHEMA = 2, SAFE = 'safety/', BEFORE_IMPORT = SAFE + 'before-import', BEFORE_12 = SAFE + 'before-12';
  let sync = 'starting', loaded = false, timer = 0, writing = false, dirty = false; // nothing is written before the saved data has loaded
  const ONLINE = () => Store.backend !== 'local';
  function setSync(x) { const prev = sync; sync = x; ['sync', 'sync-side'].forEach((id) => { const el = document.getElementById(id); if (el) el.outerHTML = syncPill(id === 'sync-side'); }); if (x !== prev && x === 'error') toast('Last save failed'); }
  function syncPill(side) {
    const here = ONLINE() ? ['good', 'cloud', 'Saved to your account'] : ['good', 'device', 'Saved on this iPad'];
    const map = { starting: ['muted', 'device', 'Opening…'], signin: ['warn', 'cloud', 'Sign in to open your data'], saved: here, saving: ['muted', here[1], 'Saving…'], error: ['bad', 'alert', 'Last save failed'] };
    const [k, ic, t] = map[sync] || here;
    return `<span id="${side ? 'sync-side' : 'sync'}" class="pill pill-${k}${side ? ' side-sync' : ''}" role="status" aria-label="${esc(t)}" title="${esc(t)}">${icon(ic)}<span class="pill-t">${esc(t)}${side ? ` · v${APP_VERSION}` : ''}</span></span>`;
  }
  const mainDoc = (d) => { const { files, entries, ...rest } = d; return rest; };
  const dataRows = (d) => [{ key: 'ledger', value: mainDoc(d) }].concat(Object.values(d.files).map((x) => ({ key: 'file/' + x.id, value: x })), Object.values(d.entries).map((x) => ({ key: 'entry/' + x.id, value: x })));
  function save() { dirty = true; if (!loaded) return; clearTimeout(timer); timer = setTimeout(flush, 400); }
  async function flush() {
    if (writing) { timer = setTimeout(flush, 300); return; } writing = true; dirty = false; setSync('saving');
    try { await Store.set('ledger', mainDoc(S)); setSync('saved'); } catch (e) { dirty = true; setSync('error'); } writing = false;
  }
  async function storeDo(fn) { if (!loaded) return false; setSync('saving'); try { await fn(); setSync('saved'); return true; } catch (e) { console.error(e); setSync('error'); return false; } }
  const putFile = (f) => { S.files[f.id] = f; return storeDo(() => Store.set('file/' + f.id, f)); };
  const dropFile = (id) => { delete S.files[id]; return storeDo(() => Store.remove('file/' + id)); };
  const putEntry = (e) => { S.entries[e.id] = e; return storeDo(() => Store.set('entry/' + e.id, e)); };
  const dropEntry = (id) => { delete S.entries[id]; return storeDo(() => Store.remove('entry/' + id)); };
  // a change with its undo: the saved data as it was, bank files and typed entries aside
  function snap() { const copy = JSON.stringify(mainDoc(S)); return () => { S = { ...JSON.parse(copy), files: S.files, entries: S.entries }; save(); changed(); toast('Restored'); }; }
  // data saved by an earlier version is read once by convert.js, which nothing else needs
  let convertJs = null; const oldFormat = (v) => (convertJs = convertJs || new Promise((ok, no) => { const el = document.createElement('script'); el.src = 'convert.js?v=' + APP_VERSION; el.onload = ok; el.onerror = () => { convertJs = null; no(new Error('convert.js did not load')); }; document.head.appendChild(el); })).then(() => window.Convert.fromOld(v));
  async function loadAll() {
    const rows = await Store.list(''), kv = Object.fromEntries(rows.map((r) => [r.key, r.value])); ui.undo = (kv[BEFORE_IMPORT] || {}).at || null; ui.before12 = !!kv[BEFORE_12];
    const under = (p) => Object.fromEntries(rows.filter((r) => r.key.startsWith(p) && r.value).map((r) => [r.key.slice(p.length), r.value]));
    if (kv.ledger) S = { ...emptyData(), ...kv.ledger, files: under('file/'), entries: under('entry/') };
    else if (kv.model) {
      const old = { app: 'ledger', schemaVersion: 1, exportedAt: new Date().toISOString(), model: kv.model, rules: kv.rules, overrides: kv.overrides, snapshots: kv.snapshots, tax: kv.tax, stmts: under('stmts/'), live: under('live/') };
      const { data } = await oldFormat(old); await Store.set(BEFORE_12, old); await Store.replaceAll(dataRows(data), SAFE); S = data; ui.before12 = true;
    } else S = emptyData();
    loaded = true;
  }
  async function connect() {
    let r; try { r = await Store.init(); } catch (e) { r = { error: e && e.message }; }
    if (r && r.signIn) { ui.signIn = r.signIn; setSync('signin'); render(); return; }
    if (!r || !r.ok) { setSync('error'); render(); return; }
    try { await loadAll(); } catch (e) { console.error(e); setSync('error'); render(); return; }
    setSync('saved'); changed();
  }
  // ONLINE only: coming back to the app reloads what another device saved, unless a change here is still waiting
  document.addEventListener('visibilitychange', async () => {
    if (!ONLINE() || !loaded || document.visibilityState !== 'visible' || dirty || writing) return;
    const before = JSON.stringify(S); try { await loadAll(); } catch (e) { return; } if (JSON.stringify(S) !== before) changed();
  });

  // every figure the pages show comes from the engine (book.js)
  function derive() {
    resetBook(); const B = book(), today = B.today, key = B.now, r = B.range(key), total = daysBetween(r.from, r.to) + 1; const txs = bookLines();
    D = { today, txs, keys: [...new Set(txs.map((t) => t.month))].sort(), complete: B.complete, lastKey: B.complete[B.complete.length - 1] || key, nw: B.netWorth(today), now: { key, r, total, day: Math.min(total, Math.max(1, daysBetween(r.from, today) + 1)) } };
  }
  function changed() { D = null; render(); }

  // ---------- charts ----------
  function niceTicks(min, max, n) {
    if (max === min) max = min + 1;
    const raw = (max - min) / (n || 4); const mag = Math.pow(10, Math.floor(Math.log10(raw)));
    const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((st) => st >= raw) || 10 * mag;
    const lo = Math.floor(min / step) * step, hi = Math.ceil(max / step) * step; const t = [];
    for (let v = lo; v <= hi + step / 2; v += step) t.push(Math.round(v * 100) / 100);
    return t;
  }

  // the chart kit: every graph is drawn with these, and every size comes from theme.css (--ch-…), one unit = one pixel
  const chSizes = {}, ch = (n) => (n in chSizes ? chSizes[n] : (chSizes[n] = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ch-' + n)) || 0));
  const px = (el, k) => parseFloat(getComputedStyle(el)[k]) || 0;
  // the width a graph gets: a card, the graph side of a card, or half a card
  function chW(part) { const t = (n) => parseFloat(getComputedStyle(document.documentElement).getPropertyValue(n)) || 0, m = document.querySelector('.main'), w = Math.min(m && m.clientWidth ? m.clientWidth - px(m, 'paddingLeft') - px(m, 'paddingRight') : t('--content-w'), t('--content-w')) - 2 * t('--sp-4') - 2 * t('--bw'); return Math.round((window.innerWidth <= 700 && part !== 'quarter') || part === 'card' ? w : part === 'side' ? (window.matchMedia('(max-width: 1023px)').matches ? w : (w + 2 * t('--sp-4') + 2 * t('--bw') - t('--sp-4')) / 3 - 2 * t('--sp-4') - 2 * t('--bw')) : part === 'quarter' ? (window.innerWidth <= 700 ? (w - t('--sp-5')) / 2 : (w - 3 * t('--sp-6')) / 4) : part === 'half' ? (w - t('--sp-5')) / 2 : w * ch('share') / 100); }
  const chH = (levels) => (window.innerWidth > 700 ? ch('h') : ch('h-phone') + (levels ? ch('h-sub') : 0)); // on a phone a second level adds its height
  const chSvg = (W, H, g, label) => `<svg class="chart" viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="${esc(label)}">${g}</svg>`;
  const chRule = (x1, x2, y1, y2, cls) => `<line class="${cls}" x1="${x1.toFixed(1)}" x2="${x2.toFixed(1)}" y1="${y1.toFixed(1)}" y2="${y2.toFixed(1)}"/>`;
  const chAxis = (low, top, y, W, n, f) => niceTicks(low, top, n).filter((t) => t <= top && t >= low).map((t) => chRule(ch('left'), W, y(t), y(t), t ? 'grid' : 'base') + svgT(ch('left') - 10, y(t) + 4, (f || frNum)(t), 'axis', 'end')).join('');
  const chBarW = (slot) => Math.min(ch('bar'), slot * ch('fill'));
  // a bar from one value to another; the end away from zero is round
  function chBar(cx, w, y0, y1, c, flat) { const up = y1 < y0, h = Math.abs(y1 - y0), r = flat ? 0 : Math.min(ch('r'), h, w / 2), d = up ? -1 : 1; return h < 0.5 ? '' : `<path d="M${(cx - w / 2).toFixed(1)},${y0.toFixed(1)}v${(d * (h - r)).toFixed(1)}q0,${d * r} ${r},${d * r}h${(w - 2 * r).toFixed(1)}q${r},0 ${r},${-d * r}v${(-d * (h - r)).toFixed(1)}z" fill="${c}"/>`; }
  // faded bars stand on the card colour, so the grid never shows through them
  const chFade = (q, cls) => (cls && q ? q.replace(/fill="[^"]*"/g, 'fill="var(--card)"') + `<g class="${cls}">${q}</g>` : q);
  const chDot = (x, y, cls) => `<circle class="ch-dot ${cls || ''}" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${ch('dot')}"/>`;
  const chPath = (l) => 'M' + l.map(([a, b]) => `${a.toFixed(1)},${b.toFixed(1)}`).join('L');
  // the key of a graph: the same swatch as the rows. [[colour, name, kind]], kind = '' | 'line' | 'dash'
  const chKey = (l) => `<div class="ch-key">${l.map(([c, n, k]) => `<span><i class="sw ${k || ''}" style="--c:${c}"></i>${n}</span>`).join('')}</div>`;

  // ---------- shell ----------
  // ---------- shared visuals: bar row, change, line chart, day strip, allocation bar ----------
  // Money figures use the shared formatter; green and red appear only on the change figures, never on bars.
  const svgT = (x, y, txt, cls, anchor) => `<text class="${cls || 'axis'}" x="${x.toFixed(1)}" y="${y.toFixed(1)}"${anchor ? ` text-anchor="${anchor}"` : ''}>${esc(txt)}</text>`;
  // the change against a reference: arrow, sign and amount; cost = true means more is worse
  function changeH(d, cost, pct) {
    if (d == null || isNaN(d) || (pct == null && Math.abs(d) < 0.5)) return '<span class="br-c muted num">–</span>';
    const up = d > 0; const bad = cost === false ? !up : up; const txt = pct != null && isFinite(pct) ? Math.round(Math.abs(pct) * 100) + '%' : eur(Math.abs(d));
    return `<span class="br-c num ${bad ? 'neg' : 'pos'}"><span aria-hidden="true">${up ? '▲' : '▼'}</span> ${up ? '+' : '−'}${txt}</span>`;
  }
  // one row style everywhere: label, amount, bar, tick at the usual amount, change, optional detail
  function barRow(o) {
    const mx = Math.max(1, o.max || Math.max(o.value || 0, o.usual || 0)); const w = Math.max(0, Math.min(100, (o.value || 0) / mx * 100)); const t = o.usual != null ? Math.max(0, Math.min(100, o.usual / mx * 100)) : null;
    const d = o.usual != null ? (o.value || 0) - o.usual : null;
    const inner = `<span class="br-l">${o.label}</span><span class="br-v num">${o.fmt ? o.fmt(o.value) : eur(o.value)}</span><span class="br-bar" aria-hidden="true"><i style="width:${w.toFixed(1)}%"></i>${t != null ? `<u style="left:${t.toFixed(1)}%"></u>` : ''}</span>${o.right != null ? o.right : changeH(d, o.cost, o.pct && o.usual ? d / o.usual : null)}`;
        return `<li class="br">${o.attrs ? `<button type="button" class="br-b" ${o.attrs}>${inner}</button>` : `<div class="br-b">${inner}</div>`}${(() => { const dt = [o.usual != null && o.ulabel !== '' ? (o.ulabel || 'Usual') + ' ' + eur(o.usual) : '', o.detail].filter(Boolean).join(' · '); return dt ? `<div class="br-d">${dt}</div>` : ''; })()}</li>`;
  }
  // the days of a month: one bar per day
  function dayChart(o) {
    const W = chW('card'), L = ch('left'), n = o.vals.length, slot = (W - L) / n, bw = chBarW(slot), cx = (i) => L + slot * (i + 0.5), T = ch('top'), days = (y) => [0, 7, 14, 21, n - 1].map((i) => svgT(cx(i), y, String(+C.dayAdd(o.start, i).slice(8)), 'axis', 'middle')).join('');
    const H = 148, z = H - ch('foot'), mx = Math.max(1, ...o.vals), y = (v) => z - (z - T) * v / mx, max = (i) => o.vals[i] >= Math.max(o.vals[i - 1] || 0, o.vals[i + 1] || 0);
    const top3 = o.vals.map((v, i) => [v, i]).sort((a, b) => b[0] - a[0]).filter(([v, i]) => v > 0 && max(i)).map((p) => p[1]).reduce((l, i) => (l.length < 3 && l.every((q) => Math.abs(q - i) * slot >= 44) ? l.concat(i) : l), []);
    const both = o.vals.some((v, i) => v > 0 && !o.away.has(i)) && o.vals.some((v, i) => v > 0 && o.away.has(i)); return (both ? chKey([['var(--ch-main)', 'At home'], ['var(--ch-in)', 'Away']]) : '') + chSvg(W, H, chAxis(0, mx, y, W, 2) + o.vals.map((v, i) => (v > 0 ? chBar(cx(i), bw, z, Math.min(y(v), z - 1.5), o.away.has(i) ? 'var(--ch-in)' : 'var(--ch-main)') : '') + (top3.includes(i) ? svgT(cx(i), y(v) - 6, frNum(Math.round(v)), 'cap', 'middle') : '')).join('') + days(H - 6), o.aria);
  }
  // a card of second rank: folded, with its figure in sight
  const foldCard = (k, title, figure, note, body) => `<section class="card"><details data-k="${k}"${ui.dOpen[k] ? ' open' : ''}><summary><h2 class="inl">${title}</h2><span class="muted sm"><b class="ink">${figure}</b> ${note}</span></summary>${body}</details></section>`;

  // ---------- the chart card of Over time, Wealth and Forecast: one line opened into its parts ----------
  // a line is an id: in.*, cost.*, cat:<category>, left, leftx (left over without bonus), m:<metric>; or a balance: wealth, g:<group>, a:<account>
  // a column is a month ('2026-12') or, on Forecast, a year of the plan ('y2027'), shown as a month on average; what is not final is faded: the open month, an estimated balance, the plan
  const OC_COUNT = ['cushion', 'awayDays', 'groceryTrips', 'eatingTimes'];
  // parts: blue for the everyday groups, grey for what comes and goes (family, trips, tax)
  const OC_PART = ['var(--s5)', 'var(--t2)', 'var(--s2)', 'var(--n1)', 'var(--n2)', 'var(--n3)'];
  // each page keeps its own line, months and chosen column
  const ocS = () => { const all = ui.ocV || (ui.ocV = {}); return all[ui.view] || (all[ui.view] = { id: ui.view === 'time' ? 'cost.total' : 'wealth', n: 12, at: null }); };
  const ocId = () => ocS().id, ocN = () => ocS().n, ocShow = (id) => { ocS().id = id; ui.ocMenu = null; };
  const ocStock = (id) => id === 'wealth' || /^[ga]:/.test(id), ocYear = (k) => k[0] === 'y', ocFy = (k) => ocYear(k) || (ui.view === 'forecast' && ocStock(ocId())), ocLab = (k) => (ocYear(k) ? fcYear(k).code : ocFy(k) ? yearCode(fyOf(k), 'A') : ML(k)); // on Forecast a balance reads year by year
  const ocName = (id) => ({ left: 'Left over', leftx: 'Left over without bonus', 'in.total': 'Money in', 'in.pay': 'Net pay', 'in.bonus': 'Bonus', 'in.other': 'Other income', 'cost.total': 'Costs', rest: 'Other', wealth: 'Net worth' }[id] || (id.startsWith('g:') ? GRP.find((g) => g[0] === id.slice(2))[1] : id.startsWith('a:') ? accName(id.slice(2)) : id.startsWith('cat:') ? id.slice(4) : id.startsWith('m:') ? OT_METRICS.find((m) => m[1] === id.slice(2))[0] : (C.BUCKET6.find(([b]) => b === id.slice(5)) || [id, id])[1]));
  const ocGrp = (id) => (id[0] === 'g' ? id.slice(2) : grpOf(acc(id.slice(2)))); // the group a balance belongs to
  const ocUp = (id) => (id.startsWith('g:') ? 'wealth' : id.startsWith('a:') ? 'g:' + grpOf(acc(id.slice(2))) : id.startsWith('cat:') ? 'cost.' + C.bucket6Of(id.slice(4)) : /^cost\.(?!total)/.test(id) ? 'cost.total' : /^in\.(?!total)/.test(id) ? 'in.total' : null);
  const ocUnit = (id) => (ocStock(id) ? 'balance' : id === 'm:rate' ? '%' : OC_COUNT.includes(id.slice(2)) ? 'n' : '€');
  const ocFmt = (id) => ({ '%': pctS, n: (v) => String(Math.round(v * 10) / 10), '€': eur, balance: eur }[ocUnit(id)]);
  // one line of a month or of a period, as the engine gives it; a year of the plan is divided by its twelve months
  const ocGet = (p, id) => (id === 'leftx' ? p.regular : id.startsWith('cat:') ? p.cats[id.slice(4)] || 0 : id.startsWith('m:') ? p.metrics[id.slice(2)] : otGet(p, id) || 0);
  const ocWorth = (k, id) => { const b = worthOf(k); return id === 'wealth' ? b.total : id[0] === 'g' ? groupSums(b)[id.slice(2)] || 0 : k[0] === 'y' && acc(id.slice(2)).type === 'cash' ? null : b[id.slice(2)] || 0; };
  const ocVal = (k, id) => (ocStock(id) ? ocWorth(k, id) : ocYear(k) ? ocGet(fcYear(k).fig, id) / 12 : ocGet(pl(k), id));
  function ocParts(id, ks) {
    if (id === 'wealth') return GRP.map(([g]) => 'g:' + g).filter((g) => ks.some((k) => Math.abs(ocVal(k, g)) >= 0.5)); if (id === 'g:cur' && ui.view === 'forecast') return []; if (id.startsWith('g:')) return byType().filter((a) => grpOf(a) === id.slice(2)).map((a) => 'a:' + a.id).filter((a) => ks.some((k) => Math.abs(ocVal(k, a) || 0) >= 0.5)); if (ui.view === 'forecast' && id !== 'cost.total' && id !== 'in.total') return [];
    if (id === 'cost.total') return C.BUCKET6.map(([b]) => 'cost.' + b); if (id === 'in.total') return ['in.pay', 'in.bonus', 'in.other']; if (!id.startsWith('cost.')) return [];
    const all = book().period(ks).cats, sum = (c) => all[c], l = Object.keys(all).filter((c) => C.bucket6Of(c) === id.slice(5) && sum(c) >= 1).sort((x, y) => sum(y) - sum(x)).map((c) => 'cat:' + c);
    return l.length > 6 ? l.slice(0, 5).concat('rest') : l;
  }
  // src = a column, or the closed months for their average (a balance has no average: today's stands in)
  const ocOf = (src, id) => (Array.isArray(src) ? ocMean(id, src) : ocVal(src, id)), ocPart = (src, id, parts, x) => (x === 'rest' ? ocOf(src, id) - C.sum(parts, (q) => (q === 'rest' ? 0 : ocOf(src, q))) : ocOf(src, x));
  const ocPartCol = (parts, p) => (p.startsWith('g:') ? GRP.find((g) => 'g:' + g[0] === p)[2] : OC_PART[parts.indexOf(p) % OC_PART.length]);
  // def = the column whose values show when none is chosen: today for a balance, the first year of the plan for a cost or an income, the last one for wealth
  function ocData(id) {
    const fc = ui.view === 'forecast', stock = ocStock(id), closed = fc && stock ? otClosed().filter((k) => k.slice(5) === '10') : otClosed().slice(ocN() ? -ocN() : 0), plan = fc ? fcRun().years.map((y) => 'y' + y.year) : [], ks = (fc && closed.length ? closed : closed.concat(D.now.key)).concat(plan), parts = ocParts(id, ks);
    if (stock && !fc && parts.length < 2 && id !== 'wealth') { const z = ks.findIndex((k) => Math.abs(ocVal(k, id)) >= 0.5); if (z > 1) ks.splice(0, Math.min(z - 1, ks.length - 6)); } // a young account starts where it starts
    return { closed, stock, ks, parts: parts.length > 1 ? parts : [], at: ks.includes(ocS().at) ? ocS().at : null, def: fc ? plan[stock ? plan.length - 1 : 0] : stock ? D.now.key : null };
  }
  function ocMean(id, closed) { if (ocStock(id)) return ocVal(D.now.key, id); const p = book().period(closed, true); return p && ocGet(p, id); }
  function ocChart(id, d, o = {}) {
    const { closed, stock, ks, parts, at } = d, W = chW(), fl = o.flow, H = chH(fl) - (o.key ? ch('key') : 0), L = ch('left'), T = o.key ? 8 : ch('top'), B = ch('foot') + (ks.some((k) => !ocFy(k)) ? ch('line-h') : 0), slot = (W - L) / ks.length, bw = chBarW(slot), f = ocFmt(id), money = ['€', 'balance'].includes(ocUnit(id)), soft = (k) => ocYear(k) || k === D.now.key || (stock && worthEst(k)), cut = ks.findIndex(ocYear);
    const vals = ks.map((k) => ocVal(k, id)), all = vals.filter((v) => v != null), ins = fl ? fl.ms.map((m) => m.in) : [], outs = fl ? fl.ms.map((m) => m.out) : [], top = Math.max(1e-6, ...all), low = Math.min(0, ...all) * 1.08, z2 = H - B - (fl ? ch('h-sub') : 0), y = (v) => T + (z2 - T) * (top - v) / (top - low), cx = (i) => L + slot * (i + 0.5);
    let g = chAxis(low, top, y, W, 4, money ? frNum : f);
    const st = slot < 24 ? (cut > 0 ? 4 : 2) : slot < 32 ? 2 : 1; ks.forEach((k, i) => { const l = ocLab(k), on = k === at, shown = at && st > 1 ? on || (i % st === 0 && Math.abs(ks.indexOf(at) - i) > 1) : (ocYear(k) ? ks.length - 1 - i : cut > 0 && cut - i < st ? 1 : i) % st === 0; if (shown) g += svgT(cx(i), H - B + 18, ocFy(k) ? l.slice(0, 4) : l.slice(0, 3), on ? 'cap' : 'axis', 'middle'); if (!ocFy(k) && (i === 0 || (l.startsWith('Jan') && i > 1 && shown))) g += svgT(Math.min(cx(i), W - 14), H - B + 18 + ch('line-h'), '20' + l.slice(-2), 'axis', 'middle'); });
    // money in and out: a second level under the balance, in the same columns
    if (fl) {
      const hi = Math.max(1, fl.line || 0, ...ins), lo = Math.min(0, ...outs), a = z2 + 16, yf = (v) => a + (H - B - a) * (hi - v) / (hi - lo), tk = niceTicks(0, hi, 2).filter((t) => t <= hi).pop();
      g += [tk, 0].map((t) => chRule(L, W, yf(t), yf(t), t ? 'grid' : 'base') + svgT(L - 10, yf(t) + 4, frNum(t), 'axis', 'end')).join('');
      fl.ms.forEach((m) => { const i = ks.indexOf(m.k), b = (v, c) => (Math.abs(v) < 0.5 ? '' : chBar(cx(i), bw, yf(0), v > 0 ? Math.min(yf(v), yf(0) - 1) : Math.max(yf(v), yf(0) + 1), c)); if (i >= 0) g += chFade(b(m.in, 'var(--ch-in)') + b(m.out, 'var(--ch-out)'), at ? (m.k === at ? '' : 'ch-off') : m.k === D.now.key ? 'ch-soft' : ''); });
      if (fl.line) g += chRule(L, W, yf(fl.line), yf(fl.line), 'ch-dash');
    }
    ks.forEach((k, i) => {
      const v = vals[i], x = cx(i); if (!v) return; let q = '';
      if (v < 0) q = chBar(x, bw, y(0), y(v), 'var(--s3)');
      else { const z = (o.split ? o.split(k) : parts.length ? parts.map((p) => [Math.max(0, ocPart(k, id, parts, p) || 0), ocPartCol(parts, p)]) : [[v, stock && id !== 'wealth' ? GRP.find((q) => q[0] === ocGrp(id))[2] : 'var(--ch-main)']]).filter(([n]) => n > 0), sc = v / C.sum(z, ([n]) => n); let a0 = 0; const last = z.map(([n]) => y(0) - y(n * sc) > (o.split ? 0.5 : 3)).lastIndexOf(true); z.forEach(([n, c], j) => { const y1 = y(a0 + n * sc), h = y(a0) - y1 - (j && !o.split ? ch('gap') : 0); a0 += n * sc; if (h > 0.5 && j <= last) q += chBar(x, bw, y1 + h, y1, c, j < last); }); }
      g += chFade(q, at ? (k === at ? '' : 'ch-off') : soft(k) ? 'ch-soft' : '');
    });
    if (cut > 0) g += `<line class="today" x1="${(L + slot * cut).toFixed(1)}" x2="${(L + slot * cut).toFixed(1)}" y1="${T}" y2="${H - B}"/>`;
    if (!stock) { const m = ocMean(id, closed); if (m != null) g += `<line class="ch-dash" x1="${L}" x2="${W}" y1="${y(m)}" y2="${y(m)}"/>`; }
    if (o.pace) { const ds = ks.map((k) => Date.parse(book().range(ocYear(k) ? k.slice(1) + '-10' : k).to)), xAt = (t) => { const i = Math.min(ds.length - 2, Math.max(0, ds.findIndex((q) => q >= t) - 1)); return cx(i + (t - ds[i]) / (ds[i + 1] - ds[i])); }, P = o.pace; g += `<line class="ch-dash" x1="${xAt(Date.parse(P.from))}" x2="${cx(ks.length - 1)}" y1="${y(P.start)}" y2="${y(P.at)}"/>`; goalStatus().filter((q) => !q.accounts && q.date && !q.reached).forEach((q) => { const a = xAt(Date.parse(q.date)); g += chDot(a, y(q.target)) + svgT(a - 2, y(q.target) - 10, frNum(q.target), 'cap', 'end'); }); }
    g += ks.map((k, i) => `<rect class="oc-hit" data-ot="oc-at" data-v="${k}" x="${(cx(i) - slot / 2).toFixed(1)}" y="0" width="${slot.toFixed(1)}" height="${H}"/>`).join('');
    return chSvg(W, H, g, `${ocName(id)}: ${ks.map((k, i) => `${ocLab(k)} ${vals[i] == null ? 'none' : f(vals[i])}`).join(', ')}`);
  }
  function ocMenu(cur) {
    const cats = [...new Set(otClosed().concat(D.now.key).flatMap((k) => Object.entries(pl(k).cats).filter(([, v]) => Math.abs(v) >= 0.5).map(([c]) => c)))].sort((a, b) => a.localeCompare(b));
    const opt = (id, sub) => { const on = id === cur; return `<button type="button" role="option" aria-selected="${on}" class="oc-o${sub ? ' sub' : ''}${on ? ' on' : ''}" data-ot="oc-only" data-v="${esc(id)}"><span>${esc(ocName(id))}</span>${on ? icon('check', 'sm') : ''}</button>`; }, grp = (l, items) => (items.join('') ? `<div class="oc-gr"><div class="oc-gt">${l}</div>${items.join('')}</div>` : '');
    const accs = GRP.flatMap(([g]) => [opt('g:' + g), ...byType().filter((x) => grpOf(x) === g && !(ui.view === 'forecast' && x.type === 'cash') && otClosed().concat(D.now.key).some((k) => Math.abs(ocVal(k, 'a:' + x.id)) >= 0.5)).map((x) => opt('a:' + x.id, 1))]), fc = ui.view === 'forecast';
    const worth = ui.view === 'time' ? '' : grp('Wealth', [opt('wealth'), ...accs]), flows = ui.view === 'worth' ? '' : `${grp('Result', (fc ? ['left'] : ['left', 'leftx', 'm:rate']).map((x) => opt(x)))}${grp('Money in', ['in.total', 'in.pay', 'in.bonus', 'in.other'].map((x) => opt(x)))}${grp('Costs', [opt('cost.total'), ...C.BUCKET6.flatMap(([b]) => [opt('cost.' + b), ...(fc ? [] : cats.filter((c) => C.bucket6Of(c) === b).map((c) => opt('cat:' + c, 1)))])])}${fc ? '' : grp('Habits', OT_METRICS.filter((m) => m[1] !== 'rate').map((m) => opt('m:' + m[1])))}`;
    return `<div class="oc-menu" role="listbox" aria-label="Show">${worth}${flows}</div>`;
  }
  // ---------- what matters for each kind of money, and the drawing that answers it ----------
  // a balance day by day: how close to zero it gets
  function dayLine(Y) {
    const W = chW(), H = chH(), L = ch('left'), T = ch('top'), B = ch('foot'), P = Y.days, n = P.length - 1, hi = Math.max(1, Y.high.amount), lo = Math.min(0, Y.low.amount * 1.3), y = (v) => T + (H - T - B) * (hi - v) / (hi - lo), x = (i) => L + (W - L - ch('dot')) * i / n, l = P.map((p, i) => [x(i), y(p.amount)]), at = (p) => P.findIndex((q) => q.date === p.date), hx = x(at(Y.high));
    const months = P.map((p, i) => [p.date, i]).filter(([d, i]) => d.slice(8) === '01' && x(i) < W - 12), every = Math.ceil(30 * months.length / (W - L));
    return chSvg(W, H, chAxis(lo, hi, y, W, 4) + `<path class="ch-zone" d="${chPath(l.concat([[x(n), y(0)], [x(0), y(0)]]))}Z"/><path class="ln" d="${chPath(l)}"/>` + chDot(hx, y(Y.high.amount)) + chDot(x(at(Y.low)), y(Y.low.amount), Y.low.amount < 0 ? 'over' : '') + svgT(Math.min(W - 24, Math.max(L + 24, hx)), y(Y.high.amount) - 10, frNum(Math.round(Y.high.amount)), 'cap', 'middle') + months.map(([d, i], q) => (q % every ? '' : svgT(x(i), H - 6, ML(d.slice(0, 7)).slice(0, 3), 'axis', 'middle'))).join(''), `Balance day by day, from ${eurT(Y.low.amount)} to ${eurT(Y.high.amount)}`);
  }
  // the money that is open, as the engine gives it. Wealth is the past, by month; Forecast is the plan, by year: { rows, main, split, flow, key }. A row's dot is its colour in the graph; the key names the other colours
  function insight(id, d) {
    if (id === 'wealth') return null; const B = book(), g = ocGrp(id), all = S.accounts.filter((a) => (id[0] === 'a' ? a.id === id.slice(2) : grpOf(a) === g)), as = all.filter((a) => a.type !== 'deposit'), many = d.parts.length > 0; if (!as.length) return null;
    const IN = 'var(--ch-in)', F = fcRun(), ids = all.map((a) => a.id), rows = [...new Set(as.map(rowOf))], plan = Engine.planOf(S.plan, as.map((a) => a.id)), at = d.at || d.def, months = d.ks.filter((k) => !ocYear(k)), pick = (l) => l.find((x) => x.k === at), split = (l, a, b) => (k) => { const x = l.find((y) => y.k === k); return [[Math.max(0, Math.min(x[a], x.value)), IN], [Math.max(0, x[b]), 'var(--ch-main)']]; };
    if (ui.view === 'worth') {
      const Y = B.overTime(ids, months); if (g === 'cur') return { plain: 1, main: dayLine(Y), rows: many ? null : [[`Highest, ${fmtDate(Y.high.date)}`, eur(Y.high.amount)], ['Average', eur(Y.mean)], [`Lowest, ${fmtDate(Y.low.date)}`, eur(Y.low.amount)], ['Days below zero', Y.below]] };
      const last = F.years[F.years.length - 1], flow = { ms: Y.months, line: plan.month }, key = (l) => l.concat(Y.out <= -0.5 ? [['var(--ch-out)', 'Taken out']] : [], plan.month ? [['var(--ink-2)', `Plan ${eur(plan.month)}`, 'dash']] : []); if (many) return { flow, key: key([[IN, 'Paid in']]) }; const end = [`Plan, ${ML(last.year + '-10', true)}`, eur(ocVal('y' + last.year, id)), '', id];
      if (g === 'sav') { const x = B.savings(as[0].id, at === D.now.key ? D.today : B.range(at).to); return { flow, key: key([[GRP.find((q) => q[0] === g)[2], 'Balance'], [IN, 'Paid in']]), rows: [...(x.room == null ? [] : [['Room left', eur(x.room)]]), ['Return', pct1(x.rate)], ['Earns a year', eur(x.year)], end] }; }
      const l = B.invested(ids, months), x = pick(l); return { flow, key: key([]), split: split(l, 'paid', 'gain'), rows: [['Paid in', eur(x.paid), IN], ['Gain', eur(x.gain), 'var(--ch-main)'], ['Return so far', x.rate == null ? '–' : pct1(x.rate)], ['Return planned', pct1(as[0].return || 0)], end] };
    }
    if (many) return null; if (g === 'cur') { const l = d.ks.map((k) => { const v = ocVal(k, id); return { k, value: v, ...Engine.keptOf(v, plan.keep) }; }), x = pick(l); return { split: split(l, 'kept', 'extra'), rows: [['Kept on purpose', eur(x.kept), IN], ['Extra', eur(x.extra), 'var(--ch-main)']] }; }
    const l = B.invested(ids, months).concat(Engine.investedPlan(F.years, rows, B.invested(ids, [F.startKey])[0].gain).map((y) => ({ ...y, k: 'y' + y.year }))), x = pick(l); return { split: split(l, 'paid', 'gain'), rows: [['Paid in', eur(x.paid), IN], ['Gain', eur(x.gain), 'var(--ch-main)'], ['Return planned', pct1(as[0].return || 0)]] };
  }
  function ocCard() {
    const id = ocId(), d = ocData(id), { closed, stock, parts } = d, at = d.at || d.def, f = ocFmt(id), up = ocUp(id), fc = ui.view === 'forecast', fy = fc && stock, when = !at ? 'monthly average' : at === D.now.key && stock ? 'today' : ocYear(at) ? ocLab(at) + (stock ? '' : ', a month') : ML(at), show = (v) => (v == null || Math.abs(v) < 0.005 ? '–' : f(v));
    const IN = (stock && insight(id, d)) || {}, P = fy && id === 'wealth' ? book().pace(book().range(d.ks[d.ks.length - 1].slice(1) + '-10').to) : null, dot = (c, k) => `<i class="sw ${k || ''}" style="--c:${c}"></i>`, line = (l, v, mid, pre, ot) => { const t = `${pre || ''}<span>${l}</span>${mid || ''}<b>${v}</b>`; return ot ? `<button type="button" class="oc-p go${ot[1] === at ? ' on' : ''}" data-ot="${ot[0]}" data-v="${esc(ot[1])}">${t}</button>` : `<div class="oc-p">${t}</div>`; };
    const head = `<div class="oc-h"><div class="oc-c oc-pop">${up ? `<button type="button" class="oc-up" data-ot="oc-only" data-v="${esc(up)}" aria-label="Back to ${esc(ocName(up))}"><i></i></button>` : ''}<button type="button" class="oc-t" data-ot="oc-menu" aria-haspopup="listbox" aria-expanded="${!!ui.ocMenu}"><h2>${esc(ocName(id))}</h2><i></i></button>${ui.ocMenu ? ocMenu(id) : ''}</div><div class="oc-r">${fy ? '' : otSeg('oc-n', ocN(), [[6, '6M'], [12, '12M'], [0, 'All']])}</div></div>`;
    const v = at ? ocVal(at, id) : ocMean(id, closed), diff = at && v != null && closed.length ? v - ocMean(id, closed) : null, seen = ui.view === 'worth' && id[0] === 'a' && at === D.now.key && book().balance(id.slice(2), D.today).confirmed;
    const big = `<div class="oc-v"><div class="sb-v stg-v">${v == null ? '–' : f(v)}</div><div class="oc-w">${at ? `<span>${when}${seen ? ` · checked ${fmtDate(seen)}` : ''}</span>${diff ? `<b>${diff > 0 ? '+' : '−'}${f(Math.abs(diff))}</b><span>vs ${stock ? 'today' : 'average'}</span>` : ''}` : `<i></i><span>${when}</span>`}</div></div>`;
    const ext = parts.length ? [] : closed.filter((k) => ocVal(k, id) != null), by = (sg) => ext.reduce((m, k) => (sg * (ocVal(k, id) - ocVal(m, id)) > 0 ? k : m), ext[0]);
    const rows = IN.rows ? IN.rows.map(([l, x, c, to]) => line(l, x, '', c ? dot(c) : '', to ? ['oc-plan', to] : null)) : parts.length ? parts.map((p) => { const n = ocPart(at || closed, id, parts, p); return line(esc(ocName(p)), show(n), stock && v ? `<em class="pc num">${pctS(n / v)}</em>` : '', IN.plain ? '' : dot(ocPartCol(parts, p)), p === 'rest' ? null : ['oc-only', p]); })
      : fy ? d.ks.filter(ocYear).map((k) => line(ocLab(k), show(ocVal(k, id)), '', '', ['oc-at', k])) : ext.length ? [['Highest', by(1)], ['Lowest', by(-1)], ['Latest', ext[ext.length - 1]]].map(([l, k]) => line(l, show(ocVal(k, id)), `<em>${ML(k)}</em>`, '', ['oc-at', k])) : [];
    if (P) rows.push(line('Your pace, 12 months', f(P.at), '', dot('var(--ink-2)', 'dash')));
    const key = IN.key && IN.key.length ? chKey(IN.key) : ''; return `<section class="card oc" id="sec-chart">${head}<div class="oc-g">${big}<div class="oc-ch">${IN.main || key + ocChart(id, d, { flow: IN.flow, split: IN.split, key, pace: P })}</div><div class="oc-l">${rows.join('')}</div></div></section>`;
  }
  const otSeg = (a, cur, opts) => `<div class="seg-ctl" role="group">${opts.map(([v, l]) => `<button type="button" class="${String(cur) === String(v) ? 'on' : ''}" data-ot="${a}" data-v="${v}" aria-pressed="${String(cur) === String(v)}">${l}</button>`).join('')}</div>`;
  const NAVL = Object.fromEntries(VIEWS), GICON = { time: 'forecast', forecast: 'flag', update: 'close' };
  const runAfter = () => { if (after[ui.view]) after[ui.view](); };
  const closeBadge = () => { const c = D && loaded && S.accounts.length && closeInfo(lastMonth()); return !c ? '' : c.closed ? `<span class="tab-b ok-b">${icon('check', 'sm')}</span>` : `<span class="tab-b">${c.left}</span>`; };
  // Settings is not a daily page: a gear beside the tabs, the last line of the sidebar
  const navHtml = (cls, set) => VIEWS.filter(([k]) => (k === 'setup') === !!set).map(([k, l]) => { const on = k === ui.view; return `<a href="#${k}" class="${cls} ${on ? 'on' : ''}" ${on ? 'aria-current="page"' : ''}>${icon(GICON[k] || k)}<span>${l}</span>${k === 'update' ? closeBadge() : ''}</a>`; }).join('');
  function navRefresh() { [['tabs', 'tab'], ['side-nav', 'nav-i'], ['gear', 'gear', 1], ['side-set', 'nav-i', 1]].forEach(([id, cls, set]) => { const el = document.getElementById(id); if (el) el.innerHTML = navHtml(cls, set); }); }
  // one component for empty, loading and error states
  function stateHtml(kind, title, text, act) {
    return `<section class="card empty ${kind}" role="${kind === 'err' ? 'alert' : 'status'}">${kind === 'load' ? '<span class="spin" aria-hidden="true"></span>' : icon(kind === 'err' ? 'alert' : 'import', 'lg')}<h2>${esc(title)}</h2><p class="muted">${esc(text)}</p>${act || ''}</section>`;
  }
  // ---------- page scaffold: title, the month where the page has one, one primary action; then the group's pages ----------
  // Month and its Transactions share one cycle (ui.month); it opens on the current cycle
  const cycleKeys = () => { const s = new Set(D.keys); if (D.now) s.add(D.now.key); return [...s].sort(); };
  function sharedMonth() { const ks = cycleKeys(); if (!ui.month || !ks.includes(ui.month)) ui.month = D.now ? D.now.key : ks[ks.length - 1]; return ui.month; }
  // cycle code and status for one cycle: Nov26C (open, to date), Oct26A (closed). Status reads "day 22 of 30" or "Closed".
  const cycleCode = (k) => monCode(k, D.complete.includes(k) ? 'A' : 'C');
  const monCode = (k, kind) => ML(k).replace(' ', '') + kind;
  const yearCode = (y, kind) => 'FY' + String(y).slice(2) + kind; // fiscal year Nov to Oct, named by the year it ends in
  const fyOf = (k) => +k.slice(0, 4) + (+k.slice(5, 7) >= 11 ? 1 : 0);
  function periodHtml() {
    const ks = cycleKeys(); if (!ks.length) return ''; const m = sharedMonth(); const i = ks.indexOf(m);
    return `<div class="per" role="group" aria-label="Cycle"><button type="button" class="btn-icon" data-act="per" data-v="-1" aria-label="Previous cycle" ${i <= 0 ? 'disabled' : ''}>${icon('chevL')}</button>
      <select id="per-sel" class="sel per-code" aria-label="Cycle">${ks.slice().reverse().map((k) => `<option value="${k}" ${k === m ? 'selected' : ''}>${cycleCode(k)}</option>`).join('')}</select>
            <button type="button" class="btn-icon" data-act="per" data-v="1" aria-label="Next cycle" ${i >= ks.length - 1 ? 'disabled' : ''}>${icon('chevR')}</button></div>`;
  }
  // one line under the title: what the page covers
  const pageSub = () => (ui.view === 'time' && D.keys.length && book().mainTo ? `Bank files to ${fmtDate(book().mainTo)}` : '');
  function pageAction() {
    const v = ui.view; if (!S.accounts.length) return ''; const btn = (act, label, ic, extra) => `<button type="button" class="btn" data-act="${act}"${extra || ''}>${ic ? icon(ic, 'sm') : ''}${label}</button>`;
    if (v === 'report') return `<button type="button" class="btn plus-b" data-act="focus-add">${icon('plus', 'sm')}Add entry</button>`;
    if (v === 'worth') return btn('go-bal', 'Update balances', 'pen');
    if (v === 'update') return btn('go-bal', 'Update balances', 'pen');
    return '';
  }
  function pageHead() {
    const per = ui.view === 'report' && D.keys.length ? periodHtml() : ''; const sub = pageSub(); const act = pageAction();
    const back = ui.from && ui.from !== ui.view && NAVL[ui.from] ? `<div class="back-row"><button type="button" class="btn-ghost" data-act="back">${icon('chevL', 'sm')} Back to ${esc(NAVL[ui.from])}</button></div>` : '';
    return `${back}<header class="ph"><div class="ph-l"><h1 class="ph-t">${esc(NAVL[ui.view])}</h1>${per}</div>${act ? `<div class="ph-a">${act}</div>` : ''}${sub ? `<p class="ph-s">${esc(sub)}</p>` : ''}</header>`;
  }
  // sticky offset for everything that pins under the header (0 when the sidebar is showing)
  function setHdr() {
    const t = document.querySelector('.top'); const wide = window.matchMedia('(min-width: 1024px)').matches;
    document.documentElement.style.setProperty('--hdr', wide || !t ? '0px' : t.offsetHeight + 'px');
  }
  function shell() {
    return `<div class="app"><aside class="side"><div class="side-brand"><span class="brand-mark">L</span><b>Ledger</b></div><nav id="side-nav" aria-label="Sections">${navHtml('nav-i')}</nav><nav id="side-set" aria-label="Settings">${navHtml('nav-i', 1)}</nav>${syncPill(true)}</aside>
    <div class="pane"><header class="top"><div class="top-row"><span class="brand-mark" aria-hidden="true">L</span><nav class="tabs" id="tabs" aria-label="Sections">${navHtml('tab')}</nav>${syncPill()}<nav id="gear" aria-label="Settings">${navHtml('gear', 1)}</nav></div></header>
    <main id="main" class="main"></main></div></div><div id="toast" class="toast" role="status" hidden><span id="toast-t"></span><button type="button" class="toast-u" id="toast-u" hidden>Undo</button></div>`;
  }
  function toast(msg, undo) {
    const t = document.getElementById('toast'); if (!t) return; document.getElementById('toast-t').textContent = msg;
    const u = document.getElementById('toast-u'); u.hidden = !undo; u.onclick = undo ? () => { t.hidden = true; undo(); } : null;
    t.hidden = false; clearTimeout(ui.toastT); ui.toastT = setTimeout(() => { t.hidden = true; }, undo ? 7000 : 3200);
  }
  const after = {};
  // Supabase only: email and password of the user you created in your project
  function signInHtml() {
    return `<section class="card signin"><div class="card-h"><h2>Sign in</h2><span class="muted sm">Your Supabase account</span></div>
      <form id="signin-f" class="col"><label class="ctl"><span class="ctl-l">Email</span><input class="inp" id="si-email" type="email" autocomplete="username" required></label>
      <label class="ctl"><span class="ctl-l">Password</span><input class="inp" id="si-pw" type="password" autocomplete="current-password" required></label>
      ${ui.signInErr ? `<p class="sm neg">${esc(ui.signInErr)}</p>` : ''}<div class="row end"><button class="btn" type="submit">Sign in</button></div></form></section>`;
  }
  document.addEventListener('submit', async (ev) => {
    if (!ev.target || ev.target.id !== 'signin-f') return; ev.preventDefault();
    const err = await ui.signIn(document.getElementById('si-email').value.trim(), document.getElementById('si-pw').value);
    if (err) { ui.signInErr = err; render(); return; } ui.signIn = null; ui.signInErr = null; setSync('starting'); render(); connect();
  });
  function render() {
    if (!D) derive();
    const app = document.getElementById('app');
    if (!app.firstChild) app.innerHTML = shell(); else navRefresh();
    const main = document.getElementById('main');
    const part = (id, title, body, act) => `<section class="part" id="${id}"><div class="part-h"><h2>${esc(title)}</h2>${act || ''}</div>${body}</section>`;
    const fn = { report: () => vReport() + (D.keys.length ? part('transactions', 'Transactions', vLines()) : ''), time: vTime, forecast: vForecast,
      worth: vWorth,
      update: vUpdate, setup: vSettings }[ui.view] || vReport;
    const same = main.dataset.view === ui.view; const openK = same ? [...main.querySelectorAll('details[open][data-k]')].map((d) => d.dataset.k) : [];
    const y = window.scrollY; const sameView = main.dataset.view === ui.view; const keep = {}; main.querySelectorAll('[data-keep][id]').forEach((el) => { keep[el.id] = el.scrollTop; }); main.innerHTML = sync === 'signin' ? signInHtml() : pageHead() + fn();
    if (same) Object.entries(keep).forEach(([id, t]) => { const el = document.getElementById(id); if (el) el.scrollTop = t; }); main.dataset.view = ui.view; if (!same) { main.classList.remove('enter'); void main.offsetWidth; main.classList.add('enter'); } setHdr();
    openK.forEach((k) => { const d = main.querySelector(`details[data-k="${k}"]`); if (d) d.open = true; });
    window.scrollTo({ top: sameView ? y : 0, behavior: 'instant' });
    runAfter();
    if (ui.sect) { const el = document.getElementById(ui.sect); ui.sect = null; if (el) el.scrollIntoView({ block: 'start', behavior: 'instant' }); }
  }
