'use strict';
  // ---------- the + form: money going from somewhere to somewhere ----------
  // "Outside" is anywhere that is not one of your accounts. From an account to Outside is spending, from Outside to an account is income or a refund, between two accounts is a move.
  // ui.ef = { from, to, cat, oneoff, gap }, an account id or 'out' on each side; ui.pre holds what the fields show, and { edit: id } while editing
  const isCash = (id) => acc(id).type === 'cash', isD = (id) => id !== 'out' && isUsd(acc(id));
  const incCats = () => C.incomeCats().filter((c) => c !== 'Salary' && c !== 'Bonus'), spendCats = () => C.CATS.filter((c) => ['fixed', 'everyday', 'family', 'tax', 'loan'].includes(c[1])).map((c) => c[0]);
  const newId = () => 'e' + Date.now().toString(36) + uid8().slice(0, 4);
  // spending straight from savings or investments is a move first; only a gap there may go Outside
  const canGoOut = (ef) => ef.from !== 'out' && (isCash(ef.from) || ef.gap);
  function efState() {
    const ids = byType().map((a) => a.id); const ef = ui.ef || (ui.ef = { from: ids[0] || 'out', to: 'out', cat: '' }); ['from', 'to'].forEach((k) => { if (ef[k] !== 'out' && !ids.includes(ef[k])) ef[k] = 'out'; });
    if (ef.from === 'out' && ef.to === 'out') ef.to = ids[0] || 'out'; if (ef.from === ef.to || (ef.to === 'out' && !canGoOut(ef))) ef.to = ids.find((x) => x !== ef.from) || 'out'; if (efKind(ef) === 'spend' && C.catGroup(ef.cat) === 'in') ef.cat = ''; return ef;
  }
  const efKind = (ef) => (ef.from === 'out' ? (ef.cat && C.catGroup(ef.cat) !== 'in' ? 'refund' : 'income') : ef.to === 'out' ? 'spend' : 'move');
  function summaryLine(ef) {
    const k = efKind(ef); if (ef.gap) return `Explains the gap on ${accName(k === 'spend' ? ef.from : ef.to)}.`;
    if (C.catGroup(ef.cat) === 'loan') return k === 'spend' ? 'Lent. Not a cost.' : 'Paid back. Not income.';
    const x = { spend: 'Spending. Counts in your costs.', refund: 'Refund. Lowers that category’s spending.', income: ef.oneoff ? 'Income, left out of your usual month.' : 'Income.', move: 'A move between your accounts, not a cost.' }[k];
    return [ef.from, ef.to].some((id) => id !== 'out' && isCash(id) && hasFile(id)) ? `${x} The bank’s own line replaces it when you import the file.` : x;
  }
  const row = (label, inner) => `<label class="er"><span class="er-l">${label}</span><span class="er-v">${inner}</span></label>`;
  const optList = (l, sel) => l.map((c) => `<option ${sel === c ? 'selected' : ''}>${esc(c)}</option>`).join('');
  function entryForm() {
    if (!S.accounts.length) return '<p class="muted sm">Add an account in Settings first.</p>';
    const ef = efState(), k = efKind(ef), pre = ui.pre || {}; const accs = (sel, not) => TYPES.map(([t, l]) => [l, S.accounts.filter((a) => a.type === t && a.id !== not)]).filter(([, x]) => x.length).map(([l, x]) => `<optgroup label="${esc(l)}">${x.map((a) => `<option value="${a.id}" ${sel === a.id ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</optgroup>`).join(''); const out = (sel) => `<option value="out" ${sel === 'out' ? 'selected' : ''}>Outside</option>`;
    const forRow = k === 'move' ? '' : row('For', `<select id="e-cat" aria-label="Category">${k === 'spend' ? `<option value="">Guess from the note</option>${optList(spendCats(), ef.cat)}` : `<optgroup label="Income">${optList(incCats(), ef.cat || incCats()[0])}</optgroup>${isCash(ef.to) ? `<optgroup label="Refund or repayment of">${optList(spendCats(), ef.cat)}</optgroup>` : ''}`}</select>`);
    const counts = k === 'income' && !ef.gap ? `<div class="er"><span class="er-l">Counts as</span><div class="seg-ctl" role="group" aria-label="Counts as">${[['', 'Every month'], ['1', 'One-off']].map(([v, l]) => `<button type="button" class="${!!ef.oneoff === !!v ? 'on' : ''}" data-act="e-count" data-v="${v}" aria-pressed="${!!ef.oneoff === !!v}">${l}</button>`).join('')}</div></div>` : '';
    const usd = isD(ef.from === 'out' ? ef.to : ef.from), cross = k === 'move' && isD(ef.from) !== isD(ef.to), note = k === 'move' ? 'Note' : k === 'spend' ? 'Where' : 'What';
    return `<form id="e-form" class="eform" autocomplete="off">
      <label class="e-amt"><span class="sr">Amount in ${usd ? 'dollars' : 'euros'}</span><span class="q-eur">${usd ? '$' : '€'}</span><input id="e-amt" class="inp num" inputmode="decimal" placeholder="0" value="${esc(pre.amt != null ? pre.amt : '')}" required></label>
      <div class="er-list">${row('From', `<select id="e-from" aria-label="From">${out(ef.from)}${accs(ef.from)}</select>`)}${row('To', `<select id="e-to" aria-label="To">${canGoOut(ef) ? out(ef.to) : ''}${accs(ef.to, ef.from)}</select>`)}${cross ? row(`Arrived, ${isD(ef.to) ? '$' : '€'}`, `<input id="e-in" inputmode="decimal" value="${esc(pre.inn || '')}" aria-label="Amount that arrived">`) : ''}${forRow}${counts}
        ${row(note, `<input id="e-name" placeholder="Optional" value="${esc(pre.name || '')}" aria-label="${note}">`)}${row('Date', `<input id="e-date" type="date" value="${esc(pre.date || D.today)}" aria-label="Date">`)}</div>
      <p class="sm muted e-sum">${esc(summaryLine(ef))}</p>
      <button class="btn q-go" type="submit">${pre.edit ? 'Save' : 'Add'}</button></form>`;
  }
  // keep what is typed when the form redraws
  function keepTyped() { const g = (id) => (document.getElementById(id) || {}).value; if (document.getElementById('e-form')) ui.pre = { ...(ui.pre || {}), amt: g('e-amt'), inn: g('e-in'), name: g('e-name'), date: g('e-date') }; }
  async function submitEntry() {
    const g = (id) => (document.getElementById(id) || {}).value, today = todayISO(); const pre = ui.pre || {}, ef = efState(), k = efKind(ef), amount = C.r2(num(g('e-amt'))), inn = num(g('e-in')); if (!(amount > 0)) return toast('Type an amount');
    const note = (g('e-name') || '').trim(), date = g('e-date') || today, from = ef.from === 'out' ? null : ef.from, to = ef.to === 'out' ? null : ef.to; if (date > today) return toast('That date is in the future');
    if ((isD(ef.from) || isD(ef.to)) && !(inn > 0) && !rateOn(date)) return toast(k === 'move' ? 'Type the amount that arrived' : 'Type the dollar rate in Update balances first');
    const late = [from, to].filter(Boolean).map(acc).find((a) => a.since && date < a.since); if (late) return toast(`${late.name} starts on ${fmtDate(late.since)}`);
    let category = ef.cat || (k === 'income' ? incCats()[0] : null); if (k === 'spend' && !category) { const guess = note ? C.categorise({ desc: note.toUpperCase(), amt: -amount }, S.rules) : ''; category = spendCats().includes(guess) ? guess : 'Other spending'; }
    // amounts are in the currency of the account they leave; amountIn is what arrived when the two currencies differ
    const e = { id: pre.edit || newId(), date, from, to, amount, note }; if (k !== 'move') e.category = category; if (k === 'move' && isD(from) !== isD(to) && inn > 0) e.amountIn = inn; if (ef.gap) e.explainsGap = true; if (k === 'income' && ef.oneoff) e.oneoff = true;
    putEntry(e); const done = !!pre.edit || ef.gap; ui.pre = null; if (done) ui.ef = null; changed(); const mk = C.budgetMonth(date, S.settings.monthStart);
    toast(isClosed(mk) ? `Added. ${ML(mk)} is closed, so it counts in the current month` : pre.edit ? 'Entry updated' : `Added ${money(acc(from || to), amount)}${note ? ' · ' + C.titleCase(note) : ''}`);
    if (done) { ui.sheetOpen = false; render(); } else { const q = document.getElementById('e-amt'); if (q) q.focus(); }
  }
  function openEdit(id) {
    const e = S.entries[id]; if (!e) return; ui.ef = { from: e.from || 'out', to: e.to || 'out', cat: e.category || '', ...(e.oneoff ? { oneoff: true } : {}), ...(e.explainsGap ? { gap: true } : {}) };
    ui.pre = { amt: e.amount, inn: e.amountIn || '', name: e.note || '', date: e.date, edit: id }; ui.sheetOpen = true; render();
  }
  document.addEventListener('submit', (ev) => { if (ev.target.id === 'e-form') { ev.preventDefault(); ev.stopImmediatePropagation(); submitEntry(); } }, true);
  document.addEventListener('change', (ev) => {
    const t = ev.target, k = { 'e-from': 'from', 'e-to': 'to', 'e-cat': 'cat' }[t.id]; if (!k) return; const ef = efState(); keepTyped(); ef[k] = t.value; if (k !== 'cat') ef.cat = ''; render();
  });
  document.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-act]'); if (!b) return; const act = b.dataset.act, v = b.dataset.v;
    if (act === 'e-count') { keepTyped(); efState().oneoff = !!v; render(); }
    else if (act === 'entry-edit') openEdit(v);
    else if (act === 'entry-del') { if (ui.armed !== v) { ui.armed = v; render(); return; } ui.armed = null; const e = S.entries[v]; if (!e) return; dropEntry(v); ui.sheetOpen = false; ui.pre = null; ui.ef = null; changed(); toast('Entry deleted', () => { putEntry(e); changed(); }); }
    else if (act === 'focus-add') { ui.sheetOpen = true; ui.sheetFocus = true; render(); }
    else if (act === 'sheet-close') { if ((ui.pre || {}).edit || (ui.ef || {}).gap) ui.ef = null; ui.pre = null; ui.armed = null; ui.sheetOpen = false; render(); }
  });
