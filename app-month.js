'use strict';
  // ---------- Month: one month, closed or in progress, against the usual one; then its transactions ----------
  // #add opens the form for a new entry
  function intake(hash) { if (!/^#?add(-|$)/.test(String(hash || ''))) return false; ui.view = 'report'; ui.month = null; ui.focusAdd = true; try { history.replaceState(null, '', '#report'); } catch (e) { location.hash = 'report'; } return true; }
  // regular payments seen last month (rent, bills, subscriptions), placed in this month
  function dueThisMonth(N) {
    const r = N.r; const fromD = +r.from.slice(8);
    const dim = (ym) => new Date(+ym.slice(0, 4), +ym.slice(5, 7), 0).getDate();
    const at = (d) => { const ym = d >= fromD ? r.from.slice(0, 7) : r.to.slice(0, 7); return `${ym}-${String(Math.min(d, dim(ym))).padStart(2, '0')}`; };
    const rec = D.lastKey ? C.detectRecurring(D.txs.filter((t) => t.kind === 'cost'), D.lastKey, 4).filter((x) => C.budgetMonth(x.lastDate, S.settings.monthStart) === D.lastKey) : [];
    const items = rec.map((x) => ({ date: at(x.day), name: C.titleCase(x.name), sub: x.cat, amt: -x.last }));
    // check each one against the lines already imported for this month (a file that stops mid-month included)
    const got = D.txs.filter((t) => t.month === N.key); const used = new Set(); const seenTo = book().mainTo || '';

    items.forEach((x) => {
      const m = got.find((t) => !used.has(t.id) && t.cat === x.sub && Math.abs(t.amt - x.amt) <= Math.max(2, Math.abs(x.amt) * 0.15) && fold(C.titleCase(C.merchant(t))) === fold(x.name));
      if (m) { used.add(m.id); x.paid = { date: m.date, amt: m.amt }; } else if (x.date && seenTo && x.date <= seenTo) x.late = true;
    });
    // second pass, for bills whose amount moves each month (a phone line, electricity): a line from the same payee left over pays the unpaid bill closest to it in amount
    got.filter((t) => !used.has(t.id) && t.amt < 0).forEach((t) => {
      const nm = fold(C.titleCase(C.merchant(t))); let best = null;
      items.forEach((x) => { if (x.paid || x.sub !== t.cat || fold(x.name) !== nm) return; if (!best || Math.abs(t.amt - x.amt) < Math.abs(t.amt - best.amt)) best = x; });
      if (best) { used.add(t.id); best.paid = { date: t.date, amt: t.amt }; delete best.late; }
    });
    items.sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999') || a.amt - b.amt);
    const left = items.filter((x) => x.amt < 0 && !x.paid && (!x.date || x.date >= D.today || x.late));
    return { items, leftSum: C.sum(left, (x) => -x.amt), leftN: left.length };
  }
  function dueRow(x) { const done = !!x.paid; const diff = done && Math.abs(x.paid.amt - x.amt) >= 0.5; const st = done ? `<span class="ok">${icon('check', 'sm')} ${x.amt < 0 ? 'paid' : 'received'} ${fmtDate(x.paid.date)}${diff ? `: ${eur(Math.abs(x.paid.amt), 2)} instead of ${eur(Math.abs(x.amt), 2)}` : ''}</span>` : x.late ? '<span class="warn-t">not on your statements yet</span>' : x.date && x.date < D.today ? 'probably paid' : 'to come';
            return `<li class="txr ${done ? 'past' : ''}"><div class="tx-d">${done ? fmtDate(x.paid.date) : x.date ? fmtDate(x.date) : 'Plan'}</div><div class="tx-m"><div class="tx-n">${esc(x.name)}</div><div class="tx-s">${esc(x.sub)} · ${st}</div></div><div class="tx-a num ${x.amt > 0 ? 'pos' : ''}">${eurL(done ? x.paid.amt : x.amt, 2)}</div></li>`; }
  // Shared P&L subcategory row: Month → Statement and Over time → Actuals use the same markup and styling.
  const tmPnlSubRow = (cat, cells, month) => `<tr class="ot-sub"><th scope="row" class="tm-l"><button type="button" class="lnk" data-act="cf-cell" data-m="${esc(month || '')}" data-c="${esc(cat)}">${esc(cat)}</button></th>${cells.map((x) => `<td class="num ${x.cls || ''}"${x.style ? ` style="${x.style}"` : ''}>${tmNum(x.value)}</td>`).join('')}</tr>`;
  // steering: the figure left to spend, then one bar split into spent, bills still due and left
  function steerBar(spent, due, left, aria, centre) {
    const tot = Math.max(1, spent + due + Math.max(0, left)); const pc = (v) => (Math.max(0, v) / tot * 100).toFixed(2) + '%';
    const neg = left < 0;
    return `<div class="sb"><div class="sb-v ${neg ? 'neg' : ''}">${esc(centre[0])}</div><div class="sb-l">${neg ? 'over the usual month' : esc(centre[1])}</div>
      <div class="sb-bar" role="img" aria-label="${esc(aria)}"><i style="width:${pc(spent)};background:var(--s1)"></i><i style="width:${pc(due)};background:var(--s4)"></i><i style="width:${pc(left)};background:var(--s3)"></i></div>
      <div class="legend sb-k"><span class="lg"><span class="lg-box" style="background:var(--s1)"></span>Spent ${eur(spent)}</span><span class="lg"><span class="lg-box" style="background:var(--s4)"></span>Bills due ${eur(due)}</span><span class="lg"><span class="lg-box" style="background:var(--s3)"></span>Left ${eur(Math.max(0, left))}</span></div></div>`;
  }
  function vReport() {
    if (!D.keys.length) return emptyState() + sheetHtml();
    const key = sharedMonth(); const closed = D.complete.includes(key), isNow = key === D.now.key; const A = pl(key), U = usualOf(key), codeA = cycleCode(key);
    const uB = (id) => (U ? (U.buckets.find((b) => b.id === id) || {}).amt : null); const uC = (c) => (U ? (U.cats.find((x) => x.cat === c) || {}).amt : null);
    const uMoney = U ? U.spendable : null, uCosts = U ? U.costs : null, uLeft = U ? U.spendable - U.costs : null;
    // one-off income (a gift, a sale) is in Money in but not in the saving rate
    const wf = A.oneoff, rateA = A.rate;
    // 2. steering, current cycle only
    let steer = '';
    if (isNow) {
      const N = D.now; const d = dueThisMonth(N); const dueL = d.items.filter((x) => x.amt < 0 && !x.paid && (!x.date || x.date >= D.today || x.late) ); const dueSum = C.sum(dueL, (x) => -x.amt);
      const spent = A.cost.total; const left = (uCosts || 0) - spent - dueSum; const daysLeft = Math.max(0, N.total - N.day); const perDay = daysLeft > 0 ? left / daysLeft : null;
      const DIs = dayInfo(key); const pace = N.day >= 7 && DIs.homeDays ? DIs.homeSum / DIs.homeDays : null; /* from day 7: day-to-day at home per day, so a trip does not inflate it */ const track = pace != null ? spent + dueSum + pace * daysLeft : null;
      const pair = (l, v, sub, cls) => `<div class="sv"><span class="sv-l">${l}</span><b class="num sv-v ${cls || ''}">${v}</b><span class="sv-s">${sub || ''}</span></div>`;
      ui.mTrack = track; ui.mDue = dueSum; ui.mDueHtml = d.items.filter((x) => !x.paid).map(dueRow).join(''); const li = (l, v) => `<li><span>${l}</span><b class="num">${v}</b></li>`;
      steer = `<section class="card" id="steer"><div class="card-h"><h2>Steering</h2><span class="muted sm">${esc(codeA)}</span></div>
        ${steerBar(spent, dueSum, left, `Costs ${eurT(spent)} so far, bills still due ${eurT(dueSum)}, ${left >= 0 ? eurT(left) + ' left to spend' : eurT(-left) + ' over the usual month'}.`, [eur(Math.abs(left)), 'left to spend'])}
        <hr class="st-hr"><ul class="st-l">${(left < 0 ? li('Usual per day', uCosts && N.total ? eur(uCosts / N.total) : '–') : li('Left per day', perDay == null ? '–' : eur(perDay)))}${li('Days left', `${daysLeft} out of ${N.total}`)}</ul>
        <details class="st-due"${ui.stDueOpen ? ' open' : ''}><summary><span>Bills still due · ${dueL.length}</span><b class="num">${eur(dueSum)}</b></summary><ul class="tx due">${dueL.length ? dueL.map(dueRow).join('') : '<li class="muted sm pad">Nothing left to come.</li>'}</ul></details></section>`;
    }
    // 3. waterfall: money in, one step per bucket, left over
    const steps = [{ l: 'Money in', v: A.in.total, t: 'total' }].concat(C.BUCKET6.map(([b, n]) => ({ l: n, v: Math.abs(A.cost[b] || 0), t: (A.cost[b] || 0) >= 0 ? 'down' : 'up' })).filter((x) => x.v >= 0.5), [{ l: 'Left over', v: A.left, t: 'total' }]);
    const bridge = `<section class="card"><div class="card-h"><h2>From money in to left over</h2><span class="muted sm">${esc(codeA)}, EUR</span></div>${bridgeSvg(steps, `Money in ${eurT(A.in.total)}, costs ${eurT(A.cost.total)}, left over ${eurT(A.left)}.`, isNow ? 540 : 0, isNow ? 300 : 0)}</section>`;
    // 4. the statement: Actual | Usual
    const open = ui.bkOpen || (ui.bkOpen = {});
    const row = (cls, label, a, u) => `<tr class="${cls}"><th scope="row" class="tm-l">${label}</th><td class="num">${tmNum(a, cls === 'tot')}</td><td class="num tm-u">${tmNum(u, cls === 'tot')}</td></tr>`;
    const grp = (l) => `<tr class="tm-g"><th scope="rowgroup" class="tm-l">${l}</th><td colspan="2"></td></tr>`;
    const catRows = (b) => {
      const names = new Set(); Object.keys(A.cats).concat(U ? U.cats.map((c) => c.cat) : []).forEach((c) => { if ((C.bucket6Of(c) || 'lifestyle') === b) names.add(c); });
      const rows = [...names].map((c) => ({ c, a: A.cats[c] || 0, u: uC(c) })).filter((x) => Math.abs(x.a) >= 0.5 || Math.abs(x.u || 0) >= 0.5).sort((x, y) => Math.max(y.a, y.u || 0) - Math.max(x.a, x.u || 0));
      const out = rows.map((x) => tmPnlSubRow(x.c, [{ value: x.a }, { value: x.u, cls: 'tm-u' }], key));
      const rest = (tot, get) => (tot == null ? null : tot - C.sum(rows, get)); const oa = rest(A.cost[b], (x) => x.a), ou = U ? rest(uB(b), (x) => x.u || 0) : null;
      if (Math.abs(oa || 0) >= 0.5 || Math.abs(ou || 0) >= 0.5) out.push(row('ot-sub', 'Other', oa, ou));
      return out.join('');
    };
    const bucketRows = C.BUCKET6.map(([b, n]) => { const o = !!open[b]; return row('ot-bk', `<button type="button" class="bk-t" data-act="bk-open" data-v="${b}" aria-expanded="${o}">${icon(o ? 'chevD' : 'chevR', 'sm')}${esc(n)}</button>`, A.cost[b], uB(b)) + (o ? catRows(b) : ''); }).join('');
    const wentRows = assetRows().filter(([k]) => k === 'cash' || Math.abs(A.assets[k] || 0) >= 0.5).map(([k, n]) => row('', esc(n), A.assets[k] || 0, null)).join('');
    const stmt = `<div class="tm-w ot-w m-w"><table class="tm-t ot-t m-t"><thead><tr><th scope="col" class="tm-l">EUR</th><th class="num${closed ? '' : ' tm-now'}" scope="col">${esc(codeA)}</th><th class="num tm-u" scope="col">Usual</th></tr></thead><tbody>`
      + grp('Money in') + row('', 'Net pay', A.in.pay, U ? U.pay : null) + row('', 'Bonus', A.in.bonus, U ? 0 : null) + row('', C.otherIncomeCats().length > 1 ? 'Other income' : 'Other', A.in.other - A.in.direct, U ? U.other : null) + (C.otherIncomeCats().length > 1 ? C.otherIncomeCats().filter((c) => Math.abs(A.inCats[c]) >= 0.5).map((c) => row('sub', `<span class="muted">&nbsp;&nbsp;${esc(c)}</span>`, A.inCats[c], null)).join('') : '') + (A.in.direct ? row('', 'Straight to savings', A.in.direct, U ? 0 : null) : '') + (wf ? row('sub', '<span class="muted">&nbsp;&nbsp;of which one-off</span>', wf, null) : '') + row('tot', 'Money in', A.in.total, uMoney)
      + grp('Costs') + bucketRows + row('tot', 'Costs', A.cost.total, uCosts)
      + row('tot', 'Left over', A.left, uLeft)
      + grp('Where it went') + wentRows + (Math.abs(A.lent) >= 0.5 ? row('', `Lent to ${esc(book().loans.map((l) => l.name).join(', '))}`, A.lent, null) : '') + (Math.abs(A.elsewhere) >= 0.5 ? row('', 'Other side not here', A.elsewhere, null) : '') + row('tot', 'Total', A.assets.total + A.lent + A.elsewhere, null) + '</tbody></table></div>';
    const statement = `<section class="card" id="statement"><div class="card-h"><h2>Statement</h2><button type="button" class="info" data-act="info" data-v="stmt" aria-label="How this is worked out" aria-expanded="${!!ui.info}">${icon('info', 'sm')}</button></div>${ui.info === 'stmt' ? `<p class="sm muted">Usual month: median of the last ${U ? U.n : 0} closed months, without days away, one-offs and the bonus.</p>` : ''}${stmt}</section>`;
    // 5. day to day
    const DI = dayInfo(key); const series = []; if (DI.usual) series.push({ vals: DI.usual, color: 'var(--s4)', w: 2, end: 'Usual' }); series.push({ vals: DI.cum, color: 'var(--s1)', w: 2, end: codeA, above: true });
    const flexA = C.sum(['everyday', 'lifestyle', 'trips'], (b) => A.cost[b] || 0); const chartT = C.sum(DI.vals, (x) => x); const gapT = Math.abs(chartT - flexA) > 1;
    const tie = gapT ? `<button type="button" class="tie-dot" data-act="info" data-v="tie" aria-label="Chart and statement differ" aria-expanded="${ui.info === 'tie'}"></button>` : '';
    const tieP = gapT && ui.info === 'tie' ? `<ul class="st-l tie-l"><li><span>Chart</span><b class="num">${eur(chartT)}</b></li><li><span>Statement</span><b class="num">${eur(flexA)}</b></li></ul>` : '';
    const daily = DI.vals.some((v) => v > 0) ? `<section class="card" id="daily"><div class="card-h"><h2>Day to day</h2>${tie}<span class="muted sm">${DI.awayIx.size ? 'Line at home; days away lighter' : 'Everyday, lifestyle and trips, EUR'}</span></div>${tieP}${dayStripSvg(DI.vals, DI.awayIx, DI.rg.from, `Everyday, lifestyle and trips spending for each day of ${codeA}: ${eurT(C.sum(DI.vals, (x) => x))} in total.`)}${DI.cum.filter((v) => v != null).length >= 3 ? dayLineSvg({ n: DI.n, start: DI.rg.from, today: DI.open ? DI.upTo : null, series, aria: `Running total of everyday, lifestyle and trips spending on days at home: ${eurT(DI.cum[DI.upTo] || 0)} so far${DI.usual ? ` against ${eurT(DI.usual[DI.upTo] || 0)} in a usual month` : ''}.` }) : ''}</section>` : '';
    // 6. metrics
    const MC = book().counts(key), MU = book().usualCounts(key); const MS = { now: [MC.groceries.n, MC.groceries.avg, MC.eating.n, MC.eating.avg], usual: [MU.groceries.n, MU.groceries.avg, MU.eating.n, MU.eating.avg] }; const mN = (v, isEur) => (v == null ? '<span class="muted">–</span>' : isEur ? tmNum(v) : String(Math.round(v * 10) / 10));
    const mr = (l, a, u, cls) => `<tr class="${cls || ''}"><th scope="row" class="tm-l">${l}</th><td class="num">${a}</td><td class="num tm-u">${u}</td></tr>`;
    const mg = (l) => `<tr class="tm-g"><th scope="rowgroup" class="tm-l">${l}</th><td colspan="2"></td></tr>`;
    const uRate = uMoney > 0 && uLeft != null ? uLeft / uMoney : null;
    const extra = isNow && steer ? mg('This cycle') + mr('On track for', ui.mTrack == null ? '<span class="muted">–</span>' : tmNum(ui.mTrack), '<span class="muted">–</span>') + mr(`<button type="button" class="lnk" data-act="go-due">Bills still due</button>`, tmNum(ui.mDue || 0), '<span class="muted">–</span>') : '';
    const metrics = `<section class="card" id="metrics"><div class="card-h"><h2>Metrics</h2><span class="muted sm">Against the usual month</span></div><div class="tm-w ot-w m-w"><table class="tm-t ot-t m-t"><thead><tr><th scope="col" class="tm-l">EUR</th><th class="num${closed ? '' : ' tm-now'}" scope="col">${esc(codeA)}</th><th class="num tm-u" scope="col">Usual</th></tr></thead><tbody>`
      + mg('Key figures') + mr('Saving rate', pctS(rateA), uRate == null ? '–' : pctS(uRate), 'tot')
      + extra + mg('Day to day') + mr('Per day at home', DI.perHome == null ? '<span class="muted">–</span>' : tmNum(DI.perHome), DI.uPerHome == null ? '<span class="muted">–</span>' : tmNum(DI.uPerHome)) + mr('Days away', String(DI.awayDays), '<span class="muted">–</span>') + mr('Spent while away', tmNum(DI.awaySum), '<span class="muted">–</span>') + mg('Food') + mr('Grocery trips', mN(MS.now[0]), mN(MS.usual[0])) + mr('Average grocery ticket', mN(MS.now[1], true), mN(MS.usual[1], true)) + mr('Eating-out times', mN(MS.now[2]), mN(MS.usual[2])) + mr('Average eating-out ticket', mN(MS.now[3], true), mN(MS.usual[3], true))
      + `</tbody></table></div>${isNow && ui.dueOpen ? `<ul class="tx due">${ui.mDueHtml || '<li class="muted sm pad">Nothing left to come.</li>'}</ul>` : ''}</section>`;
    // 7. flags, each linking to its lines
    const fl = []; const flag = (txt, attrs) => fl.push(`<li><button type="button" class="flag-r" ${attrs}><span class="grow">${esc(txt)}</span>${icon('chevR', 'sm')}</button></li>`);
    const todo = D.txs.filter((t) => t.month === key && t.cat === 'To classify').length; if (todo) flag(`${todo} line${todo > 1 ? 's' : ''} to classify`, `data-act="now-todo" data-m="${key}"`);
    const gone = [...new Set(book().month(key).todo.filter((t) => t.kind === 'file-missing').map((t) => accName(t.account)))]; if (gone.length) fl.push(`<li><a class="flag-r" href="#update"><span class="grow">${esc('Missing bank file: ' + gone.join(', '))}</span>${icon('chevR', 'sm')}</a></li>`);
    if (A.late.length) flag(`${A.late.length} late line${A.late.length > 1 ? 's' : ''} from ${[...new Set(A.late.map((e) => ML(e.late)))].join(', ')}, ${eurT(Math.abs(C.sum(A.late, (e) => e.amount)))}`, `data-act="flag-q" data-m="${key}" data-q="from closed month"`);
    const flags = fl.length ? `<section class="card" id="flags"><div class="card-h"><h2>To look at</h2></div><ul class="flags">${fl.join('')}</ul></section>` : '';
    const lock = isClosed(key) ? `<div class="lockbar"><span class="sm muted">${icon('check', 'sm')} Closed. Late lines count in the current month.</span><button type="button" class="btn-ghost" data-act="reopen" data-v="${key}">Reopen</button></div>` : '';
    return `<div class="mbar" id="mbar"><div class="mbar-in" role="group" aria-label="Cycle">${periodBarHtml(key)}</div></div>${lock}${steer ? `<div class="m-half">${steer}${bridge}</div>` : bridge}<div class="m-grid"><div class="m-main">${statement}</div><div class="m-side">${metrics}</div></div>${flags}${daily}${sheetHtml()}${moveHtml()}`;
  }
  const periodBarHtml = (key) => { const ks = cycleKeys(); const i = ks.indexOf(key); return `<button type="button" class="btn-icon" data-act="per" data-v="-1" aria-label="Previous cycle" ${i <= 0 ? 'disabled' : ''}>${icon('chevL')}</button><b>${esc(cycleCode(key))}</b><button type="button" class="btn-icon" data-act="per" data-v="1" aria-label="Next cycle" ${i >= ks.length - 1 ? 'disabled' : ''}>${icon('chevR')}</button>`; };
  // the slim bar shows once the page header has scrolled out of view; the quick-add sheet takes focus when it opens
  after.report = () => {
    const bar = document.getElementById('mbar'), hd = document.querySelector('.ph');
    if (bar && hd && 'IntersectionObserver' in window) { if (window.__mbarIO) window.__mbarIO.disconnect(); window.__mbarIO = new IntersectionObserver(([e]) => { bar.classList.toggle('on', !e.isIntersecting); }, { rootMargin: '-1px 0px 0px 0px' }); window.__mbarIO.observe(hd); }
    if (ui.focusAdd) { ui.focusAdd = false; ui.sheetOpen = true; ui.sheetFocus = true; render(); return; }
    if (ui.sheetFocus) { ui.sheetFocus = false; const a = document.getElementById('e-amt'); if (a) a.focus(); }
  };
  // the shared empty, loading and error states for pages that need statements
  function emptyState() {
    if (sync === 'starting') return stateHtml('load', 'Opening your ledger…', 'Reading your saved data. This takes a few seconds.');
    if (sync === 'error') return stateHtml('err', 'Your data could not be opened or saved', 'Nothing is lost. Reload the page to try again.');
    return stateHtml('none', 'Nothing here yet', 'Add a bank file, or import a backup.', `<div class="row wrap"><a class="btn" href="#update">${icon('import', 'sm')} Add a bank file</a><a class="btn-sm" href="#setup">Import a backup</a></div>`);
  }


  // search: accent- and case-blind, every word must match somewhere; amounts match 12,50 / 12.50 / 12.5 / -12
  const qNorm = (x) => String(x == null ? '' : x).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  function qMatch(q, fields, amt) {
    const hay = qNorm(fields.join(' ')); const a = Math.abs(+amt || 0); const am = [a.toFixed(2), a.toFixed(2).replace('.', ','), String(a), String(a).replace('.', ',')];
    return qNorm(q).split(/\s+/).filter(Boolean).every((w) => {
      const n = w.replace(/^[-+−€]+|€$/g, '');
      if (/^\d+([.,]\d+)?$/.test(n)) { const v = n.replace(',', '.'); if (am.some((s) => s.replace(',', '.').startsWith(v))) return true; }
      return hay.includes(w);
    });
  }
  // the lines behind the figures: filtered by the month table, by To classify, or by search
  function vLines() {
    sharedMonth();
    const allM = !!ui.allMonths; let list = bookLines(true).filter((t) => allM || t.month === ui.month);
    // a line in several parts (pay with its bonus, a transfer with its fee) shows once, with its full amount
    const parts = new Map(); list.forEach((t) => { if (t.part) { if (!parts.has(t.id)) parts.set(t.id, []); parts.get(t.id).push(t); } });
    const whole = (t) => { const l = parts.get(t.id); return l ? { ...t, cat: l.length > 1 ? l[l.length - 1].cat : t.cat, amt: C.r2(C.sum(list.filter((x) => x.id === t.id), (x) => x.amt)), note: l.map((x) => `${x.cat.toLowerCase()} ${eur(Math.abs(x.amt))}`).join(', ') } : t; };
    if (ui.cat) list = list.filter((t) => t.cat === ui.cat);
    else if (ui.bucket) list = list.filter((t) => catBucket(t.cat) === ui.bucket);
    if (ui.onlyTodo) list = list.filter((t) => t.cat === 'To classify');
    if (!ui.showTransfers && !ui.q && ui.cat !== 'Between my accounts' && ui.bucket !== 'moves') list = list.filter((t) => t.cat !== 'Between my accounts');
    if (!ui.cat && !ui.bucket) { const seen = new Set(); list = list.map(whole).filter((t) => (seen.has(t.id) ? false : (seen.add(t.id), true))); }
    // filters: where the money went through, and which way
    const srcOf = (t) => String(t.acct);
    const SRC_L = Object.fromEntries(S.accounts.map((a) => [a.id, a.name]));
    const srcs = [...new Set(list.map(srcOf).filter(Boolean))].sort((a, b) => a.localeCompare(b));
    if (ui.src && !srcs.includes(ui.src)) srcs.push(ui.src);
    if (ui.src) list = list.filter((t) => srcOf(t) === ui.src);
    if (ui.dir === 'out') list = list.filter((t) => t.amt < 0); else if (ui.dir === 'in') list = list.filter((t) => t.amt > 0);
    if (ui.q) list = list.filter((t) => qMatch(ui.q, [t.desc, C.merchant(t), (t.det || []).join(' '), t.cat, SRC_L[srcOf(t)] || t.acct, t.late ? 'from closed month' : '', fmtDate(t.date)], t.amt));
    list = list.slice().sort((a, b) => b.date.localeCompare(a.date) || a.amt - b.amt);
    const todoN = bookLines(true).filter((t) => (allM || t.month === ui.month) && t.cat === 'To classify').length;
    // long lists are shown in pages so the iPad stays quick
    const lim = ui.cfLimit || 40; const shown = list.slice(0, lim); const total = C.sum(list, (t) => t.amt);
    let lastM = null; const rows = shown.map((t) => { let h = ''; if (allM && t.month !== lastM) { lastM = t.month; h = `<li class="tx-mh">${ML(t.month, true)}</li>`; } return h + txRow(t); }).join('');
    return `
    <section class="card">
      <div class="card-h" id="cf-lines"><h2>${list.length} line${list.length === 1 ? '' : 's'}</h2>
        <div class="row wrap"><label class="chk"><input type="checkbox" id="all-months" ${allM ? 'checked' : ''}> All months</label><label class="chk"><input type="checkbox" id="show-transfers" ${ui.showTransfers ? 'checked' : ''}> Show transfers</label>
        ${todoN ? `<label class="chk"><input type="checkbox" id="only-todo" ${ui.onlyTodo ? 'checked' : ''}> To classify (${todoN})</label>` : ''}</div></div>
      <input id="q" class="inp search" type="search" placeholder="Search a shop, amount, category or account" value="${esc(ui.q)}" autocomplete="off" enterkeyhint="search">
      <div class="lf-row"><select id="cf-catsel" class="sel" aria-label="Category"><option value="">All categories</option>${CAT_GROUPS.map(([b, l]) => { const cs = C.CATS.map(([c]) => c).filter((c) => catBucket(c) === b); return cs.length ? `<optgroup label="${esc(l)}"><option value="b:${b}" ${!ui.cat && ui.bucket === b ? 'selected' : ''}>All ${esc(l.toLowerCase())}</option>${cs.map((c) => `<option value="c:${esc(c)}" ${ui.cat === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</optgroup>` : ''; }).join('')}</select>
        <select id="lf-src" class="sel" aria-label="Paid with"><option value="">All accounts</option>${srcs.map((k) => `<option value="${esc(k)}" ${ui.src === k ? 'selected' : ''}>${esc(SRC_L[k] || k)}</option>`).join('')}</select>
        <select id="lf-dir" class="sel" aria-label="Direction">${[['', 'In & out'], ['out', 'Money out'], ['in', 'Money in']].map(([k, l]) => `<option value="${k}" ${(ui.dir || '') === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
      ${(() => { const f = []; if (ui.cat) f.push(['cat', ui.cat]); else if (ui.bucket) f.push(['cat', BL[ui.bucket]]); if (ui.onlyTodo) f.push(['todo', 'To classify']); if (ui.src) f.push(['src', SRC_L[ui.src] || ui.src]); if (ui.dir) f.push(['dir', ui.dir === 'out' ? 'Money out' : 'Money in']); if (ui.q) f.push(['q', `“${ui.q}”`]);
        return f.length ? `<div class="chips" aria-label="Filters">${f.map(([k, l]) => `<button type="button" class="chip-f" data-act="f-clear" data-v="${k}" aria-label="Remove filter ${esc(l)}">${esc(l)}${icon('x', 'sm')}</button>`).join('')}</div>` : ''; })()}
      ${ui.ruleOffer ? ruleOfferHtml() : ''}
      ${list.length ? `<div class="sm muted lines-tot">Net of these lines: ${eurSigned(total)}</div>` : ''}
      <div class="tx-box" id="tx-box" data-keep><ul class="tx nl">${rows || '<li class="muted pad">No lines.</li>'}</ul></div>
      ${list.length > lim ? `<div class="row end"><span class="sm muted grow">Showing ${lim} of ${list.length}</span><button class="btn-sm" data-act="cf-more">Show ${Math.min(40, list.length - lim)} more</button></div>` : ''}
    </section>`;
  }
  // categories grouped by the bucket they count in
  function catOptions(sel, t) {
    const by = {}; C.CATS.forEach(([c]) => { const b = catBucket(c); (by[b] = by[b] || []).push(c); });
    return moveOptions(t) + CAT_GROUPS.filter(([b]) => by[b]).map(([b, l]) => `<optgroup label="${esc(l)}">${by[b].map((c) => `<option ${c === sel ? 'selected' : ''}>${esc(c)}</option>`).join('')}</optgroup>`).join('');
  }
  function txRow(t) {
    const man = (S.corrections[t.id] || {}).category, moved = (S.corrections[t.id] || {}).other, locked = isClosed(t.month) && !t.late, main = acc(t.acct).main;
    const title = t.desc ? C.titleCase(C.merchant(t)) : t.kind === 'transfer' ? 'Transfer' : t.cat; const bits = [t.desc && t.desc.toLowerCase() !== title.toLowerCase() ? esc(t.desc) : '', t.other && t.kind === 'transfer' ? `${esc(accName(t.amt < 0 ? t.acct : t.other))} → ${esc(accName(t.amt < 0 ? t.other : t.acct))}` : main ? '' : esc(accName(t.acct)), t.note ? 'of which ' + esc(t.note) : ''].filter(Boolean);
    const tag = (c, x) => ` <span class="tag ${c}">${x}</span>`;
    const mine = t.typed && !locked ? `<button class="btn-x edit" data-act="entry-edit" data-v="${t.id}" aria-label="Edit this entry">${icon('edit', 'sm')}</button><button class="btn-x ${ui.armed === t.id ? 'armed' : ''}" data-act="entry-del" data-v="${t.id}" aria-label="Delete this entry">${ui.armed === t.id ? 'Delete' : icon('x', 'sm')}</button>` : '';
    const flagB = canFlag(t) && !locked ? `<button class="btn-x flag ${t.oneoff ? 'on-flag' : ''}" data-act="oneoff" data-v="${t.id}" aria-pressed="${!!t.oneoff}" aria-label="${t.oneoff ? 'One-off: tap to count it normally' : 'Mark as one-off'}">${icon('flag', 'sm')}</button>` : '<span class="flag-sp"></span>';
    const cat = locked || t.typed ? `<span class="sm muted tx-c">${esc(t.kind === 'transfer' ? 'Transfer' : t.cat || '')}</span>` : `<select class="sel-cat ${man ? 'man' : ''}" data-tx="${t.id}" aria-label="Category">${catOptions(moved ? '' : t.cat, t)}</select>`;
    return `<li class="txr ${t.cat === 'To classify' ? 'todo' : ''}"><div class="tx-d">${fmtDate(t.date)}</div>
      <div class="tx-m"><div class="tx-n">${esc(title)}${t.oneoff ? tag('tag-a', 'one-off') : ''}${t.typed ? tag('tag-m', 'Added') : ''}${t.late ? tag('tag-a', `from ${esc(ML(t.late))}`) : ''}</div>${bits.length ? `<div class="tx-s">${bits.join(' · ')}</div>` : ''}</div>
      ${cat}<div class="tx-a num ${t.amt > 0 ? 'pos' : ''}">${eurL(t.amt, 2)}</div><div class="tx-x">${mine}${flagB}</div></li>`;
  }
  function ruleOfferHtml() { const o = ui.ruleOffer; return `<div class="offer">${icon('tag', 'sm')}<span>Also file the other ${o.n} line${o.n > 1 ? 's' : ''} containing “${esc(o.kw)}” under ${esc(o.cat)}, now and in future statements?</span><button class="btn-sm" data-act="rule-yes">Make it a rule</button><button class="btn-ghost" data-act="rule-no">No</button></div>`; }
  // quick add lives in a sheet opened from the + in the header
  function sheetHtml() {
    if (!ui.sheetOpen) return ''; const ed = !!(ui.pre && ui.pre.edit); const title = ed ? 'Edit entry' : 'New entry';
    return `<div class="sheet-bg" data-act="sheet-close"></div><section class="sheet" role="dialog" aria-modal="true" aria-label="${title}"><div class="card-h"><h2>${title}</h2><button type="button" class="btn-ghost" data-act="sheet-close">${ed ? 'Cancel' : 'Close'}</button></div>
      ${entryForm()}</section>`;
  }
  document.addEventListener('keydown', (ev) => { const c = ev.target.closest && ev.target.closest('td[role="button"]'); if (c && (ev.key === 'Enter' || ev.key === ' ')) { ev.preventDefault(); c.click(); } });
