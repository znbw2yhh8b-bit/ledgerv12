'use strict';
  // ---------- Wealth: what each account is worth today and at the end of each month. Every balance comes from book() ----------
  // one column a month: b = balances at its end, walk = how it got there
  const wCols = () => { const B = book(), last = Object.keys(S.settings.closed || {}).sort().pop() || ''; return B.keys.slice(-13).map((k) => { const m = B.month(k); return { key: k, h: monCode(k, m.current ? 'C' : 'A'), kind: m.current ? 'C' : 'A', cls: m.current ? 'tm-now' : '', walk: m.walk, b: worthOf(k), toClose: !m.current && !m.closed && k > last }; }); };
  const wName = (a) => `<button type="button" class="lnk" data-ot="acc" data-v="${esc(a.id)}">${esc(a.name)}</button>`; // an account opens in the chart
  // a bank line moved to an account in another currency: how much arrived, and the bank's fee
  const mvLine = (id) => { const l = D.txs.filter((x) => x.id === id); return l.length ? { ...l[0], amt: C.r2(C.sum(l, (x) => x.amt)) } : null; };
  function moveHtml() {
    const mv = ui.mv; if (!mv) return ''; const t = mvLine(mv.id), a = acc(mv.to); if (!t) return ''; const x = S.corrections[mv.id] || {};
    return `<div class="sheet-bg" data-act="mv-close"></div><section class="sheet" role="dialog" aria-modal="true" aria-label="Moved to ${esc(a.name)}"><div class="card-h"><h2>Moved to ${esc(a.name)}</h2><button type="button" class="btn-ghost" data-act="mv-close">Cancel</button></div>
      <form id="mv-form" class="eform" autocomplete="off"><div class="er-list">${row('Left your account', `<span class="num">${money(null, Math.abs(t.amt))}</span>`)}${row('Of which bank fee, €', `<input id="mv-fee" class="num" inputmode="decimal" placeholder="0" value="${esc(x.fee || '')}" aria-label="Bank fee in euros">`)}${isUsd(a) ? row('Arrived, $', `<input id="mv-in" class="num" inputmode="decimal" value="${esc(x.amountIn || '')}" aria-label="Amount that arrived, in dollars" required>`) : ''}</div><button class="btn q-go" type="submit">Save</button></form></section>`;
  }
  // the choices on a line in Transactions: the other account of a transfer. A current account with its own bank file is found by itself, so it shows only where it is the answer
  const moveList = (t) => byType().filter((a) => a.id !== t.acct && (a.type !== 'cash' || !hasFile(a.id) || (t.kind === 'transfer' && a.id === t.other)));
  const moveOptions = (t) => { const l = moveList(t); return l.length ? `<optgroup label="Transfer ${t.amt < 0 ? 'to' : 'from'}">${l.map((a) => `<option value="to:${a.id}" ${t.kind === 'transfer' && t.other === a.id ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</optgroup>` : ''; };
  function applyMove(id, to, x) {
    const a = acc(to), t = D.txs.find((y) => y.id === id); if (a.since && t.date < a.since) { if (S.balances.some((b) => b.account === to && b.date < a.since)) return toast(`${a.name} starts on ${fmtDate(a.since)}, after this line`); a.since = t.date; }
    const undo = setLine(id, { category: null, other: to, amountIn: null, fee: null, ...x }); toast(t.amt < 0 ? `Moved to ${a.name}` : `Comes from ${a.name}`, undo);
  }
  document.addEventListener('submit', (ev) => {
    if (!ev.target || ev.target.id !== 'mv-form') return; ev.preventDefault(); ev.stopImmediatePropagation(); const mv = ui.mv, t = mvLine(mv.id); const fee = num((document.getElementById('mv-fee') || {}).value) || 0, el = document.getElementById('mv-in'), inn = el ? num(el.value) : null;
    if (fee < 0 || fee >= Math.abs(t.amt)) return toast('The fee must be less than the amount'); if (el && !(inn > 0)) return toast('Type the amount that arrived'); ui.mv = null; applyMove(mv.id, mv.to, { ...(fee ? { fee } : {}), ...(inn ? { amountIn: inn } : {}) });
  }, true);
  document.addEventListener('click', (ev) => { if (ev.target.closest('[data-act="mv-close"]')) { ui.mv = null; render(); } });

  // the form to type today's balances: what the engine expects, and what you see at the bank
  function balForm() {
    const B = book(); let rows = '';
    for (const [t, l] of TYPES) {
      const as = S.accounts.filter((a) => a.type === t); if (!as.length) continue;
      rows += `<tr class="grp-h"><td colspan="3">${esc(l)}</td></tr>` + as.map((a) => { const x = B.balance(a.id, B.today); return `<tr><td>${esc(a.name)}</td><td class="num"><b>${money(a, x.amount)}</b>${x.confirmed ? `<div class="muted sm">${fmtDate(x.confirmed)}</div>` : ''}</td><td class="num"><input class="inp num xc-in" inputmode="decimal" data-xacct="${a.id}" data-cur="${a.currency}" data-ledger="${x.amount}" aria-label="${esc(a.name)} today${isUsd(a) ? ', in dollars' : ''}"><div class="gap sm" id="gap-${a.id}"></div></td></tr>`; }).join('');
    }
    const usd = S.accounts.some(isUsd); const r = usd ? rateOn() : null;
    return `<form id="xcheck"><div class="tbl-w"><table class="tbl xc"><thead><tr><th>Account</th><th class="num">Expected</th><th class="num">At the bank</th></tr></thead><tbody>${rows}</tbody></table></div>
      ${usd ? `<label class="ctl"><span class="ctl-l">Dollars for 1 €</span><span class="ctl-r"><input id="xc-rate" class="inp num w7" inputmode="decimal" placeholder="${r ? r.toFixed(4) : 'e.g. 1.10'}"></span></label>` : ''}
      <div class="row end"><span class="muted sm grow">Fill only what you checked.</span><button class="btn-sm" type="submit">Save and record</button></div></form>`;
  }
  function balSheetHtml() {
    return ui.balSheet ? `<div class="sheet-bg" data-act="bal-close"></div><section class="sheet" id="bal" role="dialog" aria-modal="true" aria-label="Update balances"><div class="card-h"><h2>Update balances</h2><button type="button" class="btn-ghost" data-act="bal-close">Close</button></div>${S.accounts.length ? balForm() : '<p class="muted sm">Add an account in Settings first.</p>'}</section>` : '';
  }

  const wN = (v, tot) => (v == null ? '' : tmNum(v, tot));
  function wTable(cols, rows) {
    const head = `<tr><th scope="col" class="tm-l">EUR</th>${cols.map((c) => `<th scope="col" class="num ${c.cls || ''}">${c.kind === 'A' ? `<button type="button" class="tm-hb" data-act="tm-month" data-m="${c.key}">${esc(c.h)}</button>${c.toClose ? '<small class="muted w-tc">to close</small>' : ''}` : esc(c.h)}</th>`).join('')}</tr>`;
    const body = rows.map(([lab, get, cls]) => (get === 'h' ? `<tr class="tm-g"><th scope="rowgroup" class="tm-l">${lab}</th><td colspan="${cols.length}"></td></tr>` : `<tr class="${cls || ''}"><th scope="row" class="tm-l">${lab}</th>${cols.map((c) => `<td class="num ${c.cls || ''}">${wN(get(c), cls === 'tot')}</td>`).join('')}</tr>`)).join('');
    return `<div class="tm-w ot-w w-w"><table class="tm-t ot-t"><thead>${head}</thead><tbody>${body}</tbody></table></div>`;
  }
  // money lent: outside net worth, not a cost and not income when it comes back
  function loanCard() {
    const B = book(), ks = B.keys.slice(-12); return B.loans.map((l) => { const sent = ks.map((k) => ({ k, v: Math.max(0, B.month(k).lent) })), mx = Math.max(1, ...sent.map((x) => x.v));
      const bars = sent.some((x) => x.v > 0) ? `<div class="pl-bars">${sent.map((x, i) => `<div class="pl-b"><div class="pl-f" style="height:${Math.round((x.v / mx) * 100)}%"></div><span class="axis">${sent.length > 8 && (sent.length - 1 - i) % 2 ? '&nbsp;' : esc(monCode(x.k, ''))}</span></div>`).join('')}</div>` : '';
      return foldCard('loan-' + l.id, `${esc(l.name)}’s loan`, eur(l.owed), 'owed · not in net worth', `${bars}
      <table class="tm-t ot-t w-kv"><tbody><tr><th class="tm-l">Owed on ${esc(fmtDate(l.asOf))}</th><td class="num">${tmNum(l.base)}</td></tr><tr><th class="tm-l">Sent since</th><td class="num">${tmNum(l.sent)}</td></tr><tr><th class="tm-l">Repaid since</th><td class="num">${tmNum(-l.back)}</td></tr><tr class="tot"><th class="tm-l">Owed today</th><td class="num">${tmNum(l.owed, true)}</td></tr></tbody></table>`); }).join('');
  }
  // balances by group, each open to its accounts: cols = [{ b }], for Wealth and Forecast. The plan keeps the current accounts as one
  const worthRows = (cols) => GRP.flatMap(([g, l]) => { const mine = byType().filter((a) => grpOf(a) === g && cols.some((c) => Math.abs(c.b[a.id] || 0) >= 0.5)); const plan = g === 'cur' && cols.some((c) => c.b[mine.length && mine[0].id] === undefined); return !mine.length && !cols.some((c) => Math.abs(groupSums(c.b)[g] || 0) >= 0.5) ? [] : [[plan ? esc(l) : otToggle('g:' + g, l), (c) => groupSums(c.b)[g] || 0, 'ot-bk']].concat(!plan && otOpen()['g:' + g] ? mine.map((a) => [wName(a), (c) => c.b[a.id], 'ot-sub']) : []); });
  function vWorth() {
    if (!D.keys.length) return emptyState(); const cols = wCols();
    const rows = worthRows(cols).concat([['Net worth', (c) => c.b.total, 'tot']]);
    // how net worth moved, under the balances like the metrics on Over time
    const walk = [['Left over', 'left'], ['Lent', 'lent'], ['Market gains', 'gains'], ['Interest to confirm', 'interest'], ['Exchange rate', 'exchange'], ['Not explained', 'unexplained'], ['Other side not here', 'oneSided'], ['New accounts', 'opening']].filter(([, f]) => f === 'left' || cols.some((c) => Math.abs(c.walk[f]) >= 0.5)).map(([l, f]) => [l, (c) => c.walk[f]]);
    return `${ocCard()}
      <section class="card"><div class="card-h"><h2>By month</h2></div>${wTable(cols, rows.concat([[otToggle('walk', 'What changed'), 'h']], otOpen().walk ? walk : []))}</section>
      ${loanCard()}${balSheetHtml()}${sheetHtml()}${moveHtml()}`;
  }
  after.worth = () => document.querySelectorAll('.w-w').forEach(toNow);
