'use strict';
  // ---------- Forecast: the result (chart, goals, by year) and the assumptions it reads. Every figure comes from fcRun() ----------
  function goalsCard() {
    const gs = goalStatus(), pace = (g) => (g.accounts ? null : book().paceTo(g.target)); if (!gs.length) return '';
    return '<section class="card"><div class="card-h"><h2>Goals</h2></div><ul class="bars">' + gs.map((g) => barRow({ label: esc(g.name), value: g.now, fmt: (v) => frNum(Math.round(v)), max: g.target, right: '<span class="br-c num">' + frNum(Math.round(g.target)) + '</span>', detail: g.reached ? 'Reached' : g.date ? 'Plan ' + ML(g.date.slice(0, 7), true) + (pace(g) ? ' · your pace ' + ML(pace(g).slice(0, 7), true) : '') : 'Not by ' + yearCode(fcY1() + FC_YEARS - 1, 'F') })).join('') + '</ul></section>';
  }
  // real columns first (the last full fiscal year, the last 12 months), then each year of the plan, all in the same shape
  const fcLines = () => S.plan.income.filter((l) => l.on !== false);
  const fcLast12 = () => D.complete.filter((k) => k >= book().first).slice(-12);
  function fcCols() {
    const B = book(), f = fcRun(), ks = fcLast12(), y = fyOf(f.startKey), full = [y, y - 1].map((n) => D.complete.filter((k) => fyOf(k) === n)).find((l) => l.length === 12); const real = (l, h, sub) => ({ h, sub, fig: Engine.yearOfPlan(null, B.period(l), fcLines()), b: worthOf(l[l.length - 1]), gain: C.sum(l, (k) => B.month(k).walk.gains + B.month(k).walk.interest) });
    return [full && real(full, yearCode(fyOf(full[0]), 'A')), ks.length && real(ks, 'Total', `last ${ks.length} month${ks.length > 1 ? 's' : ''}`)].filter(Boolean).concat(f.years.map((x) => ({ h: x.code, sub: x.sub, cls: 'tm-plan', fig: x.fig, b: worthOf('y' + x.year), gain: C.sum(Object.values(x.gain)), real: x.real })));
  }
  function fcTable() {
    const cols = fcCols(), open = otOpen(), lines = fcLines(), ids = [...new Set(['pay', 'bonus', 'other'].concat(lines.map((l) => l.id), cols.flatMap((q) => Object.keys(q.fig.lines))))]; const nm = (id) => { const l = lines.find((x) => x.id === id); return l ? l.name || 'Income' : id === 'pay' ? 'Net pay' : id === 'bonus' ? 'Bonus' : id === 'other' ? 'Other income' : 'Paid into ' + accName(id.slice(5)); };
    const row = (cls, l, get) => `<tr class="${cls}"><th scope="row" class="tm-l">${l}</th>${cols.map((q) => `<td class="num ${q.cls || ''}">${tmNum(get(q), cls === 'tot')}</td>`).join('')}</tr>`, grp = (l) => `<tr class="tm-g"><th scope="rowgroup" class="tm-l">${l}</th><td colspan="${cols.length}"></td></tr>`, some = (get) => cols.some((q) => Math.abs(get(q) || 0) >= 0.5);
    const body = grp('Money in') + ids.map((id) => [nm(id), (q) => q.fig.lines[id] || 0]).filter(([, get]) => some(get)).map(([n, get]) => row('', esc(n), get)).join('') + row('tot', 'Money in', (q) => q.fig.in.total)
      + grp('Costs') + C.BUCKET6.map(([b, n]) => row('ot-bk', esc(n), (q) => q.fig.cost[b] || 0)).join('') + row('tot', 'Costs', (q) => q.fig.cost.total)
      + row('tot', otToggle('left', 'Left over'), (q) => q.fig.left) + (open.left ? otWent().map(([n, get]) => [n, (q) => get(q.fig)]).filter(([, get]) => some(get)).map(([n, get]) => row('ot-sub', esc(n), get)).join('') : '')
      + grp('Wealth') + row('', 'Market gains and interest', (q) => q.gain) + worthRows(cols).map(([l, get, cls]) => row(cls, l, get)).join('') + row('tot', 'Net worth', (q) => q.b.total) + row('', "Net worth, today's money", (q) => (q.real == null ? null : q.real));
    return `<div class="tm-w ot-w"><table class="tm-t ot-t"><thead><tr><th scope="col" class="tm-l">EUR</th>${cols.map((q) => `<th scope="col" class="num ${q.cls || ''}">${esc(q.h)}${q.sub ? `<small>${esc(q.sub)}</small>` : ''}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table></div>`;
  }
  function vForecast() {
    if (!S.accounts.length) return emptyState(); const as = ui.fcTab === 'as' || !D.keys.length;
    return `<div class="row ot-top">${otSeg('tab', as ? 'as' : 'res', [['res', 'Result'], ['as', 'Assumptions']])}</div>${as ? asPage() : `${ocCard()}${goalsCard()}
      <section class="card" id="sec-table"><div class="card-h"><h2>By year</h2></div>${fcTable()}</section>`}`;
  }

  // ---------- assumptions: income, costs, savings order, returns, tax rate and inflation ----------
  // Annual figures only. Typed values are blue; computed ones are black. Nothing here opens a panel or a browser date field.
  const asNum = (s) => { s = String(s == null ? '' : s).trim(); if (!s) return null; const v = parseFloat(s.replace(/[\s,€%]/g, '').replace('−', '-')); return isNaN(v) ? null : v; };
  const asPct = (v) => (v == null ? '' : String(Math.round(v * 10000) / 100));
  const asIn = (path, val, label) => `<input class="inp num as-in${val == null || val === '' ? '' : ' typed'}" inputmode="decimal" data-as="${path}" value="${val == null ? '' : esc(String(val))}" aria-label="${esc(label)}">`;
  function asHead(title, note) { return `<div class="card-h"><h2>${esc(title)}</h2>${note ? `<span class="muted sm">${esc(note)}</span>` : ''}</div>`; }

  // a year picker: this year to the end of the forecast
  const asYearSel = (attr, val) => { const y1 = fcYStart(); const ys = []; for (let y = y1 - 1; y <= y1 + FC_YEARS - 1; y++) ys.push(y); if (val && !ys.includes(+val)) ys.unshift(+val);
    return `<select class="sel as-sel" ${attr} aria-label="Starting year">${ys.map((y) => `<option value="${y}"${+val === y ? ' selected' : ''}>FY${String(y).slice(2)}</option>`).join('')}</select>`; };
  // the accounts money left over can go to
  const asCan = () => byType().filter((a) => ['savings', 'invested', 'locked'].includes(a.type)), asAccs = (sel) => asCan().map((a) => `<option value="${a.id}"${sel === a.id ? ' selected' : ''}>${esc(a.name)}</option>`).join('');
  // the last 12 months, beside each line of the plan
  const asReal = () => { const ks = fcLast12(); return ks.length ? book().period(ks) : null; }, asRealH = '<th class="num">Last 12 months</th>';
  // income: lines of a yearly amount, a starting year and a growth rate after it; optional straight into an account
  function asIncome(A) {
    const to = (l) => `<select class="sel as-sel" data-asi="${esc(l.id)}" data-f="account" aria-label="Goes to"><option value="">Savings order</option>${asAccs(l.account)}</select>`;
    const p = asReal(), got = p ? Engine.incomeLines(p, fcLines()) : {};
    const rows = A.income.map((l) => `<tr><td><input class="inp as-name" data-asi="${esc(l.id)}" data-f="name" value="${esc(l.name || '')}" aria-label="Line name"></td><td class="num">${tmNum(got[l.id] || 0)}</td>
      <td class="num"><input class="inp num as-in typed" inputmode="decimal" data-asi="${esc(l.id)}" data-f="amount" value="${l.amount == null ? '' : frNum(Math.round(+l.amount || 0))}" aria-label="${esc(l.name || 'Line')} a year"></td>
      <td>${asYearSel(`data-asi="${esc(l.id)}" data-f="from"`, l.from)}</td>
      <td class="num"><input class="inp num as-in typed" inputmode="decimal" data-asi="${esc(l.id)}" data-f="growth" value="${asPct(l.growth)}" aria-label="${esc(l.name || 'Line')} growth a year"></td>
      <td>${to(l)}</td><td class="num"><button type="button" class="btn-x" data-as-del="${esc(l.id)}" aria-label="Remove ${esc(l.name || 'line')}">${icon('x', 'sm')}</button></td></tr>`).join('');
    return `<section class="card" id="as-income">${asHead('Income a year')}
      <div class="as-x"><table class="tbl as-t"><colgroup><col><col class="as-c-amt"><col class="as-c-amt"><col class="as-c-yr"><col class="as-c-g"><col class="as-c-to"><col class="as-c-x"></colgroup><thead><tr><th>Line</th>${asRealH}<th class="num">A year</th><th>From</th><th class="num">Growth %</th><th>Goes to</th><th></th></tr></thead><tbody>${rows || '<tr><td class="muted" colspan="7">No income lines.</td></tr>'}</tbody></table></div>
      <div class="row wrap as-add"><button type="button" class="btn-sm" data-as-add>${icon('plus', 'sm')}Add line</button></div></section>`;
  }
  // costs: lines like income, each in one of the six buckets: a yearly amount, a starting year and a growth rate after it
  function asCosts(A) {
    const cat = (l) => `<select class="sel as-sel as-cat" data-asc="${esc(l.id)}" data-f="bucket" aria-label="Cost group">${C.BUCKET6.map(([k, n]) => `<option value="${k}"${l.bucket === k ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select>`;
    // the first line of a group carries what the group really cost, and how far its plan is from it
    const p = asReal(), first = (l) => p && A.costs.find((x) => x.bucket === l.bucket) === l, plan = (b) => C.sum(A.costs.filter((x) => x.bucket === b), (x) => +x.amount || 0);
    const rows = A.costs.map((l) => `<tr><td>${cat(l)}</td><td class="num">${first(l) ? tmNum(p.cost[l.bucket] || 0) : ''}</td>
      <td class="num"><input class="inp num as-in typed" inputmode="decimal" data-asc="${esc(l.id)}" data-f="amount" value="${l.amount == null ? '' : frNum(Math.round(+l.amount || 0))}" aria-label="Cost a year"></td>
      <td>${asYearSel(`data-asc="${esc(l.id)}" data-f="from"`, l.from)}</td>
      <td class="num"><input class="inp num as-in typed" inputmode="decimal" data-asc="${esc(l.id)}" data-f="growth" value="${asPct(l.growth)}" aria-label="Cost growth a year"></td>
      <td class="num">${first(l) ? changeH(plan(l.bucket) - p.cost[l.bucket], true) : ''}</td><td class="num"><button type="button" class="btn-x" data-as-delc="${esc(l.id)}" aria-label="Remove line">${icon('x', 'sm')}</button></td></tr>`).join('');
    return `<section class="card" id="as-costs">${asHead('Costs a year')}
      <div class="as-x"><table class="tbl as-t"><colgroup><col><col class="as-c-amt"><col class="as-c-amt"><col class="as-c-yr"><col class="as-c-g"><col class="as-c-to"><col class="as-c-x"></colgroup><thead><tr><th>Group</th>${asRealH}<th class="num">A year</th><th>From</th><th class="num">Growth %</th><th class="num">Change</th><th></th></tr></thead><tbody>${rows || '<tr><td class="muted" colspan="7">No cost lines.</td></tr>'}</tbody></table></div>
      <div class="row wrap as-add"><button type="button" class="btn-sm" data-as-addc>${icon('plus', 'sm')}Add line</button></div></section>`;
  }

  // savings order: rules applied to what is left each year, top first. Each rule: type, account, amount, from and until years.
  const AS_RULES = [['keep', 'Keep in current accounts up to', 'eur'], ['fixed', 'Fixed a month', 'eur'], ['year', 'Fixed a year', 'eur'], ['cap', 'Fill to its ceiling', ''], ['target', 'Fill up to a balance', 'eur'], ['share', 'Share of what is left', 'pct'], ['rest', 'The rest', ''], ['out', 'Take out', 'eur']];
  const asRuleOf = (k) => AS_RULES.find((x) => x[0] === k) || AS_RULES[6];
  const asUntilSel = (attr, val) => { const y1 = fcYStart(); const ys = []; for (let y = y1; y <= y1 + FC_YEARS - 1; y++) ys.push(y);
    return `<select class="sel as-sel" ${attr} aria-label="Until year"><option value="">No end</option>${ys.map((y) => `<option value="${y}"${val && +String(val).slice(0, 4) === y ? ' selected' : ''}>FY${String(y).slice(2)}</option>`).join('')}</select>`; };
  function asOrder(A) {
    const n = A.order.length; const id = (r) => esc(r.id);
    const rows = A.order.map((r, i) => { const [k, , u] = asRuleOf(r.rule); const val = r.amount == null ? '' : u === 'pct' ? asPct(r.amount) : frNum(Math.round(+r.amount || 0));
      const fy = r.from ? +String(r.from).slice(0, 4) : '';
      return `<li class="as-o${r.on === false ? ' off' : ''}"><span class="as-n num">${i + 1}</span><label class="chk"><input type="checkbox" data-aso="${id(r)}" data-f="on" ${r.on === false ? '' : 'checked'} aria-label="On"></label>
      <select class="sel as-sel" data-aso="${id(r)}" data-f="rule" aria-label="Rule">${AS_RULES.map(([v, l]) => `<option value="${v}"${k === v ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>
      ${k === 'keep' ? '<span class="as-acc muted sm">Current accounts</span>' : `<select class="sel as-sel as-acc" data-aso="${id(r)}" data-f="account" aria-label="Account">${asAccs(r.account)}</select>`}
      ${u ? `<input class="inp num as-in typed" inputmode="decimal" data-aso="${id(r)}" data-f="amount" value="${val}" aria-label="${u === 'pct' ? 'Share %' : 'Amount'}"><span class="muted sm as-u">${u === 'pct' ? '%' : k === 'fixed' ? 'a month' : k === 'keep' || k === 'target' ? 'balance' : 'a year'}</span>` : '<span class="as-in"></span><span class="as-u"></span>'}
      <div class="as-o2"><span class="muted sm">From</span>${asYearSel(`data-aso="${id(r)}" data-f="from"`, fy || fcYStart())}<span class="muted sm">until</span>${asUntilSel(`data-aso="${id(r)}" data-f="to"`, r.to)}<span class="grow"></span>
      <button type="button" class="btn-x" data-as-up="${i}" aria-label="Move up"${i === 0 ? ' disabled' : ''}><span class="flip">${icon('chevD', 'sm')}</span></button><button type="button" class="btn-x" data-as-dn="${i}" aria-label="Move down"${i === n - 1 ? ' disabled' : ''}>${icon('chevD', 'sm')}</button><button type="button" class="btn-x" data-as-delo="${id(r)}" aria-label="Remove rule">${icon('x', 'sm')}</button></div></li>`; }).join('');
    // first forecast year: what each rule placed, and any fixed amount that did not fit
    const f = fcRun(); const y = f.years[0]; const nm = (r) => { const [k, l] = asRuleOf(r.rule); return k === 'keep' ? l : l + ', ' + accName(r.account); };
    const chk = y ? A.order.filter((r) => Math.abs(y.placed[r.id] || 0) >= 0.5).map((r) => `<tr><th scope="row">${esc(nm(r))}</th><td class="num">${tmNum(y.placed[r.id])}</td></tr>`).join('') : '';
    const left = y ? y.left - C.sum(A.order, (r) => y.placed[r.id] || 0) : 0;
    return `<section class="card" id="as-order">${asHead('Savings order')}<ol class="as-ol">${rows || '<li class="muted">No rules: everything stays in current accounts.</li>'}</ol>
      <div class="row wrap as-add"><button type="button" class="btn-sm" data-as-addo>${icon('plus', 'sm')}Add rule</button></div>
      ${y ? `<table class="tbl as-t as-chk"><thead><tr><th>${esc(y.code)}${y.part < 1 ? ', rest of the year' : ''}, EUR</th><th class="num">Placed</th></tr></thead><tbody>${chk}${Math.abs(left) >= 0.5 ? `<tr><th scope="row">Income paid straight in, and the remainder in current accounts</th><td class="num">${tmNum(left)}</td></tr>` : ''}<tr class="tot"><th scope="row">Left over</th><td class="num">${tmNum(y.left, true)}</td></tr></tbody></table>${y.short >= 0.5 ? `<p class="sm as-warn">Fixed amounts ${esc(eurT(y.short))} more than what is left in ${esc(y.code)}.</p>` : ''}` : ''}</section>`;
  }

  function asReturns() {
    const rows = asCan().map((a) => `<tr><th scope="row">${esc(a.name)}</th><td class="num">${pct1((book().position(a.id) || {}).last12)}</td><td class="num">${asIn(`return.${a.id}`, asPct(a.return), a.name + ' return')}</td><td class="num">${asIn(`limit.${a.id}`, a.limit, a.name + ' ceiling')}</td></tr>`).join('');
    return rows ? `<section class="card" id="as-returns">${asHead('Returns')}<div class="as-x"><table class="tbl as-t"><thead><tr><th>Account</th>${asRealH}<th class="num">Return %</th><th class="num">Ceiling €</th></tr></thead><tbody>${rows}</tbody></table></div></section>` : '';
  }
  const asGeneral = (A) => `<section class="card" id="as-general">${asHead('General')}<table class="tbl as-t"><tbody><tr><th scope="row">Marginal tax rate %</th><td class="num">${asIn('marginalRate', asPct(A.marginalRate), 'Marginal tax rate')}</td></tr><tr><th scope="row">Inflation %</th><td class="num">${asIn('inflation', asPct(A.inflation), 'Inflation a year')}</td></tr></tbody></table></section>`;

  function asPage() {
    const A = S.plan; const start = !A.income.length && !A.costs.length && usualOf(book().now) ? `<section class="card"><div class="card-h"><h2>No plan yet</h2><button type="button" class="btn" data-as-seed>Start from my usual month</button></div></section>` : '';
    return `${start}<div class="as-grid"><div class="as-col">${asIncome(A)}${asCosts(A)}</div><div class="as-col">${asOrder(A)}${asReturns()}${asGeneral(A)}</div></div>`;
  }

  // ---- events ----
  const asSave = () => { save(); changed(); };
  document.addEventListener('change', (ev) => {
    const x = ev.target; if (!x || !x.closest || !x.closest('#main') || ui.view !== 'forecast') return; const A = S.plan;
    if (x.dataset.as) { const v = asNum(x.value), [f, id] = x.dataset.as.split('.'); if (!id) A[f] = (v || 0) / 100; else if (v == null) delete acc(id)[f]; else acc(id)[f] = f === 'return' ? v / 100 : v; asSave(); return; }
    if (x.dataset.asc) { const l = A.costs.find((o) => o.id === x.dataset.asc); if (!l) return; const f = x.dataset.f;
      if (f === 'bucket') l.bucket = x.value; else if (f === 'amount') l.amount = asNum(x.value) || 0; else if (f === 'growth') l.growth = (asNum(x.value) || 0) / 100; else if (f === 'from') l.from = +x.value || null; asSave(); return; }
    if (x.dataset.asi) { const l = A.income.find((o) => o.id === x.dataset.asi); if (!l) return; const f = x.dataset.f;
      if (f === 'name') l.name = x.value.trim() || l.name; else if (f === 'amount') l.amount = asNum(x.value) || 0; else if (f === 'growth') l.growth = (asNum(x.value) || 0) / 100;
      else if (f === 'from') l.from = +x.value || null; else if (f === 'account') { if (x.value) l.account = x.value; else delete l.account; } asSave(); return; }
    if (x.dataset.aso) { const r = A.order.find((o) => o.id === x.dataset.aso); if (!r) return; const f = x.dataset.f;
      if (f === 'on') r.on = x.checked;
      else if (f === 'rule') { r.rule = x.value; if (r.rule === 'keep') delete r.account; else if (!r.account) r.account = (asCan()[0] || {}).id; if (r.rule === 'share' && !(r.amount > 0 && r.amount <= 1)) r.amount = 0.5; else if (r.rule !== 'share' && r.amount != null && r.amount <= 1) r.amount = 0; delete r.name; }
      else if (f === 'account') { r.account = x.value; delete r.name; }
      else if (f === 'from') { if (+x.value <= fcYStart()) delete r.from; else r.from = String(+x.value); }
      else if (f === 'to') { if (x.value) r.to = String(+x.value); else delete r.to; }
      else { let v = asNum(x.value); if (v != null && r.rule === 'share') v = Math.min(100, Math.max(0, v)) / 100; r.amount = v || 0; }
      asSave(); }
  });
  document.addEventListener('click', (ev) => {
    const b = ev.target.closest && ev.target.closest('[data-as-del],[data-as-add],[data-as-delc],[data-as-addc],[data-as-up],[data-as-dn],[data-as-delo],[data-as-addo],[data-as-seed]'); if (!b || b.disabled || ui.view !== 'forecast') return; const A = S.plan; const d = b.dataset; if ('asSeed' in d) return planFromUsual();
    if (d.asDel) { const undo = snap(); A.income = A.income.filter((o) => o.id !== d.asDel); asSave(); toast('Line removed', undo); return; }
    if (d.asDelc) { const undo = snap(); A.costs = A.costs.filter((o) => o.id !== d.asDelc); asSave(); toast('Line removed', undo); return; }
    if (d.asDelo) { const undo = snap(); A.order = A.order.filter((o) => o.id !== d.asDelo); asSave(); toast('Rule removed', undo); return; }
    if ('asAddo' in d) A.order.push({ id: 'o' + Date.now().toString(36), rule: 'fixed', account: (asCan()[0] || {}).id, amount: 0 });
    else if ('asAddc' in d) A.costs.push({ id: 'c' + Date.now().toString(36), bucket: 'lifestyle', amount: 0, from: fcYStart(), growth: A.inflation || 0 });
    else if ('asAdd' in d) A.income.push({ id: 'i' + Date.now().toString(36), name: 'New income', amount: 0, from: fcYStart(), growth: 0 });
    else if (d.asUp != null || d.asDn != null) { const i = +(d.asUp != null ? d.asUp : d.asDn); const j = d.asUp != null ? i - 1 : i + 1; if (j < 0 || j >= A.order.length) return; const t = A.order[i]; A.order[i] = A.order[j]; A.order[j] = t; }
    else return; asSave();
  });
