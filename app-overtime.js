'use strict';
  // ---------- Over time: money in, costs and habits by month. Every figure comes from the engine, for one month or for several; this page only shows them ----------
  const OT_ROWS = [['h', 'Money in'], ['in.pay', 'Net pay'], ['in.bonus', 'Bonus'], ['in.other', 'Other income'], ['in.direct', 'Straight to savings'], ['in.total', 'Money in', 'tot'],
    ['h', 'Costs']].concat(C.BUCKET6.map(([id, n]) => ['cost.' + id, n, 'ot-bk']), [['cost.total', 'Costs', 'tot'], ['left', 'Left over', 'tot']]);
  const otGet = (c, id) => { if (!c) return null; if (id === 'left') return c.left; const [g, f] = id.split('.'); return c[g] ? c[g][f] || 0 : null; };
  // where the left over went, on Month, Over time and Forecast. The lines add up to it
  const otWent = () => assetRows().map(([k, n]) => [n, (c) => c.assets[k] || 0]).concat([[`Lent to ${book().loans.map((l) => l.name).join(', ')}`, (c) => c.lent], ['Other side not here', (c) => c.elsewhere]]);
  // rows that open: costs by group, left over, metrics, and accounts by group (open at first on Wealth)
  const otOpen = () => { const all = ui.otV || (ui.otV = {}); return all[ui.view] || (all[ui.view] = ui.view === 'worth' ? Object.fromEntries(GRP.map(([g]) => ['g:' + g, true])) : {}); };
  const otToggle = (b, label) => `<button type="button" class="bk-t" data-ot="bk-open" data-v="${b}" aria-expanded="${!!otOpen()[b]}">${icon(otOpen()[b] ? 'chevD' : 'chevR', 'sm')}${esc(label)}</button>`;
  // cols = [{ c: figures, h: heading, sub, cls, act: month it opens }]
  function otTable(cols) {
    const open = otOpen(); const cells = (get, show) => cols.map((q) => `<td class="num ${q.cls || ''}">${show(get(q))}</td>`).join(''); const row = (cls, label, get, show) => `<tr class="${cls || ''}"><th scope="row" class="tm-l">${label}</th>${cells(get, show || ((v) => tmNum(v, cls === 'tot')))}</tr>`;
    const group = (label) => `<tr class="tm-g"><th scope="rowgroup" class="tm-l">${label}</th><td colspan="${cols.length}"></td></tr>`;
    const leftRow = (label) => row('tot', otToggle('left', label), (q) => q.c.left) + (open.left ? otWent().filter(([, get]) => cols.some((q) => Math.abs(get(q.c)) >= 0.5)).map(([n, get]) => row('ot-sub', esc(n), (q) => get(q.c))).join('') : '');
    const bucket = (id, label) => { const b = id.slice(5); const cats = open[b] ? [...new Set(cols.flatMap((q) => Object.keys(q.c.cats)))].filter((c) => C.bucket6Of(c) === b).map((c) => ({ c, max: Math.max(...cols.map((q) => q.c.cats[c] || 0)), some: cols.some((q) => Math.abs(q.c.cats[c] || 0) >= 0.5) })).filter((x) => x.some).sort((x, y) => y.max - x.max) : [];
      return row('ot-bk', otToggle(b, label), (q) => otGet(q.c, id)) + cats.map((x) => tmPnlSubRow(x.c, cols.map((q) => ({ value: q.c.cats[x.c] || 0, cls: q.cls || '' })), D.now.key)).join(''); };
    const head = `<tr><th scope="col" class="tm-l">EUR</th>${cols.map((q) => `<th scope="col" class="num ${q.cls || ''}">${q.act ? `<button type="button" class="tm-hb" data-act="tm-month" data-m="${q.act}">${esc(q.h)}</button>` : esc(q.h)}${q.sub ? `<small>${esc(q.sub)}</small>` : ''}</th>`).join('')}</tr>`;
    const body = OT_ROWS.filter(([id]) => id !== 'in.direct' || cols.some((q) => otGet(q.c, id))).map(([id, label, cls]) => (id === 'h' ? group(label) : cls === 'ot-bk' ? bucket(id, label) : id === 'left' ? leftRow(label) : row(cls, label, (q) => otGet(q.c, id)))).join('') + `<tr class="tm-g"><th scope="rowgroup" class="tm-l">${otToggle('metrics', 'Metrics')}</th><td colspan="${cols.length}"></td></tr>` + (open.metrics ? OT_METRICS.map(([label, m, show]) => row('', label, (q) => (q.c ? q.c.metrics[m] : null), show)).join('') : '');
    return `<div class="tm-w ot-w"><table class="tm-t ot-t"><thead>${head}</thead><tbody>${body}</tbody></table></div>`;
  }
  const otShow = (f) => (v) => (v == null ? '<span class="muted">–</span>' : f(v)), otCount = otShow((v) => String(Math.round(v * 10) / 10));
  const OT_METRICS = [['Saving rate', 'rate', otShow(pctS)], ['Months of cushion', 'cushion', otCount], ['Per day at home', 'perHome', tmNum], ['Days away', 'awayDays', otCount], ['Spent while away', 'awaySum', tmNum], ['Grocery trips', 'groceryTrips', otCount], ['Average grocery ticket', 'groceryAvg', tmNum], ['Eating-out times', 'eatingTimes', otCount], ['Average eating-out ticket', 'eatingAvg', tmNum]];

  // ---- Actuals: each month, then averages and totals ----
  const otClosed = () => D.complete.filter((k) => k >= book().first), otYear = () => otClosed().filter((k) => k.slice(0, 4) === D.now.key.slice(0, 4)).concat(D.now.key), otFiscal = () => otClosed().filter((k) => fyOf(k) === fyOf(D.now.key)).concat(D.now.key);
  function otActualCols() {
    const th = D.now.key, closed = otClosed(); const cs = closed.map((k) => ({ c: pl(k), h: monCode(k, 'A'), act: k })); cs.push({ c: pl(th), h: monCode(th, 'C'), cls: 'tm-now', act: th }); if (!closed.length) return cs;
    const col = (h, sub, ks, avg) => ({ c: book().period(ks, avg), h, sub, cls: avg ? 'tm-u ot-sum' : 'tm-u' }); const n = (ks) => `${ks.length} month${ks.length > 1 ? 's' : ''}`;
    return cs.concat([col('Average', 'last ' + n(closed.slice(-6)), closed.slice(-6), true), col(th.slice(0, 4), n(otYear()), otYear()), col('FY' + String(fyOf(th)).slice(2), n(otFiscal()), otFiscal()), col('Total', 'last ' + n(closed.slice(-12)), closed.slice(-12))]);
  }
  // support to parents this year, against its ceiling
  function famCard() {
    const y = D.today.slice(0, 4), mr = +S.plan.marginalRate || 0, { paid, cap, room, saved } = book().support(y, mr); if (!paid && !cap) return '';
    const line = (l, v, tot) => `<tr class="${tot ? 'tot' : ''}"><th class="tm-l">${l}</th><td class="num">${tmNum(v, tot)}</td></tr>`;
    return foldCard('family', 'Family and tax', eurT(paid), `to parents in ${y}${cap ? ` · ${eurT(room)} room left` : ''}`, `<table class="tm-t ot-t w-kv"><tbody>${line('Paid this year', paid)}${cap ? line('Ceiling', cap) + line('Room left', room) : ''}${line(`Tax saved at ${Math.round(mr * 100)}%`, saved, true)}</tbody></table>`);
  }

  // what you pay each month, the dearest first, and how each price moved in the last 12 months. The contracts that ended are folded under them
  function contractsCard() {
    const X = book().contracts(); if (!X.items.length) return ''; const c2 = (v) => frNum(v, 2), name = (x) => `${esc(payeeName(x.name))}${x.ref ? ` <span class="muted nw">${esc(x.ref)}</span>` : ''}`;
    const note = (x) => (x.lower != null ? `Last bill ${c2(x.lower)}` : x.peak ? `${eur(x.peak.amount)} one-off in ${ML(x.peak.month).slice(0, 3)}` : esc(x.cat)), under = (x) => (x.price == null ? 'first bill' : x.was == null ? '' : changeH(x.price - x.was, true));
    const row = (x) => `<li class="ct-r"><span class="ct-n">${name(x)}${x.tag === 'new' ? ' <span class="tag tag-a">New</span>' : ''}<small>${note(x)}</small></span><span class="ct-v${x.price == null ? ' muted' : ''}"><b class="num">${c2(x.price == null ? x.first : x.price)}</b>${under(x) ? `<small>${under(x)}</small>` : ''}</span></li>`;
    return `<section class="card" id="contracts"><div class="card-h"><h2>Contracts</h2><p class="muted sm"><b class="ink">${eur(X.month)}</b> a month · <b class="ink">${eur(X.year)}</b> a year${X.unknown ? ` · ${X.unknown} new not counted` : ''}</p></div><ul class="ct-l">${X.live.map(row).join('')}</ul>${X.ended.length ? `<details class="ct-e" data-k="ctend"${ui.dOpen.ctend ? ' open' : ''}><summary><span>${X.ended.length} ended</span><span class="num"><span class="pos">▼ −${eur(X.stopped)}</span> <span class="muted">a month</span></span></summary><ul class="ct-l">${X.ended.map((x) => `<li class="ct-r"><span class="ct-n">${name(x)}<small>${esc(x.cat)}</small></span><span class="ct-v muted"><span class="num">${c2(x.price)}</span><small>${fmtDate(x.last.date)}</small></span></li>`).join('')}</ul></details>` : ''}</section>`;
  }
  // a small graph a habit, in euros a month: the last three months against the average before them
  function habitChart(h) {
    const W = chW('quarter'), H = ch('h-mini'), B = ch('foot'), ms = h.months, hi = Math.max(1, h.was, ...ms.map((m) => m.amount)), y = (v) => 6 + (H - B - 6) * (hi - v) / hi, slot = W / ms.length, bw = chBarW(slot);
    return chSvg(W, H, ms.map((m, i) => chFade(chBar(slot * (i + 0.5), bw, y(0), y(m.amount), m.recent ? 'var(--ch-main)' : 'var(--ch-in)'), m.away ? 'ch-off' : '')).join('') + chRule(0, W, y(0), y(0), 'base') + chRule(0, W, y(h.was), y(h.was), 'ch-dash') + svgT(0, H - ch('cap'), ML(ms[0].k).slice(0, 3), 'axis', 'start') + svgT(W, H - ch('cap'), ML(ms[ms.length - 1].k).slice(0, 3), 'axis', 'end'), ms.map((m) => `${ML(m.k)} ${eurT(m.amount)}`).join(', '));
  }
  function habitsCard() {
    const ks = otClosed().slice(-12); if (ks.length < 6) return ''; const H = book().habits(ks); if (!H.length) return '';
    return `<section class="card" id="habits"><div class="card-h"><h2>Monthly habits</h2>${chKey([['var(--ch-main)', ((n) => `Last ${n} months${H[0].months.slice(-n).some((m) => m.away) ? ' at home' : ''}`)(H[0].months.filter((m) => m.recent).length)], ['var(--ink-2)', 'Before', 'dash']].concat(H[0].months.some((m) => m.away) ? [['var(--ch-in)', 'Mostly away', 'faint']] : []))}</div><div class="hb-g">${H.map((h) => `<button type="button" class="hb" data-act="hb" data-m="${ks[ks.length - 1]}" data-c="${esc(h.cat || '')}"><span class="hb-n">${esc(h.cat || `Purchases under ${h.under} €`)}</span><span class="hb-v"><b>${eur(h.now)}</b>${h.change == null ? '<span class="br-c muted">as before</span>' : changeH(h.now - h.was, true, h.change)}</span>${habitChart(h)}<span class="hb-d">${whyTxt(h.why, 'before')}</span></button>`).join('')}</div></section>`;
  }

  function vTime() {
    if (!D.keys.length) return emptyState();
    return `${ocCard()}
      <section class="card" id="sec-table"><div class="card-h"><h2>By month</h2></div>${otTable(otActualCols())}</section>${habitsCard()}${contractsCard()}${famCard()}`;
  }
  // a table opens on the current month
  const toNow = (w) => { const nc = w && w.querySelector('thead th.tm-now'); if (nc) w.scrollLeft = Math.max(0, nc.offsetLeft + nc.offsetWidth - w.clientWidth); };
  after.time = () => {
    const w = document.querySelector('#sec-table .ot-w'), nc = w && w.querySelector('thead th.tm-now'); if (!nc) return;
    const ths = [...w.querySelectorAll('thead th')], act = ths.slice(1, ths.indexOf(nc) + 1), need = (w.clientWidth - ths[0].offsetWidth) / act.length; if (act[0].offsetWidth < need) act.forEach((t) => { t.style.minWidth = need + 'px'; }); toNow(w);
  };
  document.addEventListener('click', (ev) => {
    const insidePicker = ev.target.closest('.oc-pop');
    if (!insidePicker && ui.ocMenu) { ui.ocMenu = false; render(); }
    const b = ev.target.closest('[data-ot]'); if (!b) return; const a = b.dataset.ot, v = b.dataset.v;
    const o = ocS();
    if (a === 'oc-n') { o.n = +v; render(); return; }
    if (a === 'oc-at') { o.at = o.at === v ? null : v; render(); return; }
    if (a === 'oc-menu') { ui.ocMenu = !ui.ocMenu; render(); return; }
    if (a === 'oc-only') { ocShow(v); render(); return; }
    if (a === 'oc-plan') { ui.view = 'forecast'; ui.fcTab = 'res'; ocShow(v); render(); window.scrollTo(0, 0); return; } // from an account to its plan
    if (a === 'acc') { if (ui.view !== 'time') { ocShow('a:' + v); ocS().at = null; ui.sect = 'sec-chart'; render(); } return; }
    if (!['tab', 'bk-open'].includes(a)) return;
    if (a === 'tab') ui.fcTab = v; else { const op = otOpen(); op[v] = !op[v]; }
    render();
  });
  window.addEventListener('resize', () => { if (ui.view === 'time') after.time(); });
