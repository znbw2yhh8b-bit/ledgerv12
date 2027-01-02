'use strict';
  // ---------- clicks, changes and forms that belong to more than one page ----------
  function num(v) { if (v == null) return NaN; let t = String(v).trim().replace(/\s|€|%/g, '').replace('−', '-'); if (/^\(.*\)$/.test(t)) t = '-' + t.slice(1, -1); return parseFloat(/,\d{1,2}$/.test(t) ? t.replace(/\./g, '').replace(',', '.') : t.replace(/,/g, '')); }
  // open another page with a way back to this one
  function goFrom(view) { const r = resolveView(view); const to = r ? r.view : view; if (ui.view !== to) { ui.from = ui.view; ui.fromTo = to; } go(view); }
  function setMonth(k) { ui.month = k; ui.per = ''; ui.cfLimit = 40; ui.ruleOffer = null; render(); }
  function go(view) { const r = resolveView(view); if (r) ui.sect = r.sect; const to = r ? r.view : view; if (location.hash !== '#' + to) location.hash = to; else { ui.view = to; render(); } }
  // Transactions, showing only these lines; the filters show as chips with a way back
  function showLines(month, f) { Object.assign(ui, { per: '', show: '', min: '', max: '', sort: '', month, cat: null, bucket: null, q: '', src: null, dir: null, ruleOffer: null, cfLimit: 40 }, f); goFrom('lines'); }
  // press once to arm, twice to delete
  const armed = (id) => { if (ui.armed === id) { ui.armed = null; return true; } ui.armed = id; render(); return false; };
  const bankLine = (id) => { for (const f of Object.values(S.files)) { const t = f.lines.find((x) => x.id === id); if (t) return { ...t, account: f.account }; } return null; };
  const ACT = {
    // Month and Transactions
    per: (v) => { const ks = cycleKeys(), k = ks[ks.indexOf(sharedMonth()) + +v]; if (k) setMonth(k); }, 'tm-month': (v, d) => { setMonth(d.m); goFrom('report'); }, info: (v) => { ui.info = ui.info === v ? null : v; render(); }, 'bk-open': (v) => { ui.bkOpen = { ...(ui.bkOpen || {}), [v]: !(ui.bkOpen || {})[v] }; render(); },
    back: () => { const to = ui.from; ui.from = null; ui.fromTo = null; if (to) go(to); }, 'flag-q': (v, d) => showLines(d.m, { q: d.q || '' }), 'now-todo': (v, d) => showLines(d.m, { show: 'todo' }), 'go-todo': (v) => showLines(v, { show: 'todo' }), 'cf-cell': (v, d) => showLines(d.m || sharedMonth(), { cat: d.c || null }), hb: (v, d) => showLines(d.m, { per: '12', dir: 'out', ...(d.c ? { cat: d.c } : { show: 'small' }) }), 'm-grp': (v) => { ui.mGrp = ui.mGrp === v ? '' : v; ui.mCat = null; render(); }, 'm-cat': (v) => { ui.mCat = ui.mCat === v ? null : v; render(); }, 'm-tx': (v, d) => showLines(d.m, { bucket: d.c }), 'cf-more': () => { ui.cfLimit = (ui.cfLimit || 40) + 40; render(); },
    'f-clear': (v) => { Object.assign(ui, { src: { src: null }, dir: { dir: null }, cat: { cat: null, bucket: null }, show: { show: '' }, per: { per: '' }, sort: { sort: '' }, amt: { min: '', max: '' }, q: { q: '' } }[v], { cfLimit: 40, ruleOffer: null }); render(); },
    line: (v) => { if (S.entries[v] && !isClosed(C.budgetMonth(S.entries[v].date, S.settings.monthStart))) openEdit(v); else { ui.ln = v; render(); } }, 'ln-close': () => { ui.ln = null; ui.ruleOffer = null; render(); }, 'lf-open': () => { ui.lfOpen = true; render(); }, 'lf-close': () => { ui.lfOpen = false; render(); }, 'lf-set': (v, d) => { ui[d.k] = v; ui.cfLimit = 40; render(); }, 'lf-none': () => { Object.assign(ui, { per: '', cat: null, bucket: null, src: null, dir: null, show: '', min: '', max: '', sort: '', cfLimit: 40 }); render(); },
    'pend-re': (v) => { reopenMonth(v); recheck(); },
    steer: (v) => { ui.steer = v; render(); },
    oneoff: (v) => { if (S.entries[v]) { const e = S.entries[v]; putEntry({ ...e, oneoff: !e.oneoff }); changed(); } else setLine(v, { oneoff: !(S.corrections[v] || {}).oneoff }); },
    'rule-yes': () => { const o = ui.ruleOffer; ui.ruleOffer = null; S.rules.unshift([o.kw, o.cat, 'Any']); setLine(o.id, { category: null }); toast(`Rule added: “${o.kw}” → ${o.cat}`); }, 'rule-no': () => { ui.ruleOffer = null; render(); },
    // Update
    paste: () => pasteNow(), pick: () => { const f = document.getElementById('file-in'); if (f) f.click(); }, 'upd-m': (v) => { ui.updM = v; render(); }, 'go-recon': () => go('recon'), reopen: (v) => reopenMonth(v), 'pend-clear': () => { ui.pending = []; render(); }, 'pend-save': () => savePending(),
    'close-go': (v) => { if (!closeInfo(v).can) return; lockMonth(v); toast(`${ML(v, true)} closed`, () => reopenMonth(v)); },
    'del-file': (v) => { if (!armed(v)) return; const f = S.files[v]; dropFile(v); changed(); toast('File deleted', () => { putFile(f); changed(); }); }, 'csv-cancel': () => { ui.csv = null; render(); },
    'csv-ok': () => { const c = ui.csv, map = { ...c.map }; document.querySelectorAll('[data-map]').forEach((el) => { map[el.dataset.map] = +el.value; }); const p = anyCsv(c.parsed, map, c.name, null, document.getElementById('csv-acct').value || null); if (!p) return toast('No dated lines with an amount were found. Check the columns'); ui.pending.push(compare(p)); ui.csv = null; render(); },
    'go-bal': () => { ui.balSheet = true; render(); }, 'bal-close': () => { ui.balSheet = false; render(); },
    // Settings
    'acc-del': (v) => { const n = (book().posts(v) || []).length, name = accName(v); if (n || hasFile(v)) return toast(`${name} has ${n} line${n === 1 ? '' : 's'}. Delete or move them first`); if (!armed('acc-' + v)) return; const undo = snap(); S.accounts = S.accounts.filter((a) => a.id !== v); S.balances = S.balances.filter((b) => b.account !== v); S.plan.order = S.plan.order.filter((r) => r.account !== v); S.plan.income.forEach((l) => { if (l.account === v) delete l.account; }); save(); changed(); toast('Account deleted', undo); },
    'del-rule': (v) => { const undo = snap(); S.rules.splice(+v, 1); save(); changed(); toast('Rule deleted', undo); },
    'cat-del': (v) => { if (!armed('cat-' + v)) return; const x = S.settings.categories.find((c) => c.name === v), to = x.group === 'in' ? 'Other income & refunds' : 'Other spending'; const used = D.txs.some((t) => t.cat === v); recat(v, to); S.settings.categories = S.settings.categories.filter((c) => c !== x); save(); changed(); toast(used ? `Deleted ${v}; its lines moved to ${to}` : `Deleted ${v}`); },
    'away-add': () => { const g = (id) => document.getElementById(id).value; const iso = (id) => { const m = g(id + '-m'), last = new Date(+m.slice(0, 4), +m.slice(5, 7), 0).getDate(); return `${m}-${pad(Math.min(+g(id + '-d'), last))}`; }; const f = iso('aw-from'), t = iso('aw-to'), k = g('aw-kind'); if (t < f) return toast('The end is before the start'); const w = S.settings.away = { away: [], home: [], ...(S.settings.away || {}) }; w[k].push([f, t]); save(); changed(); },
    'away-del': (v, d) => { const undo = snap(); S.settings.away[d.kind].splice(+d.i, 1); save(); changed(); toast('Removed', undo); },
    backup: () => backup(), 'export-csv': () => exportCsv(), 'restore-go': () => importGo(), 'restore-no': () => { ui.restore = null; render(); }, 'restore-undo': () => importUndo(), 'before-12': () => exportBefore12(), 'sign-out': () => Store.signOut().then(() => location.reload()),
  };
  document.addEventListener('click', (ev) => { const b = ev.target.closest('[data-act]'); if (b && ACT[b.dataset.act]) ACT[b.dataset.act](b.dataset.v, b.dataset); });
  const drop = (ev) => ev.target.closest && ev.target.closest('#drop');
  // on Update, pasting anywhere outside a field reads what was copied
  document.addEventListener('paste', (ev) => { const t = ev.target, box = t.id === 'paste-in'; if (ui.view !== 'update' || !ev.clipboardData || (!box && t.closest && t.closest('input, textarea, select'))) return; ev.preventDefault(); readPaste(ev.clipboardData); });
  document.addEventListener('dragover', (ev) => { const d = drop(ev); if (d) { ev.preventDefault(); d.classList.add('over'); } });
  document.addEventListener('dragleave', (ev) => { const d = drop(ev); if (d) d.classList.remove('over'); });
  document.addEventListener('drop', (ev) => { const d = drop(ev); if (!d) return; ev.preventDefault(); d.classList.remove('over'); const fl = [...(ev.dataTransfer ? ev.dataTransfer.files : [])]; if (fl.length) readFiles(fl); });

  const SHOW = { 'lf-per': (t) => { ui.per = t.value; }, 'lf-show': (t) => { ui.show = t.value; }, 'lf-min': (t) => { ui.min = t.value; }, 'lf-max': (t) => { ui.max = t.value; }, 'lf-src': (t) => { ui.src = t.value || null; }, 'lf-dir': (t) => { ui.dir = t.value || null; }, 'cf-catsel': (t) => { const x = t.value; ui.cat = x.startsWith('c:') ? x.slice(2) : null; ui.bucket = x.startsWith('b:') ? x.slice(2) : null; } };
  document.addEventListener('change', (ev) => {
    const t = ev.target, d = t.dataset, v = num(t.value), s = S.settings; const done = () => { save(); changed(); };
    if (SHOW[t.id]) { SHOW[t.id](t); ui.cfLimit = 40; ui.ruleOffer = null; render(); }
    else if (t.id === 'per-sel') setMonth(t.value);
    else if (t.id === 'file-in') { readFiles([...t.files]); t.value = ''; }
    else if (t.id === 'restore-in') { openBackup(t.files[0]); t.value = ''; }
    else if (t.id === 'a-cur') document.getElementById('a-rate-l').hidden = t.value !== 'USD';
    else if (t.classList.contains('sel-cat') || t.classList.contains('pick-cat')) pickCategory(d.tx, t.value);
    else if (d.set) { if (d.set === 'firstMonth') { if (t.value) s.firstMonth = t.value; } else if (v > 0 || (d.set === 'budgetCut' && v === 0)) s[d.set] = d.set === 'usualMonths' ? Math.min(24, Math.round(v)) : d.set === 'budgetCut' ? Math.min(90, v) : v; else delete s[d.set]; done(); }
    else if (d.setcur) { s.currencyCategory = { ...(s.currencyCategory || {}) }; if (t.value) s.currencyCategory[d.setcur] = t.value; else delete s.currencyCategory[d.setcur]; done(); }
    else if (d.bk6) { s.buckets = { ...(s.buckets || {}) }; if (t.value === C.BUCKET6_OF[d.bk6]) delete s.buckets[d.bk6]; else s.buckets[d.bk6] = t.value; done(); }
    else if (d.acc) {
      const a = acc(d.acc), f = d.f; if (f === 'currency') { if (book().posts(a.id).length || Math.abs(book().balance(a.id, D.today).amount) >= 0.005) { toast('Its currency can only change while it is empty'); return render(); } if (t.value === 'USD' && !rateOn()) toast('Type the dollar rate in Update balances'); }
      if (f === 'name' && !t.value.trim()) return render(); if (t.value) a[f] = t.value.trim(); else delete a[f]; done();
    } else if (d.cat) {
      const x = s.categories.find((c) => c.name === d.cat), f = d.cf; if (f === 'name') { const n = t.value.trim().replace(/\s+/g, ' '); if (!n || n === x.name) { t.value = x.name; return; } if (C.CATS.some((c) => c[0].toLowerCase() === n.toLowerCase())) { t.value = x.name; return toast('That category already exists'); } recat(x.name, n); x.name = n; toast(`Renamed to ${n}`); }
      else if (f === 'group') { x.group = t.value; if (x.group === 'in') delete x.bucket; else x.bucket = x.bucket || 'lifestyle'; } else x.bucket = t.value; done();
    }
  });
  // a category picked on a bank line, or an account the money moved to
  function pickCategory(id, value) {
    if (value.startsWith('to:')) { const to = value.slice(3); if (isUsd(acc(to))) { ui.mv = { id, to }; render(); } else applyMove(id, to, {}); return; }
    const t = bankLine(id), old = S.corrections[id] || {}; if (!t) return; if (old.other) toast('No longer a transfer'); const auto = t.category || C.categorise({ desc: t.text, det: t.details, amt: t.amount }, S.rules, { ...S.settings, main: acc(t.account).main });
    const shown = D.txs.find((x) => x.id === id), kw = shown && canFlag(shown) ? C.suggestKeyword(shown) : ''; const same = kw.length >= 3 ? D.txs.filter((x) => x.id !== id && !x.typed && `${x.desc} | ${(x.det || []).join(' | ')}`.toUpperCase().includes(kw) && x.cat !== value) : [];
    ui.ruleOffer = same.length ? { kw, cat: value, n: same.length, id } : null; setLine(id, { category: value === auto ? null : value, other: null, amountIn: null, fee: null, split: null });
  }
  document.addEventListener('change', (ev) => { const t = ev.target, d = t.dataset; if (d.pend != null) { const p = ui.pending[+d.pend]; p.pick = { ...(p.pick || {}), [d.pf]: t.value }; recheck(); } });
  document.addEventListener('input', (ev) => {
    const x = ev.target;
    if (x.dataset.xacct) { const val = num(x.value), g = document.getElementById('gap-' + x.dataset.xacct), d = val - +x.dataset.ledger, a = acc(x.dataset.xacct); g.textContent = isNaN(val) ? '' : Math.abs(d) < 0.005 ? 'same' : (d > 0 ? '+' : '−') + money(a, Math.abs(d)); g.className = 'gap sm ' + (Math.abs(d) < 0.005 ? 'ok' : 'muted'); return; }
    if (x.id === 'q') { ui.q = x.value; clearTimeout(ui.qT); ui.qT = setTimeout(() => { const pos = x.selectionStart; render(); const q = document.getElementById('q'); if (q) { q.focus(); try { q.setSelectionRange(pos, pos); } catch (e) { /* */ } } }, 250); }
  });
  document.addEventListener('submit', (ev) => {
    const f = ev.target; if (!['xcheck', 'acc-form', 'cat-form'].includes(f.id)) return; ev.preventDefault(); const t = todayISO(), g = (id) => (document.getElementById(id) || {}).value || '';
    if (f.id === 'xcheck') {
      const got = [...f.querySelectorAll('[data-xacct]')].map((el) => [el.dataset.xacct, num(el.value)]).filter(([, x]) => !isNaN(x)), rate = num(g('xc-rate')); if (rate > 0) saveRate(rate, t); if (!got.length && !(rate > 0)) return toast('Type at least one balance'); if (got.some(([k]) => isUsd(acc(k))) && !rateOn(t)) return toast('Type how many dollars you get for 1 €');
      got.forEach(([k, x]) => setBalance(k, t, x)); ui.balSheet = false; save(); changed(); const off = book().month(book().now).todo.filter((x) => ['gap', 'interest'].includes(x.kind) && x.date === t).length; toast(`Saved. Net worth ${eur(D.nw)}${off ? `. ${off} to check in Reconcile` : ''}`);
    } else if (f.id === 'acc-form') {
      const name = g('a-name').trim(), type = g('a-type'), currency = g('a-cur'), since = g('a-since') || t, bal = num(g('a-bal')), rate = num(g('a-rate')), usd = currency === 'USD'; if (!name) return; if (since > t) return toast('The start date is in the future'); if (usd && rate > 0) saveRate(rate, since); if (usd && !rateOn(since)) return toast('Type how many dollars you get for 1 €');
      const id = addAccount({ name, type, currency, since }); if (bal) setBalance(id, C.dayAdd(since, -1), bal); save(); changed(); toast(`${name} added`);
    } else {
      const name = g('cat-name').trim().replace(/\s+/g, ' '), group = g('cat-type'); if (!name) return; if (C.CATS.some((c) => c[0].toLowerCase() === name.toLowerCase())) return toast('That category already exists'); S.settings.categories = (S.settings.categories || []).concat({ name, group, ...(group === 'in' ? {} : { bucket: g('cat-bucket') }) }); save(); changed(); toast(`Added ${name}`);
    }
  });
  // remember which cards are open: toggle does not bubble, so one captured listener
  document.addEventListener('toggle', (ev) => { const d = ev.target; if (d && d.tagName === 'DETAILS' && d.dataset.k) ui.dOpen[d.dataset.k] = d.open; }, true);
  document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && (ui.sheetOpen || ui.balSheet || ui.mv)) { ui.sheetOpen = false; ui.balSheet = false; ui.mv = null; render(); } });
  window.addEventListener('hashchange', () => { if (intake(location.hash)) { render(); window.scrollTo(0, 0); return; } const r = resolveView(location.hash); if (r) { if (r.view !== ui.fromTo) ui.from = null; if (r.sect) ui.sect = r.sect; ui.view = r.view; try { if (location.hash.slice(1) !== r.view) history.replaceState(null, '', '#' + r.view); } catch (e) { /* keep the old hash */ } render(); if (!r.sect) window.scrollTo({ top: 0, behavior: 'instant' }); } });
  let rT, rW = window.innerWidth; window.addEventListener('resize', () => { clearTimeout(rT); rT = setTimeout(() => { const typing = /^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName); if (window.innerWidth !== rW && !typing) { rW = window.innerWidth; render(); } setHdr(); runAfter(); }, 150); });
