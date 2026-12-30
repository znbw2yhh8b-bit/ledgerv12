'use strict';
  // ---------- Wealth: balances and months from book(), year ends from fcRun() ----------
  const W_MONTHS = 12; // months shown before the current one
  // one column a month (b = balance at its end by row, walk = how it got there), then one a year from the forecast
  function wCols() {
    if (D.wCols) return D.wCols; const B = book(), last = Object.keys(S.settings.closed || {}).sort().pop() || '';
    const act = B.keys.slice(-W_MONTHS - 1).map((k) => { const m = B.month(k), b = {}; m.accounts.forEach((r) => { const x = rowOf(acc(r.account)); b[x] = (b[x] || 0) + r.end; }); b.total = m.walk.end; const toClose = !m.current && !m.closed && k > last;
      return { key: k, h: monCode(k, m.current ? 'C' : 'A'), kind: m.current ? 'C' : 'A', cls: m.current ? 'tm-now' : '', walk: m.walk, b, toClose, est: m.current || toClose || m.accounts.some((r) => r.estimated && Math.abs(r.end) >= 0.5 && acc(r.account).type !== 'deposit') }; });
    return (D.wCols = act.concat(fcRun().years.map((y) => ({ key: 'y' + y.year, h: y.code, kind: 'F', cls: 'tm-plan', b: { ...y.end, total: y.endTotal }, real: y.real }))));
  }

  // ---------- Reconcile: what the engine could not explain, for every account and every month ----------
  const rcN = (v) => (v == null || Math.abs(v) < 0.005 ? '<span class="muted">–</span>' : (v < 0 ? '(' : '') + Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + (v < 0 ? ')' : ''));
  const rcRow = (label, value, cls) => `<div class="rc-r ${cls || ''}"><span>${label}</span><span class="num">${value}</span></div>`;
  const rcMore = (key, label, body, cls) => `<details class="${cls || 'rc-more'}" data-k="${esc(key)}"${ui.dOpen[key] ? ' open' : ''}><summary>${label}</summary>${body}</details>`;
  const rcBtn = (act, label, data) => `<button type="button" class="btn-sm" data-act="${act}" ${data}>${label}</button>`;
  const rcTitle = (a, k) => `${esc(a.name)}${isUsd(a) ? ' <span class="muted">USD</span>' : ''}, ${esc(ML(k))}`;
  function rcGap(k, t) {
    const a = acc(t.account), key = `rc-${t.account}-${t.date}`; const ls = book().entries.flatMap((e) => e.posts.filter((p) => p.account === t.account && p.day > t.since && p.day <= t.date).map((p) => ({ e, p }))).sort((x, y) => x.p.day.localeCompare(y.p.day)); const moved = C.sum(ls, (x) => x.p.amount);
    const lines = ls.map(({ e, p }) => rcRow(`${esc(fmtDate(e.date))} · ${esc(e.text || e.category || 'Transfer')}`, rcN(p.amount))).join('') || '<p class="muted sm">No lines in this period.</p>'; const d = `data-a="${t.account}" data-d="${t.date}" data-v="${t.amount}"`;
    return `<div class="rc2">${rcRow(rcTitle(a, k), t.kind === 'interest' ? `${rcN(t.amount)} to confirm` : `<span class="rc-bad-t">${rcN(Math.abs(t.amount))} ${t.amount < 0 ? 'missing' : 'too much'}</span>`, 'rc-h')}
      ${rcRow(`Balance on ${esc(fmtDate(t.since))}`, rcN(C.r2(t.expected - moved)))}${rcRow(`${ls.length} line${ls.length === 1 ? '' : 's'} since`, rcN(moved))}${rcRow('Should be', rcN(t.expected), 'rc-sum')}${rcRow(`Confirmed on ${esc(fmtDate(t.date))}`, rcN(t.confirmed))}
      <div class="rc-act">${rcMore(key + '-l', 'See the lines', lines, 'rc-lines')}${isClosed(k) ? rcBtn('reopen', `Reopen ${esc(ML(k))} to fix`, `data-v="${k}"`) : t.kind === 'interest' && t.amount > 0 ? rcBtn('rc-int', 'Add as interest', d) : rcBtn('rc-explain', 'Add what’s missing', d)}</div></div>`;
  }
  function rcOther(k, t) {
    const a = acc(t.account);
    if (t.kind === 'file-missing') return `<div class="rc2">${rcRow(rcTitle(a, k), '<span class="rc-bad-t">No bank file</span>', 'rc-h')}${rcRow(t.from === t.to ? esc(fmtDate(t.from)) : `${esc(fmtDate(t.from))} to ${esc(fmtDate(t.to))}`, '')}<div class="rc-act"><a class="btn-sm" href="#update">Add a file</a></div></div>`;
    const e = book().entries.find((x) => x.id === t.id);
    if (t.kind === 'typed-not-in-file') return `<div class="rc2">${rcRow('Typed, but not in the bank file', '', 'rc-h')}${rcRow(esc(fmtDate(t.date)), rcN(t.amount))}<div class="rc-act">${rcBtn('entry-edit', 'Edit', `data-v="${esc(t.id)}"`)}</div></div>`;
    return `<div class="rc2">${rcRow(rcTitle(a, k), 'One side only', 'rc-h')}${rcRow(`${esc(fmtDate(t.date))} · ${esc(e ? e.text : '')}`, rcN(t.amount))}<div class="rc-act">${rcBtn('rc-nothere', 'Other account not followed here', `data-v="${esc(t.id)}"`)}</div></div>`;
  }
  function reconCard() {
    const B = book(); const all = B.keys.flatMap((k) => B.month(k).todo.filter((t) => t.kind !== 'classify').map((t) => ({ k, t }))); const from = C.addMonths(B.now, -3); const card = ({ k, t }) => (t.kind === 'gap' || t.kind === 'interest' ? rcGap(k, t) : rcOther(k, t));
    const fresh = all.filter((x) => x.k >= from).reverse(), old = all.filter((x) => x.k < from).reverse(); const bad = new Set(all.map((x) => x.t.account)); const fine = B.accounts.filter((a) => !bad.has(a.id) && (B.posts(a.id).length || Math.abs(B.balance(a.id, B.today).amount) >= 0.005));
    const ok = fine.length ? rcMore('rc-fine', `<span class="rc-ok">${icon('check', 'sm')}</span> ${fine.length} account${fine.length === 1 ? ' matches' : 's match'}`, fine.map((a) => { const x = B.balance(a.id, B.today); return rcRow(`${esc(a.name)}${x.confirmed ? ` <span class="muted">confirmed ${esc(fmtDate(x.confirmed))}</span>` : ''}`, rcN(x.amount)); }).join('')) : '';
    return `<section class="card" id="w-recon"><div class="card-h"><h2>Reconcile</h2>${all.length ? `<span class="sm rc-bad-t">${all.length} to check</span>` : ''}</div>${fresh.map(card).join('')}${old.length ? rcMore('rc-old', `${old.length} from earlier months`, old.map(card).join('')) : ''}${ok}</section>`;
  }
  document.addEventListener('click', async (ev) => {
    const b = ev.target.closest('[data-act^="rc-"]'); if (!b) return; const { a, d, v } = b.dataset;
    if (b.dataset.act === 'rc-nothere') { const undo = setLine(v, { notHere: true }); toast('Marked as an account not followed here', undo); return; }
    if (b.dataset.act === 'rc-int') { const id = newId(); putEntry({ id, date: d, amount: +v, to: a, category: 'Other income & refunds', note: 'Interest', explainsGap: true }); changed(); toast('Interest added', () => { dropEntry(id); changed(); }); return; }
    if (b.dataset.act === 'rc-explain') { const amt = Math.abs(+v); ui.ef = +v < 0 ? { from: a, to: 'out', cat: '', gap: true } : { from: 'out', to: a, cat: '', gap: true }; ui.pre = { amt, date: d }; ui.sheetOpen = true; render(); }
  });
  // a bank line moved to an account in another currency: how much arrived, and the bank's fee
  const mvLine = (id) => { const l = D.txs.filter((x) => x.id === id); return l.length ? { ...l[0], amt: C.r2(C.sum(l, (x) => x.amt)) } : null; };
  function moveHtml() {
    const mv = ui.mv; if (!mv) return ''; const t = mvLine(mv.id), a = acc(mv.to); if (!t) return ''; const x = S.corrections[mv.id] || {};
    return `<div class="sheet-bg" data-act="mv-close"></div><section class="sheet" role="dialog" aria-modal="true" aria-label="Moved to ${esc(a.name)}"><div class="card-h"><h2>Moved to ${esc(a.name)}</h2><button type="button" class="btn-ghost" data-act="mv-close">Cancel</button></div>
      <form id="mv-form" class="eform" autocomplete="off"><div class="er-list">${row('Left your account', `<span class="num">${money(null, Math.abs(t.amt))}</span>`)}${row('Of which bank fee, €', `<input id="mv-fee" class="num" inputmode="decimal" placeholder="0" value="${esc(x.fee || '')}" aria-label="Bank fee in euros">`)}${isUsd(a) ? row('Arrived, $', `<input id="mv-in" class="num" inputmode="decimal" value="${esc(x.amountIn || '')}" aria-label="Amount that arrived, in dollars" required>`) : ''}</div><button class="btn q-go" type="submit">Save</button></form></section>`;
  }
  // the choices on a line in Transactions: money moved to an account you update by typing
  function moveOptions(t) { const l = byType().filter((a) => !hasFile(a.id)), to = (S.corrections[t.id] || {}).other; return l.length ? `<optgroup label="Moved to">${l.map((a) => `<option value="to:${a.id}" ${to === a.id ? 'selected' : ''}>→ ${esc(a.name)}</option>`).join('')}</optgroup>` : ''; }
  function applyMove(id, to, x) {
    const a = acc(to), t = D.txs.find((y) => y.id === id); if (a.since && t.date < a.since) { if (S.balances.some((b) => b.account === to && b.date < a.since)) return toast(`${a.name} starts on ${fmtDate(a.since)}, after this line`); a.since = t.date; }
    const undo = setLine(id, { category: null, other: to, amountIn: null, fee: null, ...x }); toast(`Moved to ${a.name}`, undo);
  }
  document.addEventListener('submit', (ev) => {
    if (!ev.target || ev.target.id !== 'mv-form') return; ev.preventDefault(); ev.stopImmediatePropagation(); const mv = ui.mv, t = mvLine(mv.id); const fee = num((document.getElementById('mv-fee') || {}).value) || 0, el = document.getElementById('mv-in'), inn = el ? num(el.value) : null;
    if (fee < 0 || fee >= Math.abs(t.amt)) return toast('The fee must be less than the amount'); if (el && !(inn > 0)) return toast('Type the amount that arrived'); ui.mv = null; applyMove(mv.id, mv.to, { ...(fee ? { fee } : {}), ...(inn ? { amountIn: inn } : {}) });
  }, true);
  document.addEventListener('click', (ev) => { if (ev.target.closest('[data-act="mv-close"]')) { ui.mv = null; render(); } });

  // ---------- goals ----------
  function goalsCard() {
    const gs = goalStatus(); if (!gs.length) return '';
    return '<section class="card"><div class="card-h"><h2>Goals</h2><span class="muted sm">EUR: now, then target</span></div><ul class="bars">' + gs.map((g) => barRow({ label: esc(g.name), value: g.now, fmt: (v) => frNum(Math.round(v)), max: g.target, right: '<span class="br-c num">' + frNum(Math.round(g.target)) + '</span>', detail: g.reached ? 'Reached' : g.date ? 'Expected ' + ML(g.date.slice(0, 7), true) : 'Not by ' + yearCode(fcY1() + FC_YEARS - 1, 'F') })).join('') + '</ul></section>';
  }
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
    const body = rows.map(([lab, get, cls]) => (get === 'h' ? `<tr class="tm-g"><th scope="rowgroup" class="tm-l">${lab}</th><td colspan="${cols.length}"></td></tr>` : `<tr class="${cls || ''}"><th scope="row" class="tm-l">${esc(lab)}</th>${cols.map((c) => `<td class="num ${c.cls || ''}">${wN(get(c), cls === 'tot')}</td>`).join('')}</tr>`)).join('');
    return `<div class="tm-w ot-w w-w"><table class="tm-t ot-t"><thead>${head}</thead><tbody>${body}</tbody></table></div>`;
  }
  function wChart(el, cols) {
    const known = (c) => c.b.total; const pts = cols.filter((c) => c.b && known(c) > 0); if (pts.length < 3) { el.innerHTML = '<p class="muted sm">Needs three balances.</p>'; return; }
    const W = Math.max(300, el.clientWidth || 640), H = 250, m = { l: 56, r: 72, t: 20, b: 26 }; const pw = W - m.l - m.r, ph = H - m.t - m.b;
    const vals = pts.map(known); const tk = niceTicks(Math.min(0, ...vals), Math.max(1, ...vals), 4); const top = tk[tk.length - 1], bot = tk[0];
    const y = (x) => m.t + ph - ((x - bot) / (top - bot || 1)) * ph; const bw = pw / pts.length; const step = Math.ceil(pts.length / Math.min(12, Math.max(1, Math.floor(pw / 52)))); let g = '';
    tk.forEach((t) => { g += `<line class="grid" x1="${m.l}" x2="${W - m.r}" y1="${y(t)}" y2="${y(t)}"/><text class="axis" x="${m.l - 6}" y="${y(t) + 4}" text-anchor="end">${esc(compact(t))}</text>`; });
    g += `<defs><pattern id="w-h" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line class="w-hl" x1="0" y1="0" x2="0" y2="6"/></pattern></defs>`;
    const ci = pts.findIndex((c) => c.kind === 'C'), near = Math.ceil(46 / bw); const lab = new Set(pts.map((c, i) => i).filter((i) => (i % step === 0 || i === pts.length - 1) && (ci < 0 || Math.abs(i - ci) >= near))); if (ci >= 0) lab.add(ci); if (pts.length - 1 !== ci) [...lab].forEach((i) => { if (i !== pts.length - 1 && i !== ci && pts.length - 1 - i < near) lab.delete(i); });
    pts.forEach((c, i) => { const x0 = m.l + i * bw + bw * 0.2, w = bw * 0.6, cx = x0 + w / 2; const v = known(c); const gs = groupSums(c.b); let acc = 0; const op = c.kind === 'A' ? (c.est ? 0.5 : 1) : c.kind === 'C' ? 0.85 : 0.45;
      GRP.forEach(([k, l, col]) => { const gv = Math.max(0, gs[k] || 0); if (gv < 0.5) return; g += `<rect x="${x0.toFixed(1)}" y="${y(acc + gv).toFixed(1)}" width="${w.toFixed(1)}" height="${Math.max(0.5, y(acc) - y(acc + gv)).toFixed(1)}" fill="${col}" opacity="${op}"><title>${esc(c.h)}, ${esc(l)}: ${esc(eur(gv))}</title></rect>`; acc += gv; });
      if (c.kind === 'C') g += `<rect x="${x0.toFixed(1)}" y="${y(acc).toFixed(1)}" width="${w.toFixed(1)}" height="${Math.max(1, y(0) - y(acc)).toFixed(1)}" fill="url(#w-h)" opacity=".5"/>`;
      if (c.kind === 'C') g += `<line class="today" x1="${(m.l + (i + 1) * bw).toFixed(1)}" x2="${(m.l + (i + 1) * bw).toFixed(1)}" y1="${m.t}" y2="${m.t + ph}"/>`;
      if (lab.has(i)) g += `<text class="axis" x="${cx.toFixed(1)}" y="${H - 8}" text-anchor="middle">${esc(c.h.replace(/[ABC]$/, ''))}</text>`;
      if (i === pts.length - 1) { let a2 = 0; GRP.forEach(([k, l]) => { const gv = Math.max(0, gs[k] || 0); if (y(a2) - y(a2 + gv) >= 9) g += `<text class="axis" x="${(x0 + w + 4).toFixed(1)}" y="${(y(a2 + gv / 2) + 4).toFixed(1)}">${esc(l.split(' ')[0])}</text>`; a2 += gv; }); } });
    const rp = pts.map((c, i) => (c.real != null ? `${(m.l + i * bw + bw / 2).toFixed(1)},${y(c.real).toFixed(1)}` : null)).filter(Boolean); if (rp.length > 1) g += `<polyline class="w-real" points="${rp.join(' ')}"/>`;
    el.innerHTML = `<svg class="chart" viewBox="0 0 ${W} ${H}" width="100%" height="${H}" role="img" aria-label="Total wealth by month and year end">${g}</svg><p class="muted sm ot-key">Solid: actual. Faded: estimated. Hatched: today. Light: forecast. Dashed: today’s money.</p>`;
  }
  // money lent: outside net worth, not a cost and not income when it comes back
  function loanCard() {
    const B = book(), ks = B.keys.slice(-12); return B.loans.map((l) => { const sent = ks.map((k) => ({ k, v: Math.max(0, B.month(k).lent) })), mx = Math.max(1, ...sent.map((x) => x.v));
      const bars = sent.some((x) => x.v > 0) ? `<div class="pl-bars">${sent.map((x, i) => `<div class="pl-b"><div class="pl-f" style="height:${Math.round((x.v / mx) * 100)}%"></div><span class="axis">${sent.length > 8 && (sent.length - 1 - i) % 2 ? '&nbsp;' : esc(monCode(x.k, ''))}</span></div>`).join('')}</div>` : '';
      return `<section class="card"><div class="card-h"><h2>${esc(l.name)}’s loan</h2><span class="muted sm">Not in net worth</span></div>${bars}
      <table class="tm-t ot-t w-kv"><tbody><tr><th class="tm-l">Owed on ${esc(fmtDate(l.asOf))}</th><td class="num">${tmNum(l.base)}</td></tr><tr><th class="tm-l">Sent since</th><td class="num">${tmNum(l.sent)}</td></tr><tr><th class="tm-l">Repaid since</th><td class="num">${tmNum(-l.back)}</td></tr><tr class="tot"><th class="tm-l">Owed today</th><td class="num">${tmNum(l.owed, true)}</td></tr></tbody></table></section>`; }).join('');
  }
  function famCard() {
    const y = D.today.slice(0, 4), paid = 0 - C.sum(book().entries.filter((e) => e.kind === 'cost' && e.category === 'Support for parents' && e.date.slice(0, 4) === y && e.amount < 0), (e) => e.amount); const cap = +S.settings.parentsLimit || 0, mr = +S.plan.marginalRate || 0; if (!paid && !cap) return '';
    const line = (l, v, tot) => `<tr class="${tot ? 'tot' : ''}"><th class="tm-l">${l}</th><td class="num">${tmNum(v, tot)}</td></tr>`;
    return `<section class="card"><div class="card-h"><h2>Family and tax</h2><span class="muted sm">Support to parents, ${y}</span></div><table class="tm-t ot-t w-kv"><tbody>${line('Paid this year', paid)}${cap ? line('Ceiling', cap) + line('Room left', Math.max(0, cap - paid)) : ''}${line(`Tax saved at ${Math.round(mr * 100)}%`, (cap ? Math.min(paid, cap) : paid) * mr, true)}</tbody></table></section>`;
  }
  // what each account is worth today, by group
  function wToday() {
    const B = book(); const acs = byType().map((a) => { const x = B.balance(a.id, B.today); return { a, v: B.value(a.id, B.today), own: x.amount, at: x.confirmed, g: grpOf(a) }; }).filter((x) => Math.abs(x.v) >= 0.5 || Math.abs(x.own) >= 0.5);
    const lt = C.sum(acs, (x) => Math.max(0, x.v)) || 1, amx = Math.max(1, ...acs.map((x) => x.v)); const pct = (v) => `${Math.round((v / lt) * 100)}%`; const bar = (v, i) => `<span class="lq-tr"><span class="lq-f lq-c${i}" style="width:${Math.max(0, (v / amx) * 100).toFixed(1)}%"></span></span>`;
    // a typed balance shows the day you last confirmed it
    const note = (x) => (isUsd(x.a) ? `<span class="muted">${usdTxt(x.own)}</span>` : '') + (!hasFile(x.a.id) && x.at && C.dayIdx(x.at, B.today) > 7 ? `<span class="muted">${esc(fmtDate(x.at))}</span>` : '');
    return `<div class="lq-list">${GRP.map(([g, l], i) => { const mine = acs.filter((x) => x.g === g); if (!mine.length) return ''; const tot = C.sum(mine, (x) => x.v);
      return `<div class="lq-row lq-g"><span class="lq-n"><i class="lq-dot lq-c${i}"></i>${esc(l)}</span><span></span><span class="num">${tmNum(tot, true)}</span><span class="num muted">${pct(tot)}</span></div>${mine.map((x) => `<div class="lq-row lq-a"><span class="lq-n"><span class="lq-t">${esc(x.a.name)}</span>${note(x)}</span>${bar(x.v, i)}<span class="num">${tmNum(x.v)}</span><span class="num muted">${pct(x.v)}</span></div>`).join('')}`; }).join('')}</div>`;
  }
  // investments since they are first known here: what went in and what markets added
  function wReturns() {
    const B = book(); const rows = byType().filter((a) => ['invested', 'locked'].includes(a.type)).map((a) => { const l = B.anchors(a.id); if (!l.length) return ''; const val = B.balance(a.id, B.today).amount, start = l[0].amount, paid = C.sum(B.posts(a.id).filter((p) => p.day > l[0].date), (p) => p.amount), gain = val - start - paid, base = start + paid; if (Math.abs(val) < 0.5 && Math.abs(paid) < 0.5) return '';
      return `<tr><th scope="row" class="tm-l">${esc(a.name)} <span class="muted sm">since ${esc(fmtDate(l[0].date))}</span></th><td class="num">${tmNum(start)}</td><td class="num">${tmNum(paid)}</td><td class="num">${tmNum(val, true)}</td><td class="num">${tmNum(gain, true)}</td><td class="num">${base > 0.5 ? ((gain / base) * 100).toFixed(1) + '%' : '<span class="muted">–</span>'}</td></tr>`; }).join('');
    return rows ? `<div class="tm-w"><table class="tm-t ot-t w-so"><thead><tr><th class="tm-l">EUR</th><th class="num">Start</th><th class="num">Paid in</th><th class="num">Value today</th><th class="num">Gain</th><th class="num">On money in</th></tr></thead><tbody>${rows}</tbody></table></div>` : '';
  }
  function vWorth() {
    if (!D.keys.length) return emptyState(); const cols = wCols(), act = cols.filter((c) => c.kind !== 'F');
    const has = (k) => cols.some((c) => Math.abs(c.b[k] || 0) >= 0.5);
    const rows = assetRows().filter(([k]) => has(k)).map(([k, l]) => [l, (c) => c.b[k]]).concat([['Total wealth', (c) => c.b.total, 'tot'], ["Total wealth, today's money", (c) => (c.kind === 'F' ? c.real : null), '']]);
    const w = (l, f, cls) => [l, (c) => c.walk[f], cls]; const some = (f) => act.some((c) => Math.abs(c.walk[f]) >= 0.5);
    const walk = [w('Start', 'start'), w('Left over', 'left'), ...[['Lent', 'lent'], ['Market gains', 'gains'], ['Interest to confirm', 'interest'], ['Exchange rate', 'exchange'], ['Not explained', 'unexplained'], ['Other side not here', 'oneSided'], ['New accounts', 'opening']].filter(([, f]) => some(f)).map(([l, f]) => w(l, f)), w('End', 'end', 'tot')];
    const ret = wReturns();
    return `<section class="card w-tot"><div class="card-h"><h2>Net worth</h2></div>
        <div class="w-hero"><div class="w-fig"><span class="w-lbl">As of ${esc(fmtDate(D.today))}, EUR</span><b class="w-big">${tmNum(D.nw, true)}</b></div></div>
        ${wToday()}</section>
      <section class="card"><div class="card-h"><h2>By account</h2></div><div class="chart-w" id="w-chart"></div>${wTable(cols, rows)}</section>
      <section class="card"><details class="w-ret" data-k="w-walk"${ui.dOpen['w-walk'] ? ' open' : ''}><summary class="card-h"><h2>What changed each month</h2></summary>${wTable(act, walk)}</details></section>
      ${ret ? `<section class="card"><details class="w-ret" data-k="w-ret"${ui.dOpen['w-ret'] ? ' open' : ''}><summary class="card-h"><h2>Investment returns</h2></summary>${ret}</details></section>` : ''}
      ${goalsCard()}
      ${reconCard()}
      ${(() => { const l = loanCard() + famCard(); return l ? `<div class="grid2 even">${l}</div>` : ''; })()}${balSheetHtml()}${sheetHtml()}${moveHtml()}`;
  }
  after.worth = () => {
    const cols = wCols(); const el = document.getElementById('w-chart'); if (el) wChart(el, cols);
    document.querySelectorAll('.w-w').forEach((w) => { const nc = w.querySelector('thead th.tm-now'); if (nc) w.scrollLeft = Math.max(0, nc.offsetLeft + nc.offsetWidth - w.clientWidth / 2); });
  };
