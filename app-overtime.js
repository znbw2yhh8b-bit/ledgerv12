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
  // ---- the Actuals chart: one line opened into its parts, or up to three compared ----
  // a line is an id: in.*, cost.*, cat:<category>, left, leftx (left over without bonus) or m:<metric>
  const OC_MAX = 3, OC_COL = ['var(--s1)', 'var(--amber)', 'var(--s3)'], OC_COUNT = ['awayDays', 'groceryTrips', 'eatingTimes'];
  // parts: blue for the everyday groups, grey for what comes and goes (family, trips, tax)
  const OC_PART = ['var(--s5)', 'var(--t2)', 'var(--s2)', 'var(--n1)', 'var(--n2)', 'var(--n3)'];
  const ocSel = () => ui.oc || (ui.oc = ['cost.total']), ocN = () => (ui.ocN == null ? 12 : ui.ocN);
  // a line keeps its colour while it is on the chart, whatever is removed around it
  function ocSlots(sel) { const old = ui.ocSlot || {}, now = {}; sel.forEach((id) => { if (old[id] != null) now[id] = old[id]; }); sel.forEach((id) => { if (now[id] == null) now[id] = [0, 1, 2].find((n) => !Object.values(now).includes(n)); }); return (ui.ocSlot = now); }
  const ocName = (id) => ({ left: 'Left over', leftx: 'Left over without bonus', 'in.total': 'Money in', 'in.pay': 'Net pay', 'in.bonus': 'Bonus', 'in.other': 'Other income', 'cost.total': 'Costs', rest: 'Other' }[id] || (id.startsWith('cat:') ? id.slice(4) : id.startsWith('m:') ? OT_METRICS.find((m) => m[1] === id.slice(2))[0] : (C.BUCKET6.find(([b]) => b === id.slice(5)) || [id, id])[1]));
  const ocUp = (id) => (id.startsWith('cat:') ? 'cost.' + C.bucket6Of(id.slice(4)) : /^cost\.(?!total)/.test(id) ? 'cost.total' : /^in\.(?!total)/.test(id) ? 'in.total' : null);
  const ocUnit = (id) => (id === 'm:rate' ? '%' : OC_COUNT.includes(id.slice(2)) ? 'n' : '€');
  const ocFmt = (id) => ({ '%': pctS, n: (v) => String(Math.round(v * 10) / 10), '€': (v) => eur(v) }[ocUnit(id)]);
  function ocVal(k, id) { const p = pl(k); if (id === 'leftx') return p.left - p.in.bonus - p.in.direct; if (id.startsWith('cat:')) return p.cats[id.slice(4)] || 0; if (id.startsWith('m:')) return otMonthMetrics(k)[id.slice(2)]; return otGet(p, id) || 0; }
  function ocParts(id, ks) {
    if (id === 'cost.total') return C.BUCKET6.map(([b]) => 'cost.' + b); if (id === 'in.total') return ['in.pay', 'in.bonus', 'in.other']; if (!id.startsWith('cost.')) return [];
    const sum = (c) => C.sum(ks, (k) => pl(k).cats[c] || 0), l = [...new Set(ks.flatMap((k) => Object.keys(pl(k).cats)))].filter((c) => C.bucket6Of(c) === id.slice(5) && sum(c) >= 1).sort((x, y) => sum(y) - sum(x)).map((c) => 'cat:' + c);
    return l.length > 6 ? l.slice(0, 5).concat('rest') : l;
  }
  const ocPartVal = (k, id, parts, p) => (p === 'rest' ? ocVal(k, id) - C.sum(parts, (q) => (q === 'rest' ? 0 : ocVal(k, q))) : ocVal(k, p));
  function ocData(sel) { const closed = otClosed().slice(ocN() ? -ocN() : 0), one = sel.length === 1, ks = one || !closed.length ? closed.concat(D.now.key) : closed, parts = one ? ocParts(sel[0], ks) : [], at = ks.includes(ui.ocAt) ? ui.ocAt : null; return { closed, one, ks, parts: parts.length > 1 ? parts : [], at }; }
  function ocMean(id, closed) { return !closed.length ? null : id.startsWith('m:') ? otMetricValue({ ks: closed, metricMode: 'avg' }, id.slice(2)) : C.sum(closed, (k) => ocVal(k, id)) / closed.length; }
  function ocChart(sel, d) {
    const { closed, one, ks, parts, at } = d, phone = window.innerWidth < 700, W = phone ? 326 : 556, H = phone ? 250 : 344, L = 44, T = 12, B = 38, slot = (W - L) / ks.length, bw = Math.min(28, slot * 0.62), f = ocFmt(sel[0]), money = ocUnit(sel[0]) === '€', slots = ocSlots(sel);
    const vals = sel.map((id) => ks.map((k) => ocVal(k, id))), all = vals.flat().filter((v) => v != null), top = Math.max(1e-6, ...all) * 1.04, low = Math.min(0, ...all) * 1.08, y = (v) => T + (H - T - B) * (top - v) / (top - low), cx = (i) => L + slot * (i + 0.5);
    let g = niceTicks(low, top, 4).filter((t) => t <= top && t >= low).map((t) => `<line class="${t ? 'grid' : 'base'}" x1="${L}" x2="${W}" y1="${y(t)}" y2="${y(t)}"/>` + svgT(L - 10, y(t) + 4, money ? frNum(t) : f(t), 'axis', 'end')).join('');
    const st = slot < 24 ? 2 : 1; ks.forEach((k, i) => { const l = ML(k), on = k === at; if (at && st > 1 ? on || (i % st === 0 && Math.abs(ks.indexOf(at) - i) > 1) : i % st === 0) g += svgT(cx(i), H - B + 18, l.slice(0, 3), on ? 'cap' : 'axis', 'middle'); if (i === 0 || l.startsWith('Jan')) g += svgT(Math.min(cx(i), W - 14), H - B + 33, '20' + l.slice(-2), 'axis', 'middle'); });
    const top4 = (x, y0, w, h, c) => { const r = Math.min(4, h, w / 2); return `<path d="M${x.toFixed(1)},${(y0 + h).toFixed(1)}v${-(h - r).toFixed(1)}q0,${-r} ${r},${-r}h${(w - 2 * r).toFixed(1)}q${r},0 ${r},${r}v${(h - r).toFixed(1)}z" fill="${c}"/>`; };
    if (one) ks.forEach((k, i) => {
      const v = vals[0][i], x = cx(i) - bw / 2; if (!v) return; let q = '';
      if (v < 0) q = `<rect x="${x.toFixed(1)}" y="${y(0).toFixed(1)}" width="${bw.toFixed(1)}" height="${(y(v) - y(0)).toFixed(1)}" rx="3" fill="var(--s3)"/>`;
      else { const z = (parts.length ? parts.map((p) => [Math.max(0, ocPartVal(k, sel[0], parts, p)), OC_PART[parts.indexOf(p)]]) : [[v, 'var(--s1)']]).filter(([n]) => n > 0), sc = v / C.sum(z, ([n]) => n); let a0 = 0; const last = z.map(([n]) => y(0) - y(n * sc) > 3).lastIndexOf(true); z.forEach(([n, c], j) => { const y1 = y(a0 + n * sc), h = y(a0) - y1 - (j ? 1.5 : 0); a0 += n * sc; if (h > 0.5 && j <= last) q += j === last ? top4(x, y1, bw, h, c) : `<rect x="${x.toFixed(1)}" y="${y1.toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" fill="${c}"/>`; }); }
      g += `<g class="${at ? (k === at ? '' : 'oc-off') : k === D.now.key ? 'oc-now' : ''}">${q}</g>`;
    });
    else {
      if (at) g += `<line class="oc-at" x1="${cx(ks.indexOf(at))}" x2="${cx(ks.indexOf(at))}" y1="${T}" y2="${H - B}"/>`;
      vals.forEach((vs, j) => { const c = OC_COL[slots[sel[j]]], pts = vs.map((v, i) => (v == null ? null : [cx(i), y(v), i])).filter(Boolean); if (!pts.length) return; g += `<path class="ln oc-ln" d="M${pts.map(([a, b]) => `${a.toFixed(1)},${b.toFixed(1)}`).join('L')}" style="stroke:${c}"/>`; const e = at ? pts.find((p) => p[2] === ks.indexOf(at)) : pts[pts.length - 1]; if (e) g += `<circle class="oc-dot" cx="${e[0].toFixed(1)}" cy="${e[1].toFixed(1)}" r="5" fill="${c}"/>`; });
    }
    if (one) { const m = ocMean(sel[0], closed); if (m != null) g += `<line class="oc-avg" x1="${L}" x2="${W}" y1="${y(m)}" y2="${y(m)}"/>`; }
    g += ks.map((k, i) => `<rect class="oc-hit" data-ot="oc-at" data-v="${k}" x="${(cx(i) - slot / 2).toFixed(1)}" y="0" width="${slot.toFixed(1)}" height="${H}"/>`).join('');
    return `<svg class="chart" viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="${esc(sel.map((id, j) => `${ocName(id)}: ${ks.map((k, i) => `${ML(k)} ${vals[j][i] == null ? 'none' : f(vals[j][i])}`).join(', ')}`).join('. '))}">${g}</svg>`;
  }
  function ocMenu(sel, add) {
    const cats = [...new Set(otClosed().concat(D.now.key).flatMap((k) => Object.entries(pl(k).cats).filter(([, v]) => Math.abs(v) >= 0.5).map(([c]) => c)))].sort((a, b) => a.localeCompare(b)), ok = (id) => !add || ocUnit(id) === ocUnit(sel[0]);
    const opt = (id, sub) => { if (!ok(id)) return ''; const on = sel.includes(id); return `<button type="button" role="option" aria-selected="${on}" class="oc-o${sub ? ' sub' : ''}${on ? ' on' : ''}" data-ot="${add ? 'oc-pick' : 'oc-only'}" data-v="${esc(id)}"><span>${esc(ocName(id))}</span>${on ? icon('check', 'sm') : ''}</button>`; }, grp = (l, items) => (items.join('') ? `<div class="oc-gr"><div class="oc-gt">${l}</div>${items.join('')}</div>` : '');
    return `<div class="oc-menu" role="listbox" aria-label="${add ? 'Compare with' : 'Show'}">${grp('Result', ['left', 'leftx', 'm:rate'].map((x) => opt(x)))}${grp('Money in', ['in.total', 'in.pay', 'in.bonus', 'in.other'].map((x) => opt(x)))}${grp('Costs', [opt('cost.total'), ...C.BUCKET6.flatMap(([b]) => [opt('cost.' + b), ...cats.filter((c) => C.bucket6Of(c) === b).map((c) => opt('cat:' + c, 1))])])}${grp('Habits', OT_METRICS.filter((m) => m[1] !== 'rate').map((m) => opt('m:' + m[1])))}</div>`;
  }
  function ocCard() {
    const sel = ocSel(), d = ocData(sel), { closed, one, parts, at } = d, id = sel[0], f = ocFmt(id), up = one && ocUp(id), slots = ocSlots(sel), when = at ? ML(at) : 'monthly average', show = (v) => (v == null || Math.abs(v) < 0.005 ? '–' : f(v)), val = (x) => (at ? ocVal(at, x) : ocMean(x, closed));
    const head = `<div class="oc-h"><div class="oc-c oc-pop">${up ? `<button type="button" class="oc-up" data-ot="oc-only" data-v="${esc(up)}" aria-label="Back to ${esc(ocName(up))}"><i></i></button>` : ''}${one ? `<button type="button" class="oc-t" data-ot="oc-menu" data-v="set" aria-haspopup="listbox" aria-expanded="${ui.ocMenu === 'set'}"><h2>${esc(ocName(id))}</h2><i></i></button>` : '<h2>Compare</h2>'}${ui.ocMenu ? ocMenu(sel, ui.ocMenu === 'add') : ''}</div><div class="oc-r">${sel.length < OC_MAX ? `<button type="button" class="oc-add oc-pop" data-ot="oc-menu" data-v="add" aria-haspopup="listbox" aria-expanded="${ui.ocMenu === 'add'}">${icon('plus', 'sm')}${one ? 'Compare' : 'Add'}</button>` : '<span></span>'}${otSeg('oc-n', ocN(), [[6, '6M'], [12, '12M'], [0, 'All']])}</div></div>`;
    const v = val(id), diff = one && at && v != null && closed.length ? v - ocMean(id, closed) : null;
    const big = one ? `<div class="oc-v"><div class="sb-v stg-v">${v == null ? '–' : f(v)}</div><div class="oc-w">${at ? `<span>${when}</span>${diff ? `<b>${diff > 0 ? '+' : '−'}${f(Math.abs(diff))}</b><span>vs average</span>` : ''}` : `<i></i><span>${when}</span>`}</div></div>` : `<div class="oc-v"><div class="oc-w"><span>${at ? when : 'Monthly average'}</span></div></div>`;
    const ext = one && !parts.length ? closed.filter((k) => ocVal(k, id) != null) : [], by = (sg) => ext.reduce((m, k) => (sg * (ocVal(k, id) - ocVal(m, id)) > 0 ? k : m), ext[0]);
    const rows = one && !parts.length ? (ext.length ? [['Highest', by(1)], ['Lowest', by(-1)], ['Latest', ext[ext.length - 1]]] : []).map(([l, k]) => `<button type="button" class="oc-p go${k === at ? ' on' : ''}" data-ot="oc-at" data-v="${k}"><span>${l}</span><em>${ML(k)}</em><b>${show(ocVal(k, id))}</b></button>`) : one ? parts.map((p, j) => { const n = at ? ocPartVal(at, id, parts, p) : (closed.length ? C.sum(closed, (k) => ocPartVal(k, id, parts, p)) / closed.length : null), t = `<i style="background:${OC_PART[j]}"></i><span>${esc(ocName(p))}</span><b>${show(n)}</b>`; return p === 'rest' ? `<div class="oc-p">${t}</div>` : `<button type="button" class="oc-p go" data-ot="oc-only" data-v="${esc(p)}">${t}</button>`; }) : sel.map((x) => `<div class="oc-p cmp"><i style="background:${OC_COL[slots[x]]}"></i><span>${esc(ocName(x))}</span><button type="button" class="oc-x" data-ot="oc-pick" data-v="${esc(x)}" aria-label="Remove ${esc(ocName(x))}">${icon('x', 'sm')}</button><b>${show(val(x))}</b></div>`);
    return `<section class="card oc">${head}<div class="oc-g">${big}<div class="oc-ch">${ocChart(sel, d)}</div><div class="oc-l">${rows.join('')}</div></div></section>`;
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
    if (tab === 'act') { const cols = otActualCols();
      return `<div class="row ot-top">${tabs}</div>${ocCard()}
        <section class="card" id="sec-table"><div class="card-h"><h2>Actuals</h2><span class="muted sm">Swipe left for averages and totals</span></div>${otTable(cols)}</section>`; }
    const f = fcRun(), y = f.years[0];
    return `<div class="row ot-top">${tabs}</div>
      <section class="card"><div class="card-h"><h2>${ui.otFm === 'left' ? 'Left over' : 'Wealth'}</h2>${otSeg('fm', ui.otFm || 'nw', [['nw', 'Wealth'], ['left', 'Left over']])}</div><div class="chart-w" id="ot-chart"></div></section>
      <section class="card" id="sec-table"><div class="card-h"><h2>Forecast</h2><span class="muted sm">Fiscal years Nov to Oct, from the ${esc(ML(f.startKey))} balances${y.sub ? `. ${esc(y.code)}: ${esc(y.sub.replace('A', ' months real').replace('F', ' planned').replace(' + ', ', '))}` : ''}</span></div>${fcTable(f)}</section>`;
  }
  after.time = () => {
    const el = document.getElementById('ot-chart'); const tab = ui.otTab === 'fc' ? 'fc' : 'act';
    if (el && tab === 'fc') otWealth(el, fcRun());
    const w = document.querySelector('#sec-table .ot-w'); const nc = w && w.querySelector('thead th.tm-now'); if (w && nc && tab === 'act') { const ths = [...w.querySelectorAll('thead th')]; const lab = ths[0].offsetWidth; const act = ths.slice(1, ths.indexOf(nc) + 1); const need = (w.clientWidth - lab) / act.length; if (act[0].offsetWidth < need) act.forEach((t) => { t.style.minWidth = need + 'px'; }); } if (w && nc && tab === 'act') w.scrollLeft = Math.max(0, nc.offsetLeft + nc.offsetWidth - w.clientWidth);
  };
  document.addEventListener('click', (ev) => {
    const insidePicker = ev.target.closest('.oc-pop');
    if (!insidePicker && ui.ocMenu) { ui.ocMenu = false; render(); }
    const b = ev.target.closest('[data-ot]'); if (!b) return; const a = b.dataset.ot, v = b.dataset.v;
    if (a === 'oc-n') { ui.ocN = +v; render(); return; }
    if (a === 'oc-at') { ui.ocAt = ui.ocAt === v ? null : v; render(); return; }
    if (a === 'oc-menu') { ui.ocMenu = ui.ocMenu === v ? null : v; render(); return; }
    if (a === 'oc-only') { ui.oc = [v]; ui.ocMenu = null; render(); return; }
    if (a === 'oc-pick') { const l = ocSel(); ui.oc = l.includes(v) ? (l.length > 1 ? l.filter((x) => x !== v) : l) : l.concat(v); ui.ocMenu = null; render(); return; }
    if (!['tab', 'fm', 'bk-open'].includes(a)) return;
    if (a === 'tab') ui.otTab = v; else if (a === 'fm') ui.otFm = v; else if (a === 'bk-open') { ui.otBkOpen = ui.otBkOpen || {}; ui.otBkOpen[v] = !ui.otBkOpen[v]; }
    render();
  });
  window.addEventListener('resize', () => { if (ui.view === 'time') after.time(); });
