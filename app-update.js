'use strict';
  // ---------- Update: add bank files, then close the month ----------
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
    // how far each account goes: its bank file, or the last balance you typed
    const age = (d) => { const n = d ? daysBetween(d, D.today) : 99; return `<i class="mk mk-${n <= 7 ? 'good' : n <= 31 ? 'warn' : 'bad'}" aria-hidden="true"></i>`; }; const rows = byType().map((a) => { const f = Object.values(S.files).filter((x) => x.account === a.id).map((x) => x.to).sort().pop(), x = book().balance(a.id, D.today); return { a, at: hasFile(a.id) && a.type === 'cash' ? f : x.confirmed, file: hasFile(a.id) && a.type === 'cash', amount: x.amount }; }).filter((x) => x.file || Math.abs(x.amount) >= 0.005);
    const upTo = rows.length ? `<table class="tm-t ot-t w-kv mt"><thead><tr><th class="tm-l">Account</th><th class="num">Up to</th></tr></thead><tbody>${rows.map((x) => `<tr><th scope="row" class="tm-l">${age(x.at)} ${esc(x.a.name)}${x.file ? '' : ' <span class="muted sm">typed</span>'}</th><td class="num">${x.at ? esc(fmtDate(x.at)) : '–'}</td></tr>`).join('')}</tbody></table>` : '';
    return `<section class="card"><div class="card-h"><h2>Bank files</h2></div>
      <label class="drop" id="drop" for="file-in">${icon('import', 'lg')}<div><b>Choose CSV files</b><div class="muted sm">Société Générale, Revolut, Trade Republic, the Ledger template, or any bank CSV</div></div></label>
      <input id="file-in" type="file" accept=".csv,text/csv" multiple hidden>
      ${ui.busy ? `<p class="note">${icon('doc', 'sm')} Reading ${esc(ui.busy)}…</p>` : ''}${ui.csv ? csvMapper() : ''}${ui.pending.length ? pendingHtml() : ''}${upTo}
      ${files.length ? `<details class="mt" data-k="saved"${ui.dOpen.saved ? ' open' : ''}><summary>${files.length} saved files</summary><div class="tbl-w"><table class="tbl"><thead><tr><th>Account</th><th>Period</th><th class="num">Lines</th><th class="num">Closing</th><th></th></tr></thead><tbody>
      ${files.map((f) => `<tr><td>${esc(accName(f.account))}</td><td>${fmtDate(f.from)} ${f.from.slice(0, 4)} – ${fmtDate(f.to)} ${f.to.slice(0, 4)}</td><td class="num">${f.lines.length}</td><td class="num">${f.closing != null ? money(null, f.closing) : '–'}</td><td class="act"><button type="button" class="btn-x ${ui.armed === f.id ? 'armed' : ''}" data-act="del-file" data-v="${esc(f.id)}" aria-label="Delete">${ui.armed === f.id ? 'Delete?' : icon('x')}</button></td></tr>`).join('')}</tbody></table></div></details>` : ''}</section>${closing}${balSheetHtml()}`;
  }
  // files read, waiting for you to save them
  function pendingHtml() {
    const ok = ui.pending.filter((p) => !p.error).length; const kv = (l, v) => `<tr><th class="tm-l">${l}</th><td class="num">${v}</td></tr>`;
    return `<div class="pend"><h3>Ready to save</h3><ul class="pend-l">${ui.pending.map((p) => {
      if (p.error) return `<li class="neg"><div class="pl-h">${icon('alert')}<b>${esc(p.name)}</b></div><div class="sm">${esc(p.error)}</div></li>`; const title = p.account ? accName(p.account) : `${p.bank}, a new account`;
      if (!p.lines) return `<li><div class="pl-h">${icon('doc')}<b>${esc(title)}</b></div><div class="muted sm">Balance ${money(acc(p.account), p.closing)} on ${fmtDate(p.to)}</div></li>`;
      const main = acc(p.account).main || !S.accounts.some((a) => a.main), todo = p.lines.filter((t) => !t.category && C.categorise({ desc: t.text, det: t.details, amt: t.amount }, S.rules, { ...S.settings, main }) === 'To classify').length;
      return `<li><div class="pl-h">${icon(p.gap ? 'alert' : 'doc', p.gap ? 'neg' : '')}<b>${esc(title)}</b> ${fmtDate(p.from)} – ${fmtDate(p.to)} ${p.to.slice(0, 4)}</div><table class="tm-t ot-t w-kv sm"><tbody>${kv('New lines', p.fresh)}${p.dupes ? kv('Already in', p.dupes) : ''}${todo ? kv('To classify', todo) : ''}${kv('Closing balance', p.closing != null ? money(null, p.closing) : 'Not in the file')}${p.gap ? kv('Gap with the file before', money(null, p.gap)) : ''}</tbody></table></li>`;
    }).join('')}</ul><div class="row end"><button type="button" class="btn-ghost" data-act="pend-clear">Discard</button><button type="button" class="btn" data-act="pend-save" ${ok ? '' : 'disabled'}>Save ${ok}</button></div></div>`;
  }
  // a CSV the app does not know: you say which column is which
  function csvMapper() {
    const c = ui.csv; const opt = (sel) => `<option value="-1">–</option>` + c.parsed.header.map((h, i) => `<option value="${i}" ${i === sel ? 'selected' : ''}>${esc(h)}</option>`).join('');
    return `<div class="csv"><h3>${esc(c.name)}</h3><div class="row wrap">
      <label class="ctl"><span class="ctl-l">Account</span><select id="csv-acct" class="sel">${S.accounts.filter((a) => a.type === 'cash').map((a) => `<option value="${a.id}" ${c.account === a.id ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}<option value="">New account</option></select></label>
      ${[['date', 'Date'], ['desc', 'Description'], ['amount', 'Amount'], ['debit', 'Debit'], ['credit', 'Credit']].map(([k, l]) => `<label class="ctl"><span class="ctl-l">${l}</span><select class="sel" data-map="${k}">${opt(c.map[k])}</select></label>`).join('')}
    </div><div class="muted sm">${c.parsed.rows.length} rows. First: ${esc((c.parsed.rows[0] || []).join(' · ').slice(0, 120))}</div><div class="row end"><button type="button" class="btn-ghost" data-act="csv-cancel">Cancel</button><button type="button" class="btn-sm" data-act="csv-ok">Read ${c.parsed.rows.length} rows</button></div></div>`;
  }
