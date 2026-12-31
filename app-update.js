'use strict';
  // ---------- Update: add bank files, reconcile, then close the month ----------
  // what a month still needs. It closes when the engine has nothing left to ask (month.canClose); the page adds no rule of its own
  function closeInfo(k) {
    const B = book(), m = B.month(k), missing = m.todo.filter((t) => t.kind === 'file-missing'), sort = m.todo.filter((t) => t.kind === 'classify').length, check = m.todo.filter((t) => !['file-missing', 'classify'].includes(t.kind)); const names = (l) => [...new Set(l.map((t) => t.account && accName(t.account)).filter(Boolean))].join(', '); const known = B.lines.length > 0;
    const days = (t) => `${accName(t.account)} ${fmtDate(t.from)}${t.from === t.to ? '' : ' to ' + fmtDate(t.to)}`;
    const steps = [{ ok: known && !missing.length, title: 'Bank files', note: missing.length ? 'Missing: ' + missing.map(days).join(', ') : `Complete to ${fmtDate(m.to)}`, act: 'pick', label: 'Choose file' },
      { ok: known && !sort, title: 'Categories', note: sort ? `${sort} line${sort > 1 ? 's' : ''} without one` : 'Every line has one', act: 'go-todo', label: 'Classify' },
      { ok: known && !check.length, title: 'Reconcile', note: check.length ? `${check.length} to check: ${names(check)}` : 'Every account matches', act: 'go-recon', label: 'Open' }];
    return { k, m, steps, closed: m.closed, can: known && m.canClose, left: steps.filter((s) => !s.ok).length + 1 };
  }
  const MONTH_STATE = { closed: 'Closed', open: 'Open', missing: 'A bank file is missing', none: 'No data' };
  function monthStrip(sel) {
    const B = book(), ks = Array.from({ length: 12 }, (_, i) => C.addMonths(B.now, i - 12)); const state = (k) => (!D.keys.length || k < D.keys[0] ? 'none' : isClosed(k) ? 'closed' : B.month(k).todo.some((t) => t.kind === 'file-missing') ? 'missing' : 'open');
    return `<div class="mstrip" role="group" aria-label="Month to close">${ks.map((k) => { const st = state(k); return `<button type="button" class="mm ${st}${k === sel ? ' on' : ''}" data-act="upd-m" data-v="${k}" aria-pressed="${k === sel}"><span class="mk" aria-hidden="true"></span><span>${esc(ML(k).slice(0, 3))}</span><span class="sr">${MONTH_STATE[st]}</span></button>`; }).join('')}</div>`;
  }
  function vUpdate() {
    const files = Object.values(S.files).sort((a, b) => b.to.localeCompare(a.to)); const k = ui.updM || lastMonth(), c = closeInfo(k); const exp = S.settings.lastExport || '';
    const closing = !D.keys.length ? '' : `<section class="card" id="closelist"><div class="card-h"><h2>${c.closed ? '' : 'Close '}${esc(ML(k, true))}${c.closed ? ' is closed' : ''}</h2>${c.closed ? rcBtn('reopen', 'Reopen', `data-v="${k}"`) : `<button type="button" class="btn" data-act="close-go" data-v="${k}" ${c.can ? '' : 'disabled'}>Close month</button>`}</div>${monthStrip(k)}
      ${c.closed ? (exp < c.m.to ? `<div class="row wrap mt"><span class="muted sm grow">${exp ? `Last export ${fmtDate(exp)}` : 'Not exported yet'}</span><button type="button" class="btn-sm" data-act="backup">${icon('save', 'sm')} Export all data</button></div>` : '') : `<ol class="steps">${c.steps.map((s, i) => `<li class="${s.ok ? 'ok' : ''}"><span class="st-ic" aria-hidden="true">${s.ok ? icon('check') : i + 1}</span><div class="grow"><b>${s.title}</b><div class="sm muted">${esc(s.note)}</div></div>${s.ok ? '' : `<button type="button" class="btn-sm" data-act="${s.act}" data-v="${k}">${s.label}</button>`}</li>`).join('')}</ol>`}</section>`;
    return `<section class="card"><div class="card-h"><h2>Bank files</h2></div>
      <div class="imp"><label class="drop" id="drop" for="file-in">${icon('import')}<b>Choose files</b></label><button type="button" class="drop" data-act="paste">${icon('paste')}<b>Paste</b></button></div>${ui.pasteBox ? '<textarea id="paste-in" class="inp paste" rows="3" placeholder="Paste here" aria-label="Paste here"></textarea>' : ''}
      <input id="file-in" type="file" accept=".csv,text/csv" multiple hidden>
      ${ui.busy ? `<p class="note">${icon('doc', 'sm')} Reading ${esc(ui.busy)}…</p>` : ''}${ui.csv ? csvMapper() : ''}${ui.pending.length ? pendingHtml() : ''}
      ${files.length ? `<details class="mt" data-k="saved"${ui.dOpen.saved ? ' open' : ''}><summary>${files.length} saved files</summary><div class="tbl-w"><table class="tbl"><thead><tr><th>Account</th><th>Period</th><th class="num">Lines</th><th class="num">Closing</th><th></th></tr></thead><tbody>
      ${files.map((f) => `<tr><td>${esc(accName(f.account))}</td><td>${fmtDate(f.from)} ${f.from.slice(0, 4)} – ${fmtDate(f.to)} ${f.to.slice(0, 4)}</td><td class="num">${f.lines.length}</td><td class="num">${f.closing != null ? money(null, f.closing) : '–'}</td><td class="act"><button type="button" class="btn-x ${ui.armed === f.id ? 'armed' : ''}" data-act="del-file" data-v="${esc(f.id)}" aria-label="Delete">${ui.armed === f.id ? 'Delete?' : icon('x')}</button></td></tr>`).join('')}</tbody></table></div></details>` : ''}</section>${D.keys.length ? reconCard() : ''}${closing}${balSheetHtml()}${sheetHtml()}`;
  }
  // ---------- Reconcile: the engine's check of each account since the last closed month (`checks`), then what else is open. One row each; a row opens to its lines ----------
  const rcN = (v) => (v == null || Math.abs(v) < 0.005 ? '<span class="muted">–</span>' : (v < 0 ? '(' : '') + Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + (v < 0 ? ')' : ''));
  const rcBtn = (act, label, data) => `<button type="button" class="btn-sm" data-act="${act}" ${data || ''}>${label}</button>`;
  const rcLine = (d, name, note, v, cls, btn) => `<li class="txr ${cls || ''}"><div class="tx-d">${fmtDate(d)}</div><div class="tx-m"><div class="tx-n">${esc(name)}</div>${note ? `<div class="tx-s">${esc(note)}</div>` : ''}</div><div class="tx-a num">${v == null ? '' : rcN(v)}</div>${btn ? `<div class="rc-b">${btn}</div>` : ''}</li>`;
  const rcRow = (id, name, cells, body) => { const open = ui.dOpen['rc-' + id]; return `<tr class="ot-bk"><th scope="row" class="tm-l"><button type="button" class="bk-t" data-act="rc-open" data-v="${esc(id)}" aria-expanded="${!!open}">${icon(open ? 'chevD' : 'chevR', 'sm')}${esc(name)}</button></th>${cells}</tr>${open ? `<tr class="rc-d"><td colspan="7">${body()}</td></tr>` : ''}`; };
  function rcAccount(c, late) {
    const a = acc(c.account), file = Object.values(S.files).filter((f) => f.account === a.id && f.lines).map((f) => f.to).sort().pop(), at = a.type === 'cash' && file || (c.latest || c.start).date, age = daysBetween(at, D.today), cell = (v) => `<td class="num rc-w">${rcN(v)}</td>`;
    const diff = c.off ? `<b class="rc-bad-t">${rcN(c.off)}</b>` : late || (!c.latest && c.moves) ? '<span class="warn-t">Not checked</span>' : `<span class="rc-ok" role="img" aria-label="Matches">${icon('check', 'sm')}</span>`;
    return rcRow(a.id, a.name, `<td class="num rc-w"><i class="mk mk-${age <= 7 ? 'good' : age <= 31 ? 'warn' : 'bad'}" aria-hidden="true"></i> ${fmtDate(at)}</td>${cell(c.start.amount)}${cell(c.flows)}${cell(c.expected)}<td class="num">${rcN(c.latest && c.latest.amount)}</td><td class="num">${diff}</td>`, () => {
      const lines = book().entries.flatMap((e) => e.posts.filter((p) => p.account === a.id && p.day > c.start.date && p.day <= c.to).map((p) => ({ e, p }))).sort((x, y) => x.e.date.localeCompare(y.e.date)); const other = (e) => [e.account, e.other].find((x) => x && x !== a.id);
      const d = `data-a="${a.id}" data-d="${c.to}" data-v="${c.off}"`; return `<ul class="tx due">${rcLine(c.start.date, c.start.closed ? 'Closed' : 'First balance', '', c.start.amount)}${lines.map(({ e, p }) => rcLine(e.date, e.kind === 'transfer' && other(e) ? accName(other(e)) : C.titleCase(C.merchant({ desc: e.text || '', det: e.details })) || e.category, '', p.amount)).join('')}${rcLine(c.to, 'Expected', '', c.expected, 'rc-sum')}${c.latest ? rcLine(c.latest.date, c.latest.source === 'typed' ? 'Balance you typed' : 'Balance on the statement', '', c.latest.amount) : ''}</ul>${c.off ? `<div class="row end">${c.means === 'interest' && c.off > 0 ? rcBtn('rc-int', 'Add as interest', d) : rcBtn('rc-explain', 'Add what’s missing', d)}</div>` : ''}`; });
  }
  const RC_KIND = { 'other-side': 'One-sided transfers', 'file-missing': 'Days without a file', 'typed-not-in-file': 'Typed, not in the file', gap: 'Balances that differ', interest: 'Balances that differ' };
  function rcOther(t) {
    const e = t.id && book().entries.find((x) => x.id === t.id); if (t.kind === 'file-missing') return rcLine(t.from, accName(t.account), t.to !== t.from ? 'to ' + fmtDate(t.to) : '', null);
    if (t.kind === 'gap' || t.kind === 'interest') return rcLine(t.date, accName(t.account), '', t.amount, '', t.kind === 'interest' && t.amount > 0 ? rcBtn('rc-int', 'Add as interest', `data-a="${t.account}" data-d="${t.date}" data-v="${t.amount}"`) : rcBtn('rc-explain', 'Add what’s missing', `data-a="${t.account}" data-d="${t.date}" data-v="${t.amount}"`));
    return t.kind === 'other-side' ? rcLine(t.date, accName(t.account), '', t.amount, '', rcBtn('rc-nothere', 'Not followed here', `data-v="${esc(t.id)}"`)) : rcLine(t.date, e ? C.titleCase(C.merchant({ desc: e.text || '', det: e.details })) || e.category : accName(t.account), '', t.amount, '', rcBtn('entry-edit', 'Edit', `data-v="${esc(t.id)}"`));
  }
  function reconCard() {
    const B = book(), cs = B.checks().filter((c) => c.means !== 'gain' && (c.off || c.moves || (acc(c.account).type !== 'deposit' && Math.abs(c.expected) >= 0.005))), start = (cs.find((c) => c.start.closed) || {}).start;
    // what else keeps a month open, since the last closed one; an older month shows its own only while you have it chosen below
    const since = B.keys.filter((k) => !isClosed(k) && (!start || B.range(k).from > start.date)), todo = since.flatMap((k) => B.month(k).todo), late = new Set(todo.filter((t) => t.kind === 'unchecked').map((t) => t.account)); const chosen = ui.updM && !isClosed(ui.updM) && !since.includes(ui.updM) && B.keys.includes(ui.updM) ? B.month(ui.updM).todo : [];
    const rest = todo.filter((t) => !['gap', 'interest'].includes(t.kind)).concat(chosen).filter((t) => RC_KIND[t.kind]), n = cs.filter((c) => c.off || late.has(c.account) || (!c.latest && c.moves)).length + rest.length;
    const more = (name) => { const l = rest.filter((t) => RC_KIND[t.kind] === name).sort((x, y) => (y.date || y.from).localeCompare(x.date || x.from)); return l.length ? rcRow(name, name, `<td class="rc-w" colspan="4"></td><td></td><td class="num">${l.length}</td>`, () => `<ul class="tx due rc-o">${l.map(rcOther).join('')}</ul>`) : ''; };
    return `<section class="card" id="recon"><div class="card-h"><h2>Reconcile</h2><span class="tag ${n ? 'tag-warn' : 'tag-good'}">${n ? `${n} to check` : 'All match'}</span></div>
      <div class="tm-w ot-w"><table class="tm-t ot-t rc-t"><thead><tr><th scope="col" class="tm-l">EUR</th><th scope="col" class="num rc-w">Up to</th><th scope="col" class="num rc-w">${start ? 'Closed ' + fmtDate(start.date) : 'First balance'}</th><th scope="col" class="num rc-w">Moved</th><th scope="col" class="num rc-w">Expected</th><th scope="col" class="num">Balance</th><th scope="col" class="num">Difference</th></tr></thead>
      <tbody>${cs.map((c) => rcAccount(c, late.has(c.account))).join('')}${[...new Set(Object.values(RC_KIND))].map(more).join('')}</tbody></table></div></section>`;
  }
  document.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-act^="rc-"]'); if (!b) return; const { act, a, d, v } = b.dataset;
    if (act === 'rc-open') { ui.dOpen['rc-' + v] = !ui.dOpen['rc-' + v]; render(); }
    else if (act === 'rc-nothere') { const undo = setLine(v, { notHere: true }); toast('Marked as an account not followed here', undo); }
    else if (act === 'rc-int') { const id = newId(); putEntry({ id, date: d, amount: +v, to: a, category: 'Other income & refunds', note: 'Interest', explainsGap: true }); changed(); toast('Interest added', () => { dropEntry(id); changed(); }); }
    else if (act === 'rc-explain') { ui.ef = +v < 0 ? { from: a, to: 'out', cat: '', gap: true } : { from: 'out', to: a, cat: '', gap: true }; ui.pre = { amt: Math.abs(+v), date: d }; ui.sheetOpen = true; render(); }
  });
  // files read, waiting for you to save them. The preview is the engine's own answer with these lines in: category, other account and balance are what you get once saved
  function pendingHtml() {
    const good = ui.pending.filter((p) => !p.error), read = good.filter((p) => p.lines), idOf = (p) => p.account || 'new-' + p.bank, fresh = [...new Map(read.filter((p) => !p.account).map((p) => [idOf(p), { id: idOf(p), name: p.bank, type: 'cash', currency: 'EUR', main: !S.accounts.some((a) => a.main) }])).values()];
    const after = Engine.build(Engine.facts({ ...S, accounts: S.accounts.concat(fresh), files: { ...S.files, ...Object.fromEntries(read.map((p, i) => ['new' + i, { ...p, account: idOf(p), id: 'new' + i }])) } }), D.today); const li = (l, v) => `<li><span>${l}</span><b class="num">${v}</b></li>`;
    const row = (t, id) => { const other = t.kind === 'transfer' && t.other ? accName(t.other === id ? t.acct : t.other) : ''; return `<li class="txr${t.cat === 'To classify' ? ' todo' : ''}"><div class="tx-d">${fmtDate(t.date)}</div><div class="tx-m"><div class="tx-n">${esc(other ? (t.amt < 0 ? 'To ' : 'From ') + other : C.titleCase(C.merchant(t)))}</div><div class="tx-s">${esc(t.kind === 'transfer' ? 'Transfer' : t.cat)}</div></div><div class="tx-a num ${t.amt > 0 ? 'pos' : ''}">${eurL(t.amt, 2)}</div></li>`; };
    return `<div class="pend">${ui.pending.map((p) => {
      if (p.error) return `<div class="pend-i"><h3>${esc(p.name)}</h3><p class="sm neg">${esc(p.error)}</p></div>`; const a = acc(p.account), title = p.account ? a.name : `${p.bank}, a new account`;
      if (!p.lines) return `<div class="pend-i"><h3>${esc(title)}</h3><ul class="st-l">${li(`Balance on ${fmtDate(p.to)}`, money(a, p.closing))}</ul></div>`;
      const ids = new Set(p.newIds), l = after.lines.filter((t) => ids.has(t.id)), todo = l.filter((t) => t.cat === 'To classify').length;
      return `<div class="pend-i"><div class="card-h"><h3>${esc(title)}</h3><span class="muted sm">${fmtDate(p.from)} – ${fmtDate(p.to)} ${p.to.slice(0, 4)}</span></div><div class="pend-g"><div><div class="sb-v">${p.fresh}</div><div class="sb-l">new lines</div><ul class="st-l">${p.dupes ? li('Already in', p.dupes) : ''}${todo ? li('To classify', todo) : ''}${p.account || p.closing != null ? li(`Balance on ${fmtDate(p.to)}`, money(a, after.balance(idOf(p), p.to).amount)) : ''}${p.gap ? li('Gap with the file before', money(null, p.gap)) : ''}</ul></div><ul class="tx due">${l.sort((x, y) => y.date.localeCompare(x.date)).map((t) => row(t, idOf(p))).join('')}</ul></div></div>`;
    }).join('')}<div class="row end"><button type="button" class="btn-ghost" data-act="pend-clear">Discard</button><button type="button" class="btn" data-act="pend-save" ${good.length ? '' : 'disabled'}>Save</button></div></div>`;
  }
  // a CSV the app does not know: you say which column is which
  function csvMapper() {
    const c = ui.csv; const opt = (sel) => `<option value="-1">–</option>` + c.parsed.header.map((h, i) => `<option value="${i}" ${i === sel ? 'selected' : ''}>${esc(h)}</option>`).join('');
    return `<div class="csv"><h3>${esc(c.name)}</h3><div class="row wrap">
      <label class="ctl"><span class="ctl-l">Account</span><select id="csv-acct" class="sel">${S.accounts.filter((a) => a.type === 'cash').map((a) => `<option value="${a.id}" ${c.account === a.id ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}<option value="">New account</option></select></label>
      ${[['date', 'Date'], ['desc', 'Description'], ['amount', 'Amount'], ['debit', 'Debit'], ['credit', 'Credit']].map(([k, l]) => `<label class="ctl"><span class="ctl-l">${l}</span><select class="sel" data-map="${k}">${opt(c.map[k])}</select></label>`).join('')}
    </div><div class="muted sm">${c.parsed.rows.length} rows. First: ${esc((c.parsed.rows[0] || []).join(' · ').slice(0, 120))}</div><div class="row end"><button type="button" class="btn-ghost" data-act="csv-cancel">Cancel</button><button type="button" class="btn-sm" data-act="csv-ok">Read ${c.parsed.rows.length} rows</button></div></div>`;
  }
