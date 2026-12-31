'use strict';
  // ---------- Over time: money in, costs and habits by month. Every figure comes from the engine, for one month or for several; this page only shows them ----------
  const OT_ROWS = [['h', 'Money in'], ['in.pay', 'Net pay'], ['in.bonus', 'Bonus'], ['in.other', 'Other'], ['in.total', 'Money in', 'tot'],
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
    const body = OT_ROWS.map(([id, label, cls]) => (id === 'h' ? group(label) : cls === 'ot-bk' ? bucket(id, label) : id === 'left' ? leftRow(label) : row(cls, label, (q) => otGet(q.c, id)))).join('') + `<tr class="tm-g"><th scope="rowgroup" class="tm-l">${otToggle('metrics', 'Metrics')}</th><td colspan="${cols.length}"></td></tr>` + (open.metrics ? OT_METRICS.map(([label, m, show]) => row('', label, (q) => (q.c ? q.c.metrics[m] : null), show)).join('') : '');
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
    const y = D.today.slice(0, 4), paid = 0 - C.sum(book().entries.filter((e) => e.kind === 'cost' && e.category === 'Support for parents' && e.date.slice(0, 4) === y && e.amount < 0), (e) => e.amount); const cap = +S.settings.parentsLimit || 0, mr = +S.plan.marginalRate || 0; if (!paid && !cap) return '';
    const line = (l, v, tot) => `<tr class="${tot ? 'tot' : ''}"><th class="tm-l">${l}</th><td class="num">${tmNum(v, tot)}</td></tr>`;
    return foldCard('family', 'Family and tax', eurT(paid), `to parents in ${y}${cap ? ` · ${eurT(Math.max(0, cap - paid))} room left` : ''}`, `<table class="tm-t ot-t w-kv"><tbody>${line('Paid this year', paid)}${cap ? line('Ceiling', cap) + line('Room left', Math.max(0, cap - paid)) : ''}${line(`Tax saved at ${Math.round(mr * 100)}%`, (cap ? Math.min(paid, cap) : paid) * mr, true)}</tbody></table>`);
  }

  // the regular payments of the engine, rent aside, with your Keep or Cancel. A choice made under an older label of the same payment still counts
  const subKey = (t) => C.merchant(t).toUpperCase().replace(/\s+/g, ' ').slice(0, 40) + (/MOTIF:\s*(\S+)/.exec((t.det || []).join(' ')) || ['', ''])[1];
  const subsInfo = () => { const R = S.settings.reviewed || {}; return book().regular().filter((x) => x.active && x.cat !== 'Rent').map((x) => { const ks = [...new Set(x.lines.map(subKey))].reverse(), k = ks.find((y) => R[y]) || ks[0]; return { ...x, k, mark: R[k] || '' }; }); };
  function subsCard() {
    if (!D.keys.length) return '';
    const act = subsInfo();
    const yearT = C.sum(act, (x) => x.yearly); const sv = act.filter((x) => x.mark === 'cancel');
    const spark = (p) => { if (p.length < 2) return ''; const vs = p.map((x) => -x.amt); const mx = Math.max(...vs), mn = Math.min(...vs); if (mx - mn < 0.01) return `<span class="muted sm">steady</span>`; return `<span class="sub-h sm">${p.slice(-4).map((x) => eur(-x.amt, 2)).join(' → ')}</span>`; };
    return foldCard('subs', 'Subscriptions and direct debits', eurT(yearT), `a year · ${act.length} active · rent not included${sv.length ? ` · marked to cancel: ${eur(C.sum(sv, (x) => x.yearly))} a year` : ''}`, `
      <div class="tbl-w"><table class="tbl subs"><thead><tr><th>Payment</th><th class="num">Amount</th><th class="num">A year</th><th>Next</th><th>Price history</th><th class="act">Review</th></tr></thead><tbody>
      ${act.map((x) => `<tr class="${x.mark === 'cancel' ? 'sub-x' : ''}"><td><b>${esc(C.titleCase(x.name).trim() || x.cat)}</b><div class="muted sm">${esc(x.cat)} · ${x.every === 'month' ? `monthly, ${ord(+x.last.date.slice(8))}` : 'yearly'}${x.cat === 'Subscriptions' ? ' · <span class="tag tag-a">subscription</span>' : ''}</div></td>
        <td class="num ${x.amt > x.prev * 1.08 && x.amt - x.prev >= 3 ? 'warn-t' : ''}">${eur(x.amt, 2)}</td><td class="num">${eur(x.yearly)}</td><td class="sm">${fmtDate(x.next)}</td><td>${spark(x.lines)}</td>
        <td class="act"><div class="seg-ctl sm-seg"><button type="button" class="${x.mark === 'keep' ? 'on' : ''}" data-act="sub-mark" data-v="${esc(x.k)}" data-m="keep">Keep</button><button type="button" class="${x.mark === 'cancel' ? 'on' : ''}" data-act="sub-mark" data-v="${esc(x.k)}" data-m="cancel">Cancel</button></div></td></tr>`).join('') || '<tr><td colspan="6" class="muted">No regular payments found yet.</td></tr>'}
      </tbody></table></div>
`);
  }

  function vTime() {
    if (!D.keys.length) return emptyState();
    return `${ocCard()}
      <section class="card" id="sec-table"><div class="card-h"><h2>By month</h2></div>${otTable(otActualCols())}</section>${subsCard()}${famCard()}`;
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
    if (a === 'oc-menu') { ui.ocMenu = ui.ocMenu === v ? null : v; render(); return; }
    if (a === 'oc-only') { ocShow(v); render(); return; }
    if (a === 'oc-pick') { o.sel = o.sel.includes(v) ? (o.sel.length > 1 ? o.sel.filter((x) => x !== v) : o.sel) : o.sel.concat(v); ui.ocMenu = null; render(); return; }
    if (a === 'acc') { if (ui.view !== 'time') { ocShow('a:' + v); ocS().at = null; ui.sect = 'sec-chart'; render(); } return; }
    if (!['tab', 'bk-open'].includes(a)) return;
    if (a === 'tab') ui.fcTab = v; else { const op = otOpen(); op[v] = !op[v]; }
    render();
  });
  window.addEventListener('resize', () => { if (ui.view === 'time') after.time(); });
