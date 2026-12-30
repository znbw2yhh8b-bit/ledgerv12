'use strict';
  // ---------- Settings: accounts, categories, how files are read, rules, days away, bills, your data ----------
  const open0 = (k) => (ui.dOpen[k] ? ' open' : ''); const setCard = (k, title, body, note) => `<section class="card"><details data-k="${k}"${open0(k)}><summary><h2 class="inl">${title}</h2>${note ? `<span class="muted sm">${note}</span>` : ''}</summary><div class="mt">${body}</div></details></section>`;
  const BANKS = ['Société Générale', 'Revolut', 'Trade Republic', 'Fortuneo'];
  function accountsCard() {
    const list = S.accounts.map((a) => { const x = book().balance(a.id, D.today), armed = ui.armed === 'acc-' + a.id, d = (f) => `data-acc="${a.id}" data-f="${f}"`; return `<li class="acc-r">
        <input class="inp acc-n" ${d('name')} value="${esc(a.name)}" aria-label="Name">
        <div class="acc-b num"><b>${money(a, x.amount)}</b>${x.confirmed ? `<span class="muted sm">${fmtDate(x.confirmed)}</span>` : ''}</div>
        <div class="acc-o"><select class="sel sm" ${d('type')} aria-label="Type">${TYPES.map(([v, l]) => `<option value="${v}" ${a.type === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
        ${x.amount || book().posts(a.id).length ? '' : `<select class="sel sm" ${d('currency')} aria-label="Currency"><option value="EUR">€</option><option value="USD" ${isUsd(a) ? 'selected' : ''}>$</option></select>`}
        ${a.type === 'cash' ? `<select class="sel sm" ${d('bank')} aria-label="Bank file"><option value="">${hasFile(a.id) ? 'Other bank' : 'No bank file'}</option>${BANKS.map((b) => `<option ${a.bank === b ? 'selected' : ''}>${b}</option>`).join('')}</select>` : ''}
        ${a.type === 'locked' || a.type === 'deposit' ? `<label class="sm muted acc-u">until <input class="inp sm-inp" type="month" ${d('lockedUntil')} value="${esc(a.lockedUntil || '')}" aria-label="Unlocks"></label>` : ''}
        ${a.since ? `<span class="muted sm">from ${esc(fmtDate(a.since))} ${a.since.slice(0, 4)}</span>` : ''}</div>
        <button type="button" class="btn-x ${armed ? 'armed' : ''}" data-act="acc-del" data-v="${a.id}" aria-label="Delete ${esc(a.name)}">${armed ? 'Delete?' : icon('x')}</button></li>`; }).join('');
    const f = (label, inner, id) => `<label class="ctl"${id ? ` id="${id}" hidden` : ''}><span class="ctl-l">${label}</span>${inner}</label>`;
    return setCard('accounts', 'Accounts', `${list ? `<ul class="acc-l">${list}</ul>` : ''}<form id="acc-form" class="acc-new mt"><h3>New account</h3><div class="ctls">
        ${f('Name', '<input id="a-name" class="inp" placeholder="e.g. Lebanon cash" required>')}${f('Type', `<select id="a-type" class="sel">${TYPES.map(([t, l]) => `<option value="${t}">${l}</option>`).join('')}</select>`)}${f('Currency', '<select id="a-cur" class="sel"><option value="EUR">€</option><option value="USD">$</option></select>')}
        ${f('Start date', `<input id="a-since" class="inp" type="date" value="${D.today}" max="${D.today}">`)}${f('Balance on that day', '<input id="a-bal" class="inp num w8" inputmode="decimal" placeholder="0">')}${f('Dollars for 1 €', `<input id="a-rate" class="inp num w7" inputmode="decimal" placeholder="${rateOn() ? rateOn().toFixed(4) : 'e.g. 1.10'}">`, 'a-rate-l')}
        </div><button class="btn-sm" type="submit">${icon('plus', 'sm')} Add account</button></form>`);
  }
  function readingCard() {
    const s = S.settings, cats = C.CATS.filter((c) => ['fixed', 'everyday'].includes(c[1])).map((c) => c[0]); const ctl = (label, inner, help) => `<label class="ctl"><span class="ctl-l">${label}</span><span class="ctl-r">${inner}</span>${help ? `<span class="ctl-h">${help}</span>` : ''}</label>`;
    const num = (f, unit) => `<input class="inp num w7" inputmode="decimal" data-set="${f}" value="${s[f] || ''}">${unit ? `<span class="unit">${unit}</span>` : ''}`; const cur = (c) => `<select class="sel" data-setcur="${c}"><option value="">By your rules</option>${cats.map((x) => `<option ${(s.currencyCategory || {})[c] === x ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select>`;
    return setCard('basics', 'How your data is read', `<div class="ctls">${ctl('First month shown', `<input class="inp" type="month" data-set="firstMonth" value="${esc(book().first || '')}">`)}${ctl('Months in the usual month', num('usualMonths'))}${ctl('Budget below your usual spending', `<input class="inp num w7" inputmode="decimal" data-set="budgetCut" value="${s.budgetCut == null ? 10 : s.budgetCut}"><span class="unit">%</span>`)}${ctl('Pay above this holds a bonus', num('bonusAbove', '€'), 'The nearest salary is taken out, the rest is the bonus')}
      ${ctl('Revolut purchases in dollars', cur('USD'))}${ctl('Revolut purchases in pounds', cur('GBP'))}${ctl('Yearly ceiling, support to parents', num('parentsLimit', '€'), 'Shown on Wealth. Check it against your tax notice')}</div>`);
  }
  // ---------- Settings: your categories ----------
  const CAT_TYPES = [['in', 'Income'], ['everyday', 'Spending']];
  function catsCardHtml() {
    const L = S.settings.categories || []; const arm = (n) => ui.armed === 'cat-' + n;
    const rows = L.map((x) => { const n = esc(x.name), sel = (f, list, v, label) => `<select class="sel sm" data-cat="${n}" data-cf="${f}" aria-label="${label}">${list.map(([k, l]) => `<option value="${k}" ${v === k ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`; return `<li class="acc-r"><input class="inp acc-n" data-cat="${n}" data-cf="name" value="${n}" aria-label="Category name"><span></span>
      <div class="acc-o">${sel('group', CAT_TYPES, x.group === 'in' ? 'in' : 'everyday', 'Type')}${x.group === 'in' ? '' : sel('bucket', C.BUCKET6, x.bucket || 'lifestyle', 'Group')}</div><button type="button" class="btn-x ${arm(x.name) ? 'armed' : ''}" data-act="cat-del" data-v="${n}" aria-label="Delete ${n}">${arm(x.name) ? 'Delete?' : icon('x')}</button></li>`; }).join('');
    return setCard('mycats', 'My categories', `${rows ? `<ul class="acc-l">${rows}</ul>` : ''}
      <form id="cat-form" class="acc-new mt"><h3>New category</h3><div class="ctls"><label class="ctl"><span class="ctl-l">Name</span><input id="cat-name" class="inp" placeholder="e.g. Freelance" required></label><label class="ctl"><span class="ctl-l">Type</span><select id="cat-type" class="sel" aria-label="Type">${CAT_TYPES.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select></label><label class="ctl"><span class="ctl-l">Group</span><select id="cat-bucket" class="sel">${C.BUCKET6.map(([k, l]) => `<option value="${k}" ${k === 'lifestyle' ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label></div><button class="btn-sm" type="submit">${icon('plus', 'sm')} Add category</button></form>`);
  }
  // renaming or deleting a category of yours: rules, choices, entries, bank lines and closed months follow
  function recat(from, to) {
    const s = S.settings, sw = (o, k) => { if (o && o[k] === from) { o[k] = to; return true; } return false; }; S.rules.forEach((r) => sw(r, 1)); Object.values(S.corrections).forEach((x) => { sw(x, 'category'); (x.split || []).forEach((p) => sw(p, 'category')); });
    Object.values(s.closed || {}).forEach((m) => Object.values(m.lines || {}).forEach((x) => { sw(x, 'c'); (x.split || []).forEach((p) => sw(p, 'category')); })); Object.keys(s.currencyCategory || {}).forEach((k) => sw(s.currencyCategory, k)); if ((s.buckets || {})[from]) { s.buckets[to] = s.buckets[to] || s.buckets[from]; delete s.buckets[from]; }
    Object.values(S.entries).forEach((e) => { if (sw(e, 'category')) putEntry(e); }); Object.values(S.files).forEach((f) => { if (f.lines.map((t) => sw(t, 'category')).some(Boolean)) putFile(f); });
  }

  function vSettings() {
    const none = !S.accounts.length;
    return (none ? dataCard() : '') + accountsCard() + catsCardHtml()
      + setCard('buckets', 'Categories in each group', `<div class="bk">${C.BUCKET6.map(([b, n]) => `<div><h3>${esc(n)}</h3>${C.CATS.map(([c]) => c).filter((c) => C.bucket6Of(c) === b).map((c) => `<label class="bk-r"><span class="grow">${esc(c)}</span><select class="sel sm" data-bk6="${esc(c)}" aria-label="Group for ${esc(c)}">${C.BUCKET6.map(([k, l]) => `<option value="${k}" ${k === b ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`).join('') || '<p class="muted sm">None</p>'}</div>`).join('')}</div>`)
      + readingCard() + setCard('rules', `Your category rules <span class="muted">${S.rules.length}</span>`, `<ul class="simple">${S.rules.map((r, i) => `<li><code>${esc(r[0])}</code><span class="grow">→ ${esc(r[1])}${r[2] === 'Any' ? '' : ` <span class="muted sm">${r[2] === 'In' ? 'money in' : 'money out'}</span>`}</span><button type="button" class="btn-x" data-act="del-rule" data-v="${i}" aria-label="Delete rule">${icon('x')}</button></li>`).join('') || '<li class="muted">None yet. Change a line’s category on Month to create one.</li>'}</ul>`)
      + awayCard() + subsCard() + (none ? '' : dataCard());
  }

  // ---- days away: found from spending, corrected here; every figure follows ----
  const awRanges = (set) => { const ds = [...set].sort(); const out = []; ds.forEach((d) => { const l = out[out.length - 1]; if (l && C.dayAdd(l[1], 1) === d) l[1] = d; else out.push([d, d]); }); return out; };
  const awDays = (a, b) => daysBetween(a, b) + 1;
  function awayCard() {
    const away = S.settings.away || { away: [], home: [] }; const ks = D.keys.filter((k) => k >= book().first).slice(-7); const auto = [];
    ks.forEach((k) => { const r = book().range(k); awRanges(C.daysAway(book().lines, r.from, r.to)).forEach((x) => auto.push(x)); });
    const span = (a, b) => `${esc(fmtDate(a))}${a === b ? '' : ' to ' + esc(fmtDate(b))}`; const dd = (a, b) => `${awDays(a, b)} day${awDays(a, b) > 1 ? 's' : ''}`;
    const manual = (arr, kind) => (arr || []).map(([a, b], i) => `<li><span class="grow">${span(a, b)} <span class="muted sm">${dd(a, b)}</span></span><button type="button" class="btn-x" data-act="away-del" data-kind="${kind}" data-i="${i}" aria-label="Remove">${icon('x', 'sm')}</button></li>`).join('');
    const days = Array.from({ length: 31 }, (_, i) => `<option value="${i + 1}">${i + 1}</option>`).join(''); const mons = Array.from({ length: 12 }, (_, i) => C.addMonths(D.today.slice(0, 7), -i)).map((m) => `<option value="${m}">${esc(ML(m, true))}</option>`).join('');
    const pick = (id, l) => `<span class="as-f"><span>${l}</span><select class="sel" id="${id}-d" aria-label="${l} day">${days}</select><select class="sel" id="${id}-m" aria-label="${l} month">${mons}</select></span>`;
    return `<section class="card" id="away"><details data-k="set-away"${ui.dOpen['set-away'] ? ' open' : ''}><summary><h2 class="inl">Days away</h2></summary>
      <h3 class="mt">Found from your spending</h3><ul class="simple sm">${auto.length ? auto.map(([a, b]) => `<li><span class="grow">${span(a, b)}</span><span class="muted">${dd(a, b)}</span></li>`).join('') : '<li class="muted">No stays found.</li>'}</ul>
      <h3 class="mt">Count as away</h3><ul class="simple sm">${manual(away.away, 'away') || '<li class="muted">None.</li>'}</ul>
      <h3 class="mt">Count as home</h3><ul class="simple sm">${manual(away.home, 'home') || '<li class="muted">None.</li>'}</ul>
      <h3 class="mt">Add a correction</h3><div class="row wrap as-add"><select class="sel" id="aw-kind" aria-label="Kind"><option value="away">Away</option><option value="home">Home</option></select>${pick('aw-from', 'From')}${pick('aw-to', 'To')}<button type="button" class="btn-sm" data-act="away-add">${icon('plus', 'sm')} Add</button></div></details></section>`;
  }
  // ---------- bills and subscriptions ----------
  const notBill = (c) => c === 'Rent' || c === 'Support for parents' || ['tax', 'moves', 'loan'].includes(catBucket(c));
  const ord = (d) => d + (d % 10 === 1 && d !== 11 ? 'st' : d % 10 === 2 && d !== 12 ? 'nd' : d % 10 === 3 && d !== 13 ? 'rd' : 'th');
  const mKey = (t) => C.merchant(t).toUpperCase().replace(/\s+/g, ' ').slice(0, 40);
  // every recurring charge over the last 12 months, grouped by merchant, with its price history
  function subsInfo() {
    const last = D.keys[D.keys.length - 1]; if (!last) return [];
    const from = C.addMonths(last, -11); const by = {};
    for (const t of D.txs) {
      if (t.month < from || t.amt >= 0 || notBill(t.cat)) continue;
      if (/AMERICAN EXPRESS|AMEX/i.test(t.desc)) continue;
      if (!/PRELEVEMENT|VIR PERM|COTISATION/.test(t.desc) && t.cat !== 'Subscriptions') continue;
      const k = mKey(t) + (/MOTIF:\s*(\S+)/.exec((t.det || []).join(' ')) || ['', ''])[1]; (by[k] = by[k] || []).push(t);
    }
    return Object.entries(by).map(([k, l]) => {
      l.sort((a, b) => a.date.localeCompare(b.date)); const months = [...new Set(l.map((t) => t.month))];
      if (months.length < 2) return null; const lastT = l[l.length - 1], prevT = l[l.length - 2];
      const gapM = (Date.parse(lastT.date) - Date.parse(prevT.date)) / 86400000 / 30.4;
      const every = gapM > 6 ? 'year' : 'month';
      const amt = -lastT.amt; const prices = l.map((t) => ({ d: t.date, v: -t.amt }));
      const nextD = new Date(Date.parse(lastT.date)); do { if (every === 'month') nextD.setMonth(nextD.getMonth() + 1); else nextD.setFullYear(nextD.getFullYear() + 1); } while (isoD(nextD) < D.today);
      const active = daysBetween(lastT.date, D.today) <= (every === 'month' ? 45 : 400);
      return { k, name: C.titleCase(C.merchant(lastT)).trim() || lastT.cat, cat: lastT.cat, amt, prev: -prevT.amt, every, yearly: every === 'month' ? amt * 12 : amt, next: isoD(nextD), first: l[0].date, prices, active, sub: lastT.cat === 'Subscriptions', mark: (S.settings.reviewed || {})[k] || '' };
    }).filter(Boolean).sort((a, b) => b.yearly - a.yearly);
  }
  function subsCard() {
    if (!D.keys.length) return '';
    const subs = subsInfo(); const act = subs.filter((x) => x.active);
    const yearT = C.sum(act, (x) => x.yearly); const sv = act.filter((x) => x.mark === 'cancel');
    const spark = (p) => { if (p.length < 2) return ''; const vs = p.map((x) => x.v); const mx = Math.max(...vs), mn = Math.min(...vs); if (mx - mn < 0.01) return `<span class="muted sm">steady</span>`; return `<span class="sub-h sm">${p.slice(-4).map((x) => eur(x.v, 2)).join(' → ')}</span>`; };
    return `
    <section class="card"><details data-k="subs"${ui.dOpen.subs ? ' open' : ''}><summary><h2 class="inl">Subscriptions and direct debits</h2><span class="muted sm"><b class="ink">${eur(yearT)}</b> a year · ${act.length} active · rent not included${sv.length ? ` · marked to cancel: ${eur(C.sum(sv, (x) => x.yearly))} a year` : ''}</span></summary>
      <div class="tbl-w"><table class="tbl subs"><thead><tr><th>Payment</th><th class="num">Amount</th><th class="num">A year</th><th>Next</th><th>Price history</th><th class="act">Review</th></tr></thead><tbody>
      ${act.map((x) => `<tr class="${x.mark === 'cancel' ? 'sub-x' : ''}"><td><b>${esc(x.name)}</b><div class="muted sm">${esc(x.cat)} · ${x.every === 'month' ? `monthly, ${ord(+x.prices[x.prices.length - 1].d.slice(8))}` : 'yearly'}${x.sub ? ' · <span class="tag tag-a">subscription</span>' : ''}</div></td>
        <td class="num ${x.amt > x.prev * 1.08 && x.amt - x.prev >= 3 ? 'warn-t' : ''}">${eur(x.amt, 2)}</td><td class="num">${eur(x.yearly)}</td><td class="sm">${fmtDate(x.next)}</td><td>${spark(x.prices)}</td>
        <td class="act"><div class="seg-ctl sm-seg"><button type="button" class="${x.mark === 'keep' ? 'on' : ''}" data-act="sub-mark" data-v="${esc(x.k)}" data-m="keep">Keep</button><button type="button" class="${x.mark === 'cancel' ? 'on' : ''}" data-act="sub-mark" data-v="${esc(x.k)}" data-m="cancel">Cancel</button></div></td></tr>`).join('') || '<tr><td colspan="6" class="muted">No regular payments found yet.</td></tr>'}
      </tbody></table></div>
      <p class="sm muted">From the last 12 months. “Cancel” is only a reminder.</p></details></section>`;
  }
