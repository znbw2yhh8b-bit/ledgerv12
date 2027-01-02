'use strict';
  // ---------- Month: one month, closed or in progress, against the usual one; then its transactions ----------
  // #add opens the form for a new entry
  function intake(hash) { if (!/^#?add(-|$)/.test(String(hash || ''))) return false; ui.view = 'report'; ui.month = null; ui.focusAdd = true; try { history.replaceState(null, '', '#report'); } catch (e) { location.hash = 'report'; } return true; }
  const dueRow = (x) => `<li class="txr"><div class="tx-d">${fmtDate(x.date)}</div><div class="tx-m"><div class="tx-n">${esc(C.titleCase(x.name))}${x.late ? ' <span class="tag tag-warn">late</span>' : ''}</div></div><div class="tx-a num">${eurL(-x.amt, 2)}</div></li>`;
  // Shared P&L subcategory row: Month → Statement and Over time → Actuals use the same markup and styling.
  const tmPnlSubRow = (cat, cells, month) => `<tr class="ot-sub"><th scope="row" class="tm-l"><button type="button" class="lnk" data-act="cf-cell" data-m="${esc(month || '')}" data-c="${esc(cat)}">${esc(cat)}</button></th>${cells.map((x) => `<td class="num ${x.cls || ''}"${x.style ? ` style="${x.style}"` : ''}>${tmNum(x.value)}</td>`).join('')}</tr>`;
  // ---------- steering, for the current month: what is left of the budget, how the budget moved, and what the month saves ----------
  // the countdown runs from the budget to nothing left: the line is what is left each day, the dashed line an even pace, the dotted one where the month is heading
  function countdownSvg(s) {
    let a = s.budget; const pts = [a].concat(s.vals.map((v) => (a -= v))), over = s.end < 0, W = chW(), H = chH(), m = { l: 0, r: ch('dot') + 1, t: ch('top'), b: ch('foot') + (over ? 22 : 0) }; const hi = Math.max(1, ...pts), lo = Math.min(0, s.end, ...pts), ph = H - m.t - m.b; const x = (i) => m.l + (W - m.l - m.r) * i / s.n, y = (v) => m.t + ph * (hi - v) / (hi - lo), z = y(0), e = y(s.end), last = s.n - 1;
    let g = `<path class="ch-zone" d="M${x(0)},${y(s.budget)}L${x(s.n)},${z}L${x(0)},${z}Z"/><line class="base" x1="${x(0)}" x2="${x(s.n)}" y1="${z}" y2="${z}"/><line class="ch-dash" x1="${x(0)}" y1="${y(s.budget)}" x2="${x(s.n)}" y2="${z}"/><path class="ln" d="M${pts.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('L')}"/>`;
    if (s.rest) g += `<line class="ch-dots${over ? ' over' : ''}" x1="${x(s.day)}" y1="${y(s.left)}" x2="${x(s.n)}" y2="${e}"/>` + chDot(x(s.n), e, over ? 'over' : '') + svgT(x(s.n), e + (over || z - e > 48 ? 20 : -26), `~ ${frNum(Math.round(s.end / 10) * 10)}`, 'cap', 'end');
    g += chDot(x(s.day), y(s.left)) + svgT(x(s.n / 2) - 10, y(s.budget / 2) + 16, 'Even pace', 'axis', 'end') + svgT(x(0), y(s.budget) - 9, frNum(Math.round(s.budget)), 'cap', 'start');
    [0, 7, 14, 21, last].forEach((d) => { const iso = C.dayAdd(s.from, d), n = +iso.slice(8); g += svgT(d === 0 ? x(0) : d === last ? x(s.n) : x(d + 0.5), H - 6, d === 0 || d === last || n <= 7 ? fmtDate(iso) : String(n), 'axis', d === 0 ? 'start' : d === last ? 'end' : 'middle'); });
    return `<svg class="chart" viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Left to spend by day: ${eurT(s.left)} on day ${s.day} of ${s.n} from a budget of ${eurT(s.budget)}, heading for ${eurT(s.end)}.">${g}</svg>`;
  }
  // the last six months and this one: the bar is what was spent, the line the budget that month had
  function budgetSvg(key) {
    const B = book(), ks = [-6, -5, -4, -3, -2, -1, 0].map((d) => C.addMonths(key, d)).filter((k) => k >= B.first && B.budget(k) != null); const v = ks.map((k) => Math.max(0, B.free(k))), u = ks.map((k) => B.budget(k)), W = chW('half'), H = ch('h-half'), t = ch('top'), ph = H - t - ch('foot'), mx = Math.max(1, ...v, ...u), slot = W / 7, bw = chBarW(slot), y = (q) => t + ph * (1 - q / mx);
    const g = ks.map((k, i) => { const cx = slot * (i + 0.5), now = k === key ? ' now' : '', h = v[i] ? Math.max(2, ph * v[i] / mx) : 0, cls = now ? 'cap' : 'axis'; return chBar(cx, bw, y(0), y(0) - h, v[i] > u[i] ? 'var(--ch-over)' : now ? 'var(--ch-main)' : 'var(--ch-in)') + chRule(cx - bw / 2 - 6, cx + bw / 2 + 6, y(u[i]), y(u[i]), 'ch-mark' + now) + svgT(cx, y(Math.max(u[i], v[i])) - 6, frNum(Math.round(u[i])), cls, 'middle') + svgT(cx, H - 6, ML(k).slice(0, 3), cls, 'middle'); }).join('');
    return `<svg class="chart" viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="${esc(ks.map((k, i) => `${ML(k)}: spent ${eurT(v[i])}, budget ${eurT(u[i])}`).join('; '))}">${g}<line class="base" x1="0" x2="${W}" y1="${y(0)}" y2="${y(0)}"/></svg>`;
  }
  function steerCard(key, A, U) {
    const s = book().steering(key), B = book().bills(key), low = book().lowestCash(key); const li = (l, v) => `<li><span>${l}</span><b class="num">${v}</b></li>`, tr = (l, v, tot) => `<tr class="${tot ? 'tot' : ''}"><th scope="row" class="tm-l">${l}</th><td class="num">${tmNum(v, tot)}</td></tr>`;
    const p = (l, v) => `<div class="oc-p"><span>${l}</span><b>${v}</b></div>`, go = (k, l, v) => `<button type="button" class="oc-p go" data-act="steer" data-v="${k}"><span>${l}</span><b>${v}</b></button>`, red = (v) => (v < 0 ? `<span class="neg">${eur(v)}</span>` : eur(v));
    const links = go('bills', 'Bills to come', eur(B.total)) + (low ? go('cash', 'Lowest cash', red(low.amount)) : '');
    if (s.budget == null) return `<section class="card" id="steer"><div class="card-h"><h2>Steering</h2></div><div class="sb-v">${eur(s.spent)}</div><div class="sb-l">spent</div><div class="oc-l">${p('Days left', s.rest)}${p('Bills to come', eur(B.total))}</div></section>`;
    const st = s.left < 0 ? ['bad', 'Over budget'] : s.ahead >= 0 ? ['good', `${eur(s.ahead)} ahead`] : ['warn', `${eur(-s.ahead)} behind`];
    // the month if the budget is kept: the usual pay until the real one arrives; once over, what was really spent
    const pay = U && A.in.pay < U.pay / 2 ? U.pay : A.in.pay, more = A.in.bonus + A.in.other, oneoff = A.cost.everyday + A.cost.lifestyle + A.cost.trips - s.spent, spend = Math.max(s.budget, s.spent); const rows = [['Pay', pay], ['Other income', more], ['Bills', 0 - A.cost.home - B.total], ['Tax', 0 - A.cost.tax], ['Family', 0 - A.cost.family], ['One-offs', 0 - oneoff], [s.left < 0 ? 'Spent' : 'Budget', 0 - spend]];
    return `<section class="card oc" id="steer"><div class="card-h"><h2>Steering</h2><span class="tag tag-${st[0]}">${st[1]}</span></div>
      <div class="oc-g"><div class="oc-v"><div class="sb-v stg-v${s.left < 0 ? ' neg' : ''}">${eur(Math.abs(s.left))}</div><div class="oc-w"><span>${s.left < 0 ? 'over budget' : 'left to spend'}</span></div></div><div class="oc-ch">${countdownSvg(s)}</div><div class="oc-l">${p('Spent', eur(s.spent)) + p('Days left', s.rest) + p('Per day', s.perDay == null ? '–' : eur(s.perDay)) + links}</div></div>
      <div class="stg-b"><div><div class="ch-h"><h3>Budget</h3>${chKey([['var(--ch-in)', 'Spent'], ['var(--ink-3)', 'Budget', 'line']])}</div>${budgetSvg(key)}</div><div><div class="ch-h"><h3>This month</h3></div><table class="tm-t ot-t w-kv"><tbody>${rows.filter(([l, v]) => l === 'Pay' || l === 'Budget' || l === 'Spent' || Math.abs(v) >= 0.5).map(([l, v]) => tr(l, v)).join('')}${tr('Saved', C.sum(rows, (r) => r[1]), true)}</tbody></table></div></div></section>`;
  }
  // Bills to come and Lowest cash, each in a sheet
  function steerSheet() {
    const k = D.now.key, B = book().bills(k), c = book().lowestCash(k), S0 = book().steering(k), cash = ui.steer === 'cash'; if (!ui.steer || (cash && !c)) return ''; const tr = (l, v, tot) => `<tr class="${tot ? 'tot' : ''}"><th scope="row" class="tm-l">${l}</th><td class="num">${typeof v === 'string' ? v : tmNum(v, tot)}</td></tr>`, name = cash ? 'Lowest cash' : 'Bills to come';
    const body = cash ? `<table class="tm-t ot-t w-kv"><tbody>${c.accounts.map((a) => tr(esc(accName(a.id)), a.amount)).join('')}${c.pay ? tr('Pay', c.pay) : ''}${tr('Bills to come', -c.bills)}${tr('Budget until then', -c.spend)}${tr(fmtDate(c.date), c.amount, true)}${c.below ? tr('Below zero from', fmtDate(c.below)) : ''}</tbody></table>` : `<ul class="tx due">${B.items.map(dueRow).join('')}${B.rest >= 1 ? `<li class="txr"><div class="tx-d"></div><div class="tx-m"><div class="tx-n">Other bills</div></div><div class="tx-a num">${eurL(-B.rest, 2)}</div></li>` : ''}</ul>`;
    return `<div class="sheet-bg" data-act="steer" data-v=""></div><section class="sheet" role="dialog" aria-modal="true" aria-label="${name}"><div class="card-h"><h2>${name}</h2><button type="button" class="btn-ghost" data-act="steer" data-v="">Close</button></div><div class="oc-v"><div class="sb-v stg-v">${cash ? (c.amount < 0 ? `<span class="neg">${eur(c.amount)}</span>` : eur(c.amount)) : eur(B.total)}</div><div class="oc-w"><span>${cash ? `on ${fmtDate(c.date)}, before the next pay` : `to ${fmtDate(C.dayAdd(S0.from, S0.n - 1))}`}</span></div></div><div class="mt">${body}</div></section>`;
  }
  // the iPad held sideways: two columns. The statement and the days on the left, the metrics and the detail on the right
  const mWide = () => window.matchMedia('(min-width: 1080px) and (orientation: landscape)').matches;
  // where the left over went, in the table and in the card
  const wentRows = (A) => otWent().map(([n, get]) => ({ name: n, amount: get(A) })).filter((r) => Math.abs(r.amount) >= 0.5);
  // what the card shows: daily spending, or the name tapped in the statement. pick = the category tapped, its days are in the chart
  function detailOf(key) {
    const B = book(), group = mWide() ? ui.mGrp : '', daily = { title: 'Daily spending', ...B.spending(key) };
    const X = group === 'left' ? { group, title: 'Left over', rows: wentRows(pl(key)) } : group ? { group, title: C.BUCKET6.find(([b]) => b === group)[1], ...B.spending(key, group) } : daily, M = X.rows.length ? X : daily;
    return { ...M, pick: (M.rows.find((r) => r.cat && r.cat === ui.mCat) || {}).cat };
  }
  // the bar is what you spent, the tick your usual month. In the month in progress, what is left of the usual; away most of the month, no comparison
  function detailCard(key, M) {
    const rows = M.group ? M.rows : M.rows.slice(0, 6), mx = Math.max(1, ...rows.map((r) => Math.max(r.amount, r.usual || 0))), tight = rows.length > ch('slots'), bare = tight || M.away || !rows.some((r) => r.usual);
    const note = (r) => (bare ? '' : `<small>${!M.open && !M.away && r.why ? whyTxt(r.why, 'usual') : M.group && r.usual ? 'Usual ' + eur(r.usual) : '&nbsp;'}</small>`);
    const right = (r) => (!r.usual || M.away ? '<span class="br-c"></span>' : M.open && r.amount < r.usual ? `<span class="br-c muted num">${eur(r.usual - r.amount)} left</span>` : null);
    return !rows.length ? '' : `<section class="card" id="spending"><div class="card-h"><h2>${esc(M.title)}</h2>${M.group ? `<button type="button" class="btn-icon" data-act="m-grp" data-v="" aria-label="Back to Daily spending">${icon('x')}</button>` : chKey([['var(--s2)', 'Spent'], ['var(--ink-2)', 'Usual', 'mark']])}</div><ul class="bars sp${bare ? ' sp-1' : ''}${tight ? ' tight' : ''}">${rows.map((r) => barRow({ label: esc(r.cat || r.name) + note(r), value: r.amount, fmt: (v) => frNum(Math.round(v)), max: mx, usual: r.usual || null, ulabel: '', cost: true, right: right(r), attrs: r.cat && `data-act="m-cat" data-v="${esc(r.cat)}" aria-pressed="${r.cat === M.pick}"` })).join('')}</ul></section>`;
  }
  function vReport() {
    if (!D.keys.length) return emptyState() + sheetHtml();
    const key = sharedMonth(); const closed = D.complete.includes(key), isNow = key === D.now.key; const A = pl(key), U = usualOf(key), codeA = cycleCode(key);
    const uB = (id) => (U ? (U.buckets.find((b) => b.id === id) || {}).amt : null);
    const uMoney = U ? U.spendable : null, uCosts = U ? U.costs : null, uLeft = U ? U.spendable - U.costs : null;
    // one-off income (a gift, a sale) is in Money in but not in the saving rate
    const wf = A.oneoff;
    // 2. steering, current month only
    const steer = isNow ? steerCard(key, A, U) : '';
    // 4. the statement: Actual | Usual
    const open = ui.bkOpen || (ui.bkOpen = {});
    const row = (cls, label, a, u) => `<tr class="${cls}"><th scope="row" class="tm-l">${label}</th><td class="num">${tmNum(a, cls.startsWith('tot'))}</td><td class="num tm-u">${tmNum(u, cls.startsWith('tot'))}</td></tr>`;
    const some = (cls, label, a, u) => (Math.abs(a || 0) >= 0.5 || Math.abs(u || 0) >= 0.5 ? row(cls, label, a, u) : '');
    const grp = (l) => `<tr class="tm-g"><th scope="rowgroup" class="tm-l">${l}</th><td colspan="2"></td></tr>`;
    const catRows = (b) => { const X = book().spending(key, b), o = X.other; return X.rows.map((x) => tmPnlSubRow(x.cat, [{ value: x.amount }, { value: x.usual, cls: 'tm-u' }], key)).join('') + (Math.abs(o.amount) >= 0.5 || Math.abs(o.usual || 0) >= 0.5 ? row('ot-sub', 'Other', o.amount, o.usual) : ''); };
    // the arrow opens the group here. In two columns the name shows it in the card beside instead
    const wide = mWide(), M = detailOf(key), on = (b) => (wide && M.group === b ? ' m-on' : ''), arrow = (b) => icon(open[b] ? 'chevD' : 'chevR', 'sm');
    const toggle = (b, n) => (wide ? `<span class="bk-2"><button type="button" class="bk-a" data-act="bk-open" data-v="${b}" aria-expanded="${!!open[b]}" aria-label="Open ${esc(n)} in the table">${arrow(b)}</button><button type="button" class="bk-t" data-act="m-grp" data-v="${b}" aria-pressed="${M.group === b}">${esc(n)}</button></span>` : `<button type="button" class="bk-t" data-act="bk-open" data-v="${b}" aria-expanded="${!!open[b]}">${arrow(b)}${esc(n)}</button>`);
    const bucketRows = C.BUCKET6.map(([b, n]) => { const o = !!open[b]; return some('ot-bk' + on(b), toggle(b, n), A.cost[b], uB(b)) + (o ? catRows(b) : ''); }).join('');
    // left over opens to where it went, as on Over time
    const leftRows = open.left ? wentRows(A).map((r) => row('ot-sub', esc(r.name), r.amount, null)).join('') : '';
    const stmt = `<div class="tm-w ot-w m-w"><table class="tm-t ot-t m-t"><thead><tr><th scope="col" class="tm-l">EUR</th><th class="num${closed ? '' : ' tm-now'}" scope="col">${esc(codeA)}</th><th class="num tm-u" scope="col">Usual</th></tr></thead><tbody>`
      + grp('Money in') + row('', 'Net pay', A.in.pay, U ? U.pay : null) + some('', 'Bonus', A.in.bonus, U ? 0 : null) + some('', C.otherIncomeCats().length > 1 ? 'Other income' : 'Other', A.in.other - A.in.direct, U ? U.other : null) + (C.otherIncomeCats().length > 1 ? C.otherIncomeCats().filter((c) => Math.abs(A.inCats[c]) >= 0.5).map((c) => row('sub', `<span class="muted">&nbsp;&nbsp;${esc(c)}</span>`, A.inCats[c], null)).join('') : '') + (A.in.direct ? row('', 'Straight to savings', A.in.direct, U ? 0 : null) : '') + (wf ? row('sub', '<span class="muted">&nbsp;&nbsp;of which one-off</span>', wf, null) : '') + row('tot', 'Money in', A.in.total, uMoney)
      + grp('Costs') + bucketRows + row('tot', 'Costs', A.cost.total, uCosts)
      + row('tot' + on('left'), toggle('left', 'Left over'), A.left, uLeft) + leftRows + '</tbody></table></div>';
    const statement = `<section class="card" id="statement"><div class="card-h"><h2>Statement</h2><button type="button" class="info" data-act="info" data-v="stmt" aria-label="How this is worked out" aria-expanded="${!!ui.info}">${icon('info', 'sm')}</button></div>${ui.info === 'stmt' ? `<p class="sm muted">Usual month: median of the last ${U ? U.n : 0} closed months, without days away, one-offs and the bonus.</p>` : ''}${stmt}</section>`;
    // 5. day to day
    const DI = dayInfo(key);
    const flexA = C.sum(['everyday', 'lifestyle', 'trips'], (b) => A.cost[b] || 0); const chartT = C.sum(DI.vals, (x) => x); const gapT = Math.abs(chartT - flexA) > 1;
    const tie = gapT ? `<button type="button" class="tie-dot" data-act="info" data-v="tie" aria-label="Chart and statement differ" aria-expanded="${ui.info === 'tie'}"></button>` : '';
    const tieP = gapT && ui.info === 'tie' ? `<ul class="st-l tie-l"><li><span>Chart</span><b class="num">${eur(chartT)}</b></li><li><span>Statement</span><b class="num">${eur(flexA)}</b></li></ul>` : '';
    const grpDays = M.group && M.group !== 'left', vals = M.pick ? book().daysOf(key, { cat: M.pick }) : grpDays ? book().daysOf(key, { group: M.group }) : DI.vals, picked = M.pick || (grpDays ? M.title : ''), two = wide || window.innerWidth > 700;
    const more = picked ? `<button type="button" class="btn-ghost" data-act="${M.pick ? 'cf-cell' : 'm-tx'}" data-m="${key}" data-c="${esc(M.pick || M.group)}">Transactions</button>` : DI.vals.some((v, i) => v > 0 && DI.awayIx.has(i)) ? chKey([['var(--ch-main)', 'At home'], ['var(--ch-in)', 'Away']]) : '';
    const daily = picked || DI.vals.some((v) => v > 0) ? `<section class="card" id="daily"><div class="card-h"><h2>${esc(picked || 'Day to day')}</h2>${picked ? '' : tie}${more}</div>${picked ? '' : tieP}${dayChart({ vals, away: DI.awayIx, start: DI.rg.from, part: wide ? 'main' : two ? 'half' : 'card', aria: `${picked || 'Everyday, lifestyle and trips'} spending for each day of ${codeA}: ${eurT(C.sum(vals, (x) => x))} in total.` })}</section>` : '';
    // 6. metrics: the same lines as on Over time
    const MU = book().usualCounts(key), uM = { rate: uMoney > 0 && uLeft != null ? uLeft / uMoney : null, perHome: DI.uPerHome, groceryTrips: MU.groceries.n, groceryAvg: MU.groceries.avg, eatingTimes: MU.eating.n, eatingAvg: MU.eating.avg };
    const metrics = `<section class="card" id="metrics"><div class="card-h"><h2>Metrics</h2></div><div class="tm-w ot-w m-w"><table class="tm-t ot-t m-t"><thead><tr><th scope="col" class="tm-l">EUR</th><th class="num${closed ? '' : ' tm-now'}" scope="col">${esc(codeA)}</th><th class="num tm-u" scope="col">Usual</th></tr></thead><tbody>${OT_METRICS.map(([l, m, show]) => `<tr><th scope="row" class="tm-l">${l}</th><td class="num">${show(A.metrics[m])}</td><td class="num tm-u">${show(uM[m])}</td></tr>`).join('')}</tbody></table></div></section>`;
    // 7. flags, each linking to its lines
    const fl = []; const flag = (txt, attrs) => fl.push(`<li><button type="button" class="flag-r" ${attrs}><span class="grow">${esc(txt)}</span>${icon('chevR', 'sm')}</button></li>`);
    const todo = D.txs.filter((t) => t.month === key && t.cat === 'To classify').length; if (todo) flag(`${todo} line${todo > 1 ? 's' : ''} to classify`, `data-act="now-todo" data-m="${key}"`);
    const gone = [...new Set(book().month(key).todo.filter((t) => t.kind === 'file-missing').map((t) => accName(t.account)))]; if (gone.length) fl.push(`<li><a class="flag-r" href="#update"><span class="grow">${esc('Missing bank file: ' + gone.join(', '))}</span>${icon('chevR', 'sm')}</a></li>`);
    const late = book().month(key).late; if (late.length) flag(`${late.length} late line${late.length > 1 ? 's' : ''} from ${[...new Set(late.map((e) => ML(e.late)))].join(', ')}, ${eurT(Math.abs(C.sum(late, (e) => e.amount)))}`, `data-act="flag-q" data-m="${key}" data-q="from closed month"`);
    const flags = fl.length ? `<section class="card" id="flags"><div class="card-h"><h2>To look at</h2></div><ul class="flags">${fl.join('')}</ul></section>` : '';
    const lock = isClosed(key) ? `<div class="lockbar"><span class="sm muted">${icon('check', 'sm')} Closed. Late lines count in the current month.</span><button type="button" class="btn-ghost" data-act="reopen" data-v="${key}">Reopen</button></div>` : '';
    return `<div class="mbar" id="mbar"><div class="mbar-in" role="group" aria-label="Cycle">${periodBarHtml(key)}</div></div>${lock}${flags}${steer}<div class="m-grid${Object.values(open).some(Boolean) ? ' m-open' : ''}"><div class="m-main">${statement}${daily}</div><div class="m-side">${metrics}${detailCard(key, M)}</div></div>${steerSheet()}${sheetHtml()}${moveHtml()}`;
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
  // the periods of the list, each with its months
  const perList = () => { const ks = book().keys, k = ui.month, upTo = ks.filter((x) => x <= k), y = fcYear(k); return [['', ML(k, true), [k]], ['3', 'Last 3 months', upTo.slice(-3)], ['12', 'Last 12 months', upTo.slice(-12)], ['fy', `FY${String(y).slice(2)}`, ks.filter((x) => fcYear(x) === y)], ['all', 'All months', ks]]; };
  const SHOWS = [['', 'All lines'], ['todo', 'To classify'], ['oneoff', 'One-off'], ['typed', 'Added by you'], ['mine', 'Changed by you'], ['late', 'Late'], ['small', 'Small purchases'], ['moves', 'Transfers']];
  // the filters, in the sheet and the rows of Add entry. The list behind follows at once
  function filterSheet(PER, srcs, show, n, on) {
    const pick = (id, l, v) => `<select id="${id}">${l.map(([k, x]) => `<option value="${esc(k)}" ${k === v ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select>`, seg = (label, k, v, l) => `<div class="er"><span class="er-l">${label}</span><div class="seg-ctl" role="group" aria-label="${label}">${l.map(([x, t]) => `<button type="button" class="${v === x ? 'on' : ''}" data-act="lf-set" data-k="${k}" data-v="${x}" aria-pressed="${v === x}">${t}</button>`).join('')}</div></div>`;
    const cats = `<select id="cf-catsel"><option value="">All categories</option>${CAT_GROUPS.map(([b, l]) => { const cs = C.CATS.map(([c]) => c).filter((c) => catBucket(c) === b); return cs.length ? `<optgroup label="${esc(l)}"><option value="b:${b}" ${!ui.cat && ui.bucket === b ? 'selected' : ''}>All ${esc(l.toLowerCase())}</option>${cs.map((c) => `<option value="c:${esc(c)}" ${ui.cat === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</optgroup>` : ''; }).join('')}</select>`;
    return `<div class="sheet-bg" data-act="lf-close"></div><section class="sheet" role="dialog" aria-modal="true" aria-label="Filters"><div class="card-h"><h2>Filters</h2>${on ? '<button type="button" class="btn-ghost" data-act="lf-none">Clear all</button>' : ''}</div>
      <div class="eform"><div class="er-list">${row('Period', pick('lf-per', PER, ui.per || ''))}${row('Category', cats)}${row('Account', pick('lf-src', [['', 'All accounts']].concat(srcs), ui.src || ''))}${row('Show', pick('lf-show', SHOWS, show))}${seg('Direction', 'dir', ui.dir || '', [['', 'All'], ['out', 'Out'], ['in', 'In']])}${row('Amount from, €', `<input id="lf-min" class="num" inputmode="decimal" placeholder="Any" value="${esc(ui.min || '')}">`)}${row('Amount to, €', `<input id="lf-max" class="num" inputmode="decimal" placeholder="Any" value="${esc(ui.max || '')}">`)}${seg('Order', 'sort', ui.sort || '', [['', 'Latest'], ['amt', 'Largest']])}</div>
      <button type="button" class="btn q-go" data-act="lf-close">Show ${n} line${n === 1 ? '' : 's'}</button></div></section>`;
  }
  // the lines behind the figures: filtered by the month table, by To classify, or by search
  function vLines() {
    sharedMonth();
    const PER = perList(), inPer = new Set((PER.find(([k]) => k === (ui.per || '')) || PER[0])[2]), allM = inPer.size > 1, show = ui.show || ''; let list = bookLines(true).filter((t) => inPer.has(t.month));
    // a line in several parts (pay with its bonus, a transfer with its fee) shows once, with its full amount
    const parts = new Map(); list.forEach((t) => { if (t.part) { if (!parts.has(t.id)) parts.set(t.id, []); parts.get(t.id).push(t); } });
    const whole = (t) => { const l = parts.get(t.id); return l ? { ...t, cat: l.length > 1 ? l[l.length - 1].cat : t.cat, amt: C.r2(C.sum(list.filter((x) => x.id === t.id), (x) => x.amt)), note: l.map((x) => `${x.cat.toLowerCase()} ${eur(Math.abs(x.amt))}`).join(', ') } : t; };
    if (ui.cat) list = list.filter((t) => t.cat === ui.cat);
    else if (ui.bucket) list = list.filter((t) => catBucket(t.cat) === ui.bucket);
    const test = { todo: (t) => t.cat === 'To classify', oneoff: (t) => t.oneoff, typed: (t) => t.typed, mine: (t) => { const x = S.corrections[t.id]; return x && (x.category || x.other); }, late: (t) => t.late, small: book().isSmall, moves: (t) => catBucket(t.cat) === 'moves' }[show]; if (test) list = list.filter(test);
    if (show !== 'moves' && !ui.q && ui.cat !== 'Between my accounts' && ui.bucket !== 'moves') list = list.filter((t) => t.cat !== 'Between my accounts');
    if (!ui.cat && !ui.bucket) { const seen = new Set(); list = list.map(whole).filter((t) => (seen.has(t.id) ? false : (seen.add(t.id), true))); }
    // filters: where the money went through, and which way
    const srcOf = (t) => String(t.acct);
    const SRC_L = Object.fromEntries(S.accounts.map((a) => [a.id, a.name]));
    const srcs = [...new Set(list.map(srcOf).filter(Boolean))].sort((a, b) => a.localeCompare(b));
    if (ui.src && !srcs.includes(ui.src)) srcs.push(ui.src);
    if (ui.src) list = list.filter((t) => srcOf(t) === ui.src);
    if (ui.dir === 'out') list = list.filter((t) => t.amt < 0); else if (ui.dir === 'in') list = list.filter((t) => t.amt > 0);
    if (ui.q) list = list.filter((t) => qMatch(ui.q, [t.desc, C.merchant(t), lineName(t), (t.det || []).join(' '), t.cat, SRC_L[srcOf(t)] || t.acct, t.late ? 'from closed month' : '', fmtDate(t.date)], t.amt));
    const lo = num(ui.min), hi = num(ui.max); if (lo > 0) list = list.filter((t) => Math.abs(t.amt) >= lo); if (hi > 0) list = list.filter((t) => Math.abs(t.amt) <= hi);
    const big = ui.sort === 'amt'; list = list.slice().sort((a, b) => (big ? Math.abs(b.amt) - Math.abs(a.amt) : 0) || b.date.localeCompare(a.date) || a.amt - b.amt);
    // long lists are shown in pages so the iPad stays quick
    const lim = ui.cfLimit || 40; const shown = list.slice(0, lim); const total = C.sum(list, (t) => t.amt);
    let lastM = null; const rows = shown.map((t) => { let h = ''; if (allM && !big && t.month !== lastM) { lastM = t.month; h = `<li class="tx-mh">${ML(t.month, true)}</li>`; } return h + txRow(t); }).join('');
    // what is on, each with its cross; the count sits on the button
    const on = []; if (ui.per) on.push(['per', PER.find(([k]) => k === ui.per)[1]]); if (ui.cat) on.push(['cat', ui.cat]); else if (ui.bucket) on.push(['cat', BL[ui.bucket]]); if (ui.src) on.push(['src', SRC_L[ui.src] || ui.src]); if (ui.dir) on.push(['dir', ui.dir === 'out' ? 'Money out' : 'Money in']); if (lo > 0 || hi > 0) on.push(['amt', lo > 0 && hi > 0 ? `${eur(lo)} to ${eur(hi)}` : lo > 0 ? `From ${eur(lo)}` : `Up to ${eur(hi)}`]); if (show) on.push(['show', SHOWS.find(([k]) => k === show)[1]]); if (big) on.push(['sort', 'Largest first']);
    return `${ui.lfOpen ? filterSheet(PER, srcs.map((k) => [k, SRC_L[k] || k]), show, list.length, on.length) : ''}
    <section class="card">
      <div class="card-h" id="cf-lines"><h2>${list.length} line${list.length === 1 ? '' : 's'}</h2>${list.length ? `<span class="muted sm">Net <b class="ink">${eurSigned(total)}</b></span>` : ''}</div>
      <div class="lf-row"><input id="q" class="inp search" type="search" placeholder="Search a shop, amount, category or account" value="${esc(ui.q)}" autocomplete="off" enterkeyhint="search"><button type="button" class="btn-sm" data-act="lf-open">${icon('filter', 'sm')} Filters${on.length ? ` · ${on.length}` : ''}</button></div>
      ${on.length ? `<div class="chips" aria-label="Filters">${on.map(([k, l]) => `<button type="button" class="chip-f" data-act="f-clear" data-v="${k}" aria-label="Remove filter ${esc(l)}">${esc(l)}${icon('x', 'sm')}</button>`).join('')}${on.length > 1 ? '<button type="button" class="btn-ghost" data-act="lf-none">Clear all</button>' : ''}</div>` : ''}
      ${ui.ruleOffer ? ruleOfferHtml() : ''}
      <div class="tx-box" id="tx-box" data-keep><ul class="tx nl">${rows || '<li class="muted pad">No lines.</li>'}</ul></div>
      ${list.length > lim ? `<div class="row end"><span class="sm muted grow">Showing ${lim} of ${list.length}</span><button class="btn-sm" data-act="cf-more">Show ${Math.min(40, list.length - lim)} more</button></div>` : ''}
    </section>`;
  }
  // categories grouped by the bucket they count in
  function catOptions(sel, t) {
    const by = {}; const listed = new Set(moveList(t).flatMap((a) => a.categories || [])); C.CATS.forEach(([c]) => { if (listed.has(c) && c !== sel) return; const b = catBucket(c); (by[b] = by[b] || []).push(c); });
    return moveOptions(t) + CAT_GROUPS.filter(([b]) => by[b]).map(([b, l]) => `<optgroup label="${esc(l)}">${by[b].map((c) => `<option ${c === sel ? 'selected' : ''}>${esc(c)}</option>`).join('')}</optgroup>`).join('');
  }
  function txRow(t) {
    const fx = S.corrections[t.id] || {}, man = fx.category || fx.other, to = t.kind === 'transfer' && t.other && t.other !== t.acct, locked = isClosed(t.month) && !t.late, main = acc(t.acct).main;
    const title = lineName(t); const bits = [t.desc && t.desc.toLowerCase() !== title.toLowerCase() ? esc(t.desc) : '', t.other && t.kind === 'transfer' ? `${esc(accName(t.amt < 0 ? t.acct : t.other))} → ${esc(accName(t.amt < 0 ? t.other : t.acct))}` : main ? '' : esc(accName(t.acct)), t.note ? 'of which ' + esc(t.note) : ''].filter(Boolean);
    const tag = (c, x) => ` <span class="tag ${c}">${x}</span>`;
    const cat = locked || t.typed ? `<span class="sm muted tx-c">${esc(t.kind === 'transfer' ? 'Transfer' : t.cat || '')}</span>` : `<select class="sel-cat ${man ? 'man' : ''}" data-tx="${t.id}" aria-label="Category">${catOptions(to ? '' : t.cat, t)}</select>`;
    return `<li class="txr ${t.cat === 'To classify' ? 'todo' : ''}"><div class="tx-d">${fmtDate(t.date)}</div>
      <div class="tx-m"><div class="tx-n"><button type="button" class="lnk" data-act="line" data-v="${t.id}">${esc(title)}</button>${t.oneoff ? tag('tag-a', 'one-off') : ''}${t.typed ? tag('tag-m', 'Added') : ''}${t.late ? tag('tag-a', `from ${esc(ML(t.late))}`) : ''}${t.bank ? tag('tag-a', `Bank says ${esc(accName(t.bank))}`) : ''}</div>${bits.length ? `<div class="tx-s">${bits.join(' · ')}</div>` : ''}</div>
      ${cat}<div class="tx-a num ${t.amt > 0 ? 'pos' : ''}">${eurL(t.amt, 2)}</div></li>`;
  }
  function ruleOfferHtml() { const o = ui.ruleOffer; return `<div class="offer">${icon('tag', 'sm')}<span>Also file the other ${o.n} line${o.n > 1 ? 's' : ''} containing “${esc(o.kw)}” under ${esc(o.cat)}, now and in future statements?</span><button class="btn-sm" data-act="rule-yes">Make it a rule</button><button class="btn-ghost" data-act="rule-no">No</button></div>`; }
  // one sheet for any line of the list. The date, the amount and the account of a bank line are the bank's; a closed month only reads
  function lineSheet() {
    const l = bookLines(true).filter((x) => x.id === ui.ln), t = l[0]; if (!t) return ''; const locked = isClosed(t.month) && !t.late, to = t.kind === 'transfer' && t.other && t.other !== t.acct, v = (x) => `<span>${x}</span>`;
    const count = !canFlag(t) ? '' : locked ? row('Counts as', v(t.oneoff ? 'One-off' : 'Every month')) : `<div class="er"><span class="er-l">Counts as</span><div class="seg-ctl" role="group" aria-label="Counts as">${[[false, 'Every month'], [true, 'One-off']].map(([o, n]) => `<button type="button" class="${!!t.oneoff === o ? 'on' : ''}" ${!!t.oneoff === o ? '' : `data-act="oneoff" data-v="${t.id}"`} aria-pressed="${!!t.oneoff === o}">${n}</button>`).join('')}</div></div>`;
    return `<div class="sheet-bg" data-act="ln-close"></div><section class="sheet" role="dialog" aria-modal="true" aria-label="${esc(lineName(t))}"><div class="card-h"><h2>${esc(lineName(t))}</h2><button type="button" class="btn-ghost" data-act="ln-close">Close</button></div>
      <div class="er-list">${row('Amount', v(`<b class="num">${eurL(C.r2(C.sum(l, (x) => x.amt)), 2)}</b>`))}${row('Date', v(`${fmtDate(t.date)} ${t.date.slice(0, 4)}`))}${row('Account', v(esc(accName(t.acct))))}${row('For', locked ? v(esc(to ? 'To ' + accName(t.other) : t.cat)) : `<select data-tx="${t.id}" class="pick-cat" aria-label="Category">${catOptions(to ? '' : t.cat, t)}</select>`)}${count}</div>
      <p class="sm muted ln-d">${esc(t.desc)}</p>${ui.ruleOffer ? ruleOfferHtml() : ''}${locked ? `<div class="row end"><span class="sm muted grow">${esc(ML(t.month, true))} is closed</span><button type="button" class="btn-ghost" data-act="reopen" data-v="${t.month}">Reopen</button></div>` : ''}</section>`;
  }
  // quick add lives in a sheet opened from the + in the header
  function sheetHtml() {
    if (ui.ln) return lineSheet(); if (!ui.sheetOpen) return ''; const ed = !!(ui.pre && ui.pre.edit); const title = ed ? 'Edit entry' : 'New entry';
    return `<div class="sheet-bg" data-act="sheet-close"></div><section class="sheet" role="dialog" aria-modal="true" aria-label="${title}"><div class="card-h"><h2>${title}</h2><span class="row">${ed ? `<button type="button" class="btn-ghost" data-act="entry-del" data-v="${ui.pre.edit}">${ui.armed === ui.pre.edit ? 'Delete?' : 'Delete'}</button>` : ''}<button type="button" class="btn-ghost" data-act="sheet-close">${ed ? 'Cancel' : 'Close'}</button></span></div>
      ${entryForm()}</section>`;
  }
  document.addEventListener('keydown', (ev) => { const c = ev.target.closest && ev.target.closest('td[role="button"]'); if (c && (ev.key === 'Enter' || ev.key === ' ')) { ev.preventDefault(); c.click(); } });
