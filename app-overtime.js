'use strict';
  // ---------- Over time: Actuals by month, and the forecast by year. Every figure comes from book.js; this page only adds up and averages months ----------
  const OT_ROWS = [['h', 'Money in'], ['in.pay', 'Net pay'], ['in.bonus', 'Bonus'], ['in.other', 'Other'], ['in.total', 'Money in', 'tot'],
    ['h', 'Costs']].concat(C.BUCKET6.map(([id, n]) => ['cost.' + id, n, 'ot-bk']), [['cost.total', 'Costs', 'tot'], ['left', 'Left over', 'tot']]);
  const otGet = (c, id) => { if (!c) return null; if (id === 'left') return c.left; const [g, f] = id.split('.'); return c[g] ? c[g][f] || 0 : null; };
  // several months as one column: their sum, or their average
  function otSum(ms, avg) { if (!ms.length) return null; const n = avg ? ms.length : 1; const o = { left: C.sum(ms, (m) => m.left) / n }; ['in', 'cost', 'cats', 'inCats', 'assets', 'directBy'].forEach((g) => { o[g] = {}; ms.forEach((m) => Object.entries(m[g]).forEach(([k, v]) => { o[g][k] = (o[g][k] || 0) + v / n; })); }); return o; }
  // cols = [{ c: figures, h: heading, sub, cls, act: month it opens, ks: months of an average or a total }]
  function otTable(cols) {
    const open = ui.otBkOpen || (ui.otBkOpen = {}); const cells = (get, show) => cols.map((q) => `<td class="num ${q.cls || ''}">${show(get(q))}</td>`).join(''); const row = (cls, label, get, show) => `<tr class="${cls || ''}"><th scope="row" class="tm-l">${label}</th>${cells(get, show || ((v) => tmNum(v, cls === 'tot')))}</tr>`;
    const group = (label) => `<tr class="tm-g"><th scope="rowgroup" class="tm-l">${label}</th><td colspan="${cols.length}"></td></tr>`;
    const bucket = (id, label) => { const b = id.slice(5); const cats = open[b] ? [...new Set(cols.flatMap((q) => Object.keys(q.c.cats)))].filter((c) => C.bucket6Of(c) === b).map((c) => ({ c, max: Math.max(...cols.map((q) => q.c.cats[c] || 0)), some: cols.some((q) => Math.abs(q.c.cats[c] || 0) >= 0.5) })).filter((x) => x.some).sort((x, y) => y.max - x.max) : [];
      return row('ot-bk', `<button type="button" class="bk-t" data-ot="bk-open" data-v="${b}" aria-expanded="${!!open[b]}">${icon(open[b] ? 'chevD' : 'chevR', 'sm')}${esc(label)}</button>`, (q) => otGet(q.c, id)) + cats.map((x) => tmPnlSubRow(x.c, cols.map((q) => ({ value: q.c.cats[x.c] || 0, cls: q.cls || '' })), D.now.key)).join(''); };
    const head = `<tr><th scope="col" class="tm-l">EUR</th>${cols.map((q) => `<th scope="col" class="num ${q.cls || ''}">${q.act ? `<button type="button" class="tm-hb" data-act="tm-month" data-m="${q.act}">${esc(q.h)}</button>` : esc(q.h)}${q.sub ? `<small>${esc(q.sub)}</small>` : ''}</th>`).join('')}</tr>`;
    const body = OT_ROWS.map(([id, label, cls]) => (id === 'h' ? group(label) : cls === 'ot-bk' ? bucket(id, label) : row(cls, label, (q) => otGet(q.c, id)))).join('') + group('Metrics') + OT_METRICS.map(([label, m, show]) => row('', label, (q) => otMetricValue(q, m), show)).join('');
    return `<div class="tm-w ot-w"><table class="tm-t ot-t"><thead>${head}</thead><tbody>${body}</tbody></table></div>`;
  }
  function otMonthMetrics(k) {
    const di = dayInfo(k), n = book().counts(k); return { rate: pl(k).rate, perHome: di.perHome, homeSum: di.homeSum, homeDays: di.homeDays, awayDays: di.awayDays, awaySum: di.awaySum, groceryTrips: n.groceries.n, groceryAvg: n.groceries.avg, groceryTotal: n.groceries.total, eatingTimes: n.eating.n, eatingAvg: n.eating.avg, eatingTotal: n.eating.total };
  }
  // over several months: an average of the months, or the total of the whole period
  function otMetricValue(q, m) {
    const rows = (q.ks || [q.k]).map(otMonthMetrics), avg = q.metricMode === 'avg'; const got = (f) => rows.map((x) => x[f]).filter((v) => v != null && isFinite(v)); const sum = (f) => (got(f).length ? C.sum(got(f)) : null), mean = (f) => (got(f).length ? C.sum(got(f)) / got(f).length : null); const per = (a, b) => (sum(b) > 0 ? sum(a) / sum(b) : null);
    if (avg) return mean(m); if (m === 'perHome') return per('homeSum', 'homeDays'); if (m === 'groceryAvg') return per('groceryTotal', 'groceryTrips'); if (m === 'eatingAvg') return per('eatingTotal', 'eatingTimes'); if (m !== 'rate') return sum(m);
    const ms = (q.ks || [q.k]).map(pl), one = C.sum(ms, (x) => x.oneoff), inn = C.sum(ms, (x) => x.in.total) - one; return inn > 0 ? (C.sum(ms, (x) => x.left) - one) / inn : 0;
  }
  const otShow = (f) => (v) => (v == null ? '<span class="muted">–</span>' : f(v)), otCount = otShow((v) => String(Math.round(v * 10) / 10));
  const OT_METRICS = [['Saving rate', 'rate', otShow(pctS)], ['Per day at home', 'perHome', tmNum], ['Days away', 'awayDays', otCount], ['Spent while away', 'awaySum', tmNum], ['Grocery trips', 'groceryTrips', otCount], ['Average grocery ticket', 'groceryAvg', tmNum], ['Eating-out times', 'eatingTimes', otCount], ['Average eating-out ticket', 'eatingAvg', tmNum]];

  // ---- Actuals: each month, then averages and totals ----
  const otClosed = () => D.complete.filter((k) => k >= book().first), otYear = () => otClosed().filter((k) => k.slice(0, 4) === D.now.key.slice(0, 4)).concat(D.now.key), otFiscal = () => otClosed().filter((k) => fyOf(k) === fyOf(D.now.key)).concat(D.now.key);
  function otActualCols() {
    const th = D.now.key, closed = otClosed(); const cs = closed.map((k) => ({ c: pl(k), h: monCode(k, 'A'), act: k, k })); cs.push({ c: pl(th), h: monCode(th, 'C'), cls: 'tm-now', act: th, k: th }); if (!closed.length) return cs;
    const col = (h, sub, ks, avg) => ({ c: otSum(ks.map(pl), avg), h, sub, sum: 1, ks, metricMode: avg ? 'avg' : '', cls: avg ? 'tm-u ot-sum' : 'tm-u' }); const n = (ks) => `${ks.length} month${ks.length > 1 ? 's' : ''}`;
    return cs.concat([col('Average', 'last ' + n(closed.slice(-6)), closed.slice(-6), true), col(th.slice(0, 4), n(otYear()), otYear()), col('FY' + String(fyOf(th)).slice(2), n(otFiscal()), otFiscal()), col('Total', 'last ' + n(closed.slice(-12)), closed.slice(-12))]);
  }
  // ---- Forecast: the year so far (actuals), then each fiscal year ----
  function fcTable(f) {
    const cols = [['Year ' + D.now.key.slice(0, 4), otYear()], ['FY' + String(fyOf(D.now.key)).slice(2) + ' so far', otFiscal()]].map(([h, ks]) => ({ h, sub: `${ks.length} of 12`, a: otSum(ks.map(pl)), cls: 'tm-u' })).concat(f.years.map((y) => ({ h: y.code, sub: y.sub, y, a: y.done.length ? otSum(y.done.map(pl)) : null, cls: 'tm-plan' })));
    // income lines: your plan's names; real pay and bonus sit on their own lines, and money paid straight into an account on the line that goes there
    const plan = S.plan.income.filter((l) => l.on !== false), nm = (l) => (l && l.name) || 'Income'; const payN = nm(plan.find((l) => l.id === 'pay') || { name: 'Net pay' }), bonN = nm(plan.find((l) => l.id === 'bonus') || { name: 'Bonus' }); const dirN = (id) => { const l = plan.find((x) => x.account === id); return l ? nm(l) : 'Paid into ' + accName(id); };
    const dirs = [...new Set(cols.flatMap((q) => (q.a ? Object.keys(q.a.directBy) : [])))]; const names = [...new Set(f.years.flatMap((y) => Object.keys(y.income)).concat(cols.some((q) => q.a) ? [payN, bonN, ...dirs.map(dirN)] : []))];
    const real = (a, n) => (n === payN ? a.in.spendable : n === bonN ? a.in.bonus : 0) + C.sum(dirs.filter((id) => dirN(id) === n), (id) => a.directBy[id] || 0); const g = (q, plan, act) => (q.y ? plan(q.y) || 0 : 0) + (q.a ? act(q.a) || 0 : 0);
    const R = [['h', 'Money in'], ...names.map((n) => ['', n, (q) => g(q, (y) => y.income[n], (a) => real(a, n))]), ['tot', 'Money in', (q) => g(q, (y) => y.incomeTotal, (a) => a.in.total)],
      ['h', 'Costs'], ...C.BUCKET6.map(([b, n]) => ['ot-bk', n, (q) => g(q, (y) => y.costs[b], (a) => a.cost[b])]), ['tot', 'Costs', (q) => g(q, (y) => y.costTotal, (a) => a.cost.total)], ['tot', 'Left over', (q) => g(q, (y) => y.left, (a) => a.left)],
      ['h', 'Where it goes'], ...assetRows().map(([k, n]) => ['', n, (q) => g(q, (y) => y.into[k], (a) => a.assets[k])]).filter((r) => cols.some((q) => Math.abs(r[2](q)) >= 0.5)),
      ['h', 'Wealth'], ['', 'Market gains and interest', (q) => (q.y ? C.sum(Object.values(q.y.gain)) : null)], ['tot', 'Total wealth', (q) => (q.y ? q.y.endTotal : null)], ['', "Total wealth, today's money", (q) => (q.y ? q.y.real : null)]];
    const head = `<tr><th scope="col" class="tm-l">EUR</th>${cols.map((q) => `<th scope="col" class="num ${q.cls}">${esc(q.h)}${q.sub ? `<small>${esc(q.sub)}</small>` : ''}</th>`).join('')}</tr>`;
    const body = R.map(([k, l, get]) => (k === 'h' ? `<tr class="tm-g"><th scope="rowgroup" class="tm-l">${l}</th><td colspan="${cols.length}"></td></tr>` : `<tr class="${k}"><th scope="row" class="tm-l">${esc(l)}</th>${cols.map((q) => `<td class="num ${q.cls}">${tmNum(get(q), k === 'tot')}</td>`).join('')}</tr>`)).join('');
    return `<div class="tm-w ot-w"><table class="tm-t ot-t"><thead>${head}</thead><tbody>${body}</tbody></table></div>`;
  }
  // Actuals chart line picker: a tap-controlled list grouped by Money in and Costs.
  const otLineLabel = (id) => {
    if (id === 'cost.total') return 'Costs'; if (id === 'in.total') return 'Money in';
    if (id === 'in.pay') return 'Net pay'; if (id === 'in.bonus') return 'Bonus'; if (id === 'in.other') return 'Other';
    if (id.startsWith('cat:')) return id.slice(4); if (id.startsWith('incat:')) return id.slice(6);
    const [g, k] = id.split('.'); if (g === 'cost') return (C.BUCKET6.find(([b]) => b === k) || [k, k])[1]; return id;
  };
  const otLineValue = (c, id) => {
    if (!c) return null; if (id.startsWith('cat:')) return (c.cats || {})[id.slice(4)] || 0;
    if (id.startsWith('incat:')) return (c.inCats || {})[id.slice(6)] || 0; return otGet(c, id);
  };
  function otLineSelect(cols) {
    const selected = ui.otLine || 'cost.total';
    const incomeCats = [...new Set(cols.flatMap((q) => Object.keys((q.c && q.c.inCats) || {})))].filter((c) => !['Salary', 'Bonus'].includes(c)).sort((a, b) => a.localeCompare(b));
    const costCats = [...new Set(cols.flatMap((q) => Object.keys((q.c && q.c.cats) || {})))].sort((a, b) => a.localeCompare(b));
    const option = (id, label, indent) => `<button type="button" role="option" aria-selected="${selected === id}" class="ot-line-option${indent ? ' sub' : ''}${selected === id ? ' on' : ''}" data-ot="line-pick" data-v="${esc(id)}"><span>${indent ? '↳ ' : ''}${esc(label)}</span>${selected === id ? '<span class="ot-line-check" aria-hidden="true">✓</span>' : ''}</button>`;
    const group = (label, items) => `<div class="ot-line-group"><div class="ot-line-group-title">${label}</div>${items.join('')}</div>`;
    const income = group('Money in', [option('in.total', 'Money in'), option('in.pay', 'Net pay'), option('in.bonus', 'Bonus'), option('in.other', 'Other'), ...incomeCats.map((c) => option('incat:' + c, c, true))]);
    const costs = group('Costs', [option('cost.total', 'Costs total'), ...C.BUCKET6.flatMap(([b, label]) => [option('cost.' + b, label), ...costCats.filter((c) => C.bucket6Of(c) === b).map((c) => option('cat:' + c, c, true))])]);
    return `<div class="ot-line-filter"><span class="muted sm">Chart line</span><div class="ot-line-picker"><button type="button" class="ot-line-trigger" data-ot="line-menu" aria-haspopup="listbox" aria-expanded="${!!ui.otLineMenu}"><span>${esc(otLineLabel(selected))}</span><span class="ot-line-chevron" aria-hidden="true">${ui.otLineMenu ? '⌃' : '⌄'}</span></button>${ui.otLineMenu ? `<div class="ot-line-menu" role="listbox" aria-label="Select chart line">${income}${costs}</div>` : ''}</div></div>`;
  }
  // one style for all three charts: blue bars, current month hatched, axis from zero, direct labels
  function otBars(el, cols, metric) {
    const pct = metric === 'left'; const lineId = pct ? 'left' : (metric || 'cost.total'); const W = Math.max(300, el.clientWidth || 640), H = 250, m = { l: 56, r: pct ? 48 : 16, t: 20, b: 26 }; const pw = W - m.l - m.r, ph = H - m.t - m.b;
    const v = (q) => otLineValue(q.c, lineId); const vals = cols.map(v).filter((x) => x != null);
    if (vals.length < 3) { el.innerHTML = '<p class="muted sm">Needs three months with data.</p>'; return; }
    const tk = niceTicks(Math.min(0, ...vals), Math.max(1, ...vals), 4); const top = tk[tk.length - 1], bot = tk[0];
    const y = (x) => m.t + ph - ((x - bot) / (top - bot || 1)) * ph; const bw = pw / cols.length; const step = Math.ceil(cols.length / Math.min(12, Math.max(1, Math.floor(pw / 52)))); let g = '';
    tk.forEach((t) => { g += `<line class="grid" x1="${m.l}" x2="${W - m.r}" y1="${y(t)}" y2="${y(t)}"/><text class="axis" x="${m.l - 6}" y="${y(t) + 4}" text-anchor="end">${esc(compact(t))}</text>`; });
    g += `<defs><pattern id="ot-h" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="6" stroke="var(--s1)" stroke-width="2"/></pattern></defs>`;
    cols.forEach((q, i) => { const val = v(q); const x0 = m.l + i * bw + bw * 0.2, w = bw * 0.6; const cx = x0 + w / 2;
      if (val != null) { const now = q.cls === 'tm-now'; g += `<rect x="${x0.toFixed(1)}" y="${Math.min(y(0), y(val)).toFixed(1)}" width="${w.toFixed(1)}" height="${Math.max(1, Math.abs(y(0) - y(val))).toFixed(1)}" rx="2" fill="${now ? 'url(#ot-h)' : 'var(--s1)'}"${now ? ' stroke="var(--s1)"' : ''}><title>${esc(q.h)}: ${esc(eur(val))}</title></rect>`; }
      if (i === cols.length - 1 || (i % step === 0 && cols.length - 1 - i >= step)) g += `<text class="axis" x="${cx.toFixed(1)}" y="${H - 8}" text-anchor="middle">${esc(q.h.replace(/[ABC]$/, ''))}</text>`; });
    if (bot < 0) g += `<line x1="${m.l}" x2="${W - m.r}" y1="${y(0)}" y2="${y(0)}" stroke="var(--ink-2)"/>`;
    if (pct) { // left over as % of money in, on its own scale at the right
      const ps = cols.map((q) => (q.c.in.total > 0 ? q.c.left / q.c.in.total : null)); const pv = ps.filter((x) => x != null);
      const pt = niceTicks(Math.min(0, ...pv), Math.max(0.1, ...pv), 4); const pT = pt[pt.length - 1], pB = pt[0]; const yp = (x) => m.t + ph - ((x - pB) / (pT - pB || 1)) * ph;
      pt.forEach((t) => { g += `<text class="axis" x="${W - m.r + 6}" y="${yp(t) + 4}">${Math.round(t * 100)}%</text>`; });
      const pts = ps.map((p, i) => (p == null ? null : [m.l + i * bw + bw / 2, yp(p), p])).filter(Boolean);
      g += `<path d="${pts.map(([a, b], i) => `${i ? 'L' : 'M'}${a.toFixed(1)},${b.toFixed(1)}`).join('')}" fill="none" stroke="var(--ink)" stroke-width="1.5"/>`;
      pts.forEach(([a, b, p]) => { g += `<circle cx="${a.toFixed(1)}" cy="${b.toFixed(1)}" r="3" fill="var(--card,#fff)" stroke="var(--ink)" stroke-width="1.5"/><text class="axis" x="${a.toFixed(1)}" y="${(b - 8).toFixed(1)}" text-anchor="middle" fill="var(--ink)">${Math.round(p * 100)}%</text>`; });
    }
    el.innerHTML = `<svg class="chart" viewBox="0 0 ${W} ${H}" width="100%" height="${H}" role="img" aria-label="${esc(pct ? 'Left over' : otLineLabel(lineId))} by month">${g}</svg>${pct ? '<p class="muted sm ot-key">Bars: left over, EUR. Line: % of money in.</p>' : ''}`;
  }
  // forecast chart: wealth stacked by the four groups, the start then year ends; or left over by year
  function otWealth(el, f) {
    const W = Math.max(300, el.clientWidth || 640), H = 260, m = { l: 56, r: 64, t: 16, b: 26 }; const pw = W - m.l - m.r, ph = H - m.t - m.b;
    const pts = [{ h: ML(f.startKey), b: f.start, total: f.startTotal, left: null }].concat(f.years.map((y) => ({ h: y.code, b: y.end, total: y.endTotal, left: y.left }))); const n = pts.length;
    const metric = ui.otFm || 'nw'; const x = (i) => m.l + (i / (n - 1)) * pw; let g = '';
    const all = metric === 'nw' ? pts.map((p) => p.total) : pts.slice(1).map((p) => p.left);
    const tk = niceTicks(Math.min(0, ...all), Math.max(1, ...all), 4); const top = tk[tk.length - 1], bot = tk[0]; const y = (v) => m.t + ph - ((v - bot) / (top - bot || 1)) * ph;
    tk.forEach((t) => { g += `<line class="grid" x1="${m.l}" x2="${W - m.r}" y1="${y(t)}" y2="${y(t)}"/><text class="axis" x="${m.l - 6}" y="${y(t) + 4}" text-anchor="end">${esc(compact(t))}</text>`; });
    const line = (vs) => vs.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('');
    if (metric === 'nw') {
      let base = pts.map(() => 0); const G = pts.map((p) => groupSums(p.b));
      GRP.forEach(([k, l, col]) => { const t2 = pts.map((p, i) => base[i] + (G[i][k] || 0)); if (t2.every((v, i) => Math.abs(v - base[i]) < 1)) return;
        g += `<path d="${line(t2)}${base.map((v, i) => [i, v]).reverse().map(([i, v]) => `L${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('')}Z" fill="${col}" opacity=".55"/>`;
        const mid = (t2[n - 1] + base[n - 1]) / 2; if (y(base[n - 1]) - y(t2[n - 1]) >= 9) g += `<text class="axis" x="${x(n - 1) + 4}" y="${y(mid) + 4}">${esc(l.split(' ')[0])}</text>`; base = t2; });
      g += `<path d="${line(pts.map((p) => p.total))}" fill="none" stroke="var(--ink)" stroke-width="2"/>`;
    } else { const ys = pts.slice(1).map((p) => p.left); g += `<path d="${ys.map((v, i) => `${i ? 'L' : 'M'}${x(i + 1).toFixed(1)},${y(v).toFixed(1)}`).join('')}" fill="none" stroke="var(--s1)" stroke-width="2"/>`; }
    const every = Math.ceil(52 / (pw / (n - 1))); pts.forEach((p, i) => { if ((n - 1 - i) % every === 0) g += `<text class="axis" x="${x(i).toFixed(1)}" y="${H - 8}" text-anchor="middle">${esc(p.h.replace(/[EF]$/, ''))}</text>`; });
    const last = pts[n - 1]; const lv = metric === 'nw' ? last.total : last.left; g += `<text class="axis" x="${x(n - 1) - 4}" y="${y(lv) - 6}" text-anchor="end">${esc(compact(lv))}</text>`;
    el.innerHTML = `<svg class="chart" viewBox="0 0 ${W} ${H}" width="100%" height="${H}" role="img" aria-label="${metric === 'nw' ? 'Wealth at the start and at each year end, by group' : 'Left over each year'}">${g}</svg>`;
  }
  const otSeg = (a, cur, opts) => `<div class="seg-ctl" role="group">${opts.map(([v, l]) => `<button type="button" class="${String(cur) === String(v) ? 'on' : ''}" data-ot="${a}" data-v="${v}" aria-pressed="${String(cur) === String(v)}">${l}</button>`).join('')}</div>`;
  function vTime() {
    if (!D.keys.length) return emptyState(); const tab = ui.otTab === 'fc' ? 'fc' : 'act';
    const tabs = otSeg('tab', tab, [['act', 'Actuals'], ['fc', 'Forecast']]);
    if (tab === 'act') { const cols = otActualCols(); const met = ui.otAm === 'left' ? 'left' : 'cost'; const line = ui.otLine || 'cost.total';
      return `<div class="row ot-top">${tabs}</div><section class="card"><div class="card-h"><h2>${met === 'left' ? 'Left over' : esc(otLineLabel(line))}</h2>${otSeg('am', met, [['cost', 'Line'], ['left', 'Left over']])}</div>${met === 'left' ? '' : otLineSelect(cols.filter((q) => !q.sum))}<div class="chart-w" id="ot-chart"></div></section>
        <section class="card" id="sec-table"><div class="card-h"><h2>Actuals</h2><span class="muted sm">Swipe left for averages and totals</span></div>${otTable(cols)}</section>`; }
    const f = fcRun(), y = f.years[0];
    return `<div class="row ot-top">${tabs}</div>
      <section class="card"><div class="card-h"><h2>${ui.otFm === 'left' ? 'Left over' : 'Wealth'}</h2>${otSeg('fm', ui.otFm || 'nw', [['nw', 'Wealth'], ['left', 'Left over']])}</div><div class="chart-w" id="ot-chart"></div></section>
      <section class="card" id="sec-table"><div class="card-h"><h2>Forecast</h2><span class="muted sm">Fiscal years Nov to Oct, from the ${esc(ML(f.startKey))} balances${y.sub ? `. ${esc(y.code)}: ${esc(y.sub.replace('A', ' months real').replace('F', ' planned').replace(' + ', ', '))}` : ''}</span></div>${fcTable(f)}</section>`;
  }
  after.time = () => {
    const el = document.getElementById('ot-chart'); const tab = ui.otTab === 'fc' ? 'fc' : 'act';
    if (el && tab === 'act') otBars(el, otActualCols().filter((q) => !q.sum), ui.otAm === 'left' ? 'left' : (ui.otLine || 'cost.total'));
    if (el && tab === 'fc') otWealth(el, fcRun());
    const w = document.querySelector('#sec-table .ot-w'); const nc = w && w.querySelector('thead th.tm-now'); if (w && nc && tab === 'act') { const ths = [...w.querySelectorAll('thead th')]; const lab = ths[0].offsetWidth; const act = ths.slice(1, ths.indexOf(nc) + 1); const need = (w.clientWidth - lab) / act.length; if (act[0].offsetWidth < need) act.forEach((t) => { t.style.minWidth = need + 'px'; }); } if (w && nc && tab === 'act') w.scrollLeft = Math.max(0, nc.offsetLeft + nc.offsetWidth - w.clientWidth);
  };
  document.addEventListener('click', (ev) => {
    const insidePicker = ev.target.closest('.ot-line-picker');
    if (!insidePicker && ui.otLineMenu) { ui.otLineMenu = false; render(); }
    const b = ev.target.closest('[data-ot]'); if (!b) return; const a = b.dataset.ot, v = b.dataset.v;
    if (a === 'line-menu') { ui.otLineMenu = !ui.otLineMenu; render(); return; }
    if (a === 'line-pick') { ui.otLine = v; ui.otAm = 'cost'; ui.otLineMenu = false; render(); return; }
    if (!['tab', 'am', 'fm', 'bk-open'].includes(a)) return;
    if (a === 'tab') ui.otTab = v; else if (a === 'am') ui.otAm = v; else if (a === 'fm') ui.otFm = v; else if (a === 'bk-open') { ui.otBkOpen = ui.otBkOpen || {}; ui.otBkOpen[v] = !ui.otBkOpen[v]; }
    render();
  });
  window.addEventListener('resize', () => { if (ui.view === 'time') after.time(); });
