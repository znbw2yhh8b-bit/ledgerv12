/* The one place where money is calculated. Pure: facts in, results out. It never saves, never reads the screen and never changes the facts.
   facts = { accounts, transactions, files, balances, rules, corrections, loans, plan, settings }; Engine.facts(saved) reads them from the saved data (README, "Saved data").
   Every account follows one formula: balance at the last closed month + what moved since = expected, checked against the latest balance. */
(function (root) {
  'use strict';
  const C = root.Core || (typeof require !== 'undefined' ? require('./core.js') : null);
  const { r2, sum, dayAdd } = C;
  const CENT = 0.01, NEAR_DAYS = 5; // the same transfer can carry dates up to this far apart at two banks
  // what a difference between the expected and the confirmed balance means, by type of account
  const GAP = { cash: 'open', savings: 'interest', deposit: 'open', invested: 'gain', locked: 'gain' };
  const days = (a, b) => Math.abs(Date.parse(a) - Date.parse(b)) / 864e5;
  const same = (a, b) => Math.abs(a - b) < CENT;
  // the same day n months later, or the last day of a shorter month
  const sameDay = (d, n) => { const m = C.addMonths(d.slice(0, 7), n), last = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5), 0)).getUTCDate(); return `${m}-${String(Math.min(+d.slice(8), last)).padStart(2, '0')}`; };
  // words of a bank line that do not name anyone
  const COMMON = new Set('CARTE COMMERCE ELECTRONIQUE IRLANDE IRELAND FRANCE EUROPE TELECOM MOBILE CLIENT CLIENTS PARTICULIERS SUBSCR SUBSCRIPTION SUBSCRIPTIONS PAYMENT PAIEMENT PRELEVEMENT EUROPEEN ECHEANCE FRAIS HORS ACHAT SERVICE SERVICES ASSURANCE ASSURANCES CONTRAT ANNUEL ETATS REMBT FACTURE'.split(' '));
  const group = (list, f) => { const m = new Map(); list.forEach((x) => { const k = f(x); if (!m.has(k)) m.set(k, []); m.get(k).push(x); }); return m; };

  // the saved data as facts: bank lines sit in their file, typed entries on their own
  function facts(d) {
    const files = Object.values(d.files || {}), lines = files.flatMap((f) => (f.lines || []).map((t) => ({ ...t, source: 'file', account: f.account }))); const typed = Object.values(d.entries || {}).map((t) => ({ ...t, source: 'typed' }));
    const ids = new Set((d.accounts || []).map((a) => a.id)); // a line whose account was deleted has nowhere to go
    return { ...d, files: files.filter((f) => ids.has(f.account)), transactions: lines.filter((t) => ids.has(t.account)).concat(typed.filter((t) => ids.has(t.from) || ids.has(t.to))) };
  }

  // what counts as what, for every card: change it here only
  const RULE = {
    awayShare: 0.5, usualMin: 3, // a month spent away for more than this share is left out of the usual, as long as this many months remain
    small: 8, minRow: 10, minDiff: 10, minMove: 0.1, same: 0.05, // daily spending, in euros, and shares: a small purchase, a row worth showing, a change worth a reason, how far it must move, as usual
    recent: 3, top: 3, // habits: the months compared and the categories shown
    monthGap: [20, 45], yearGap: 330, grace: 10, newFor: 3, // contracts, in days: a monthly and a yearly rhythm, how long after a missed bill one has ended; and how many months one is new
    near: 0.05, drift: 0.15, oneOff: 10, // contracts: bills of the same price, a price that drifts, a one-off worth a note
  };

  function build(facts, today) {
    const set = facts.settings || {}, start = set.monthStart || 23; const fix = facts.corrections || {}; const loans = facts.loans || [];
    C.setCats(set, loans); const files = group(facts.files || [], (f) => f.account);
    // a cash account with a bank file follows its file; every other balance is typed
    const accounts = facts.accounts.map((a) => { const l = a.type === 'cash' && files.get(a.id); return { ...a, source: a.source || (l ? 'file' : 'typed'), since: a.since || (!a.source && l ? l.map((f) => f.from).sort()[0] : null) }; }), byId = new Map(accounts.map((a) => [a.id, a])); const loanOf = (cat) => loans.find((l) => l.category === cat);
    const range = (k) => C.monthRange(k, start), monthOf = (d) => C.budgetMonth(d, start);
    const covered = (id, d) => (files.get(id) || []).some((f) => f.from <= d && f.to >= d);
    const started = (a, d) => !a.since || d >= a.since;

    // ---------- 1. what each line is ----------
    const bank = [], typed = [], seen = new Set();
    facts.transactions.forEach((t) => { if (seen.has(t.id)) return; seen.add(t.id); (t.source === 'file' ? bank : typed).push(t); });
    // a closed month remembers its lines: { id: { c: category, a: account, d: date, v: amount, split } }. The same payment in a fuller file has another id: it is found by account, amount and date
    const closed = set.closed || {}, known = new Map(); const here = new Map([...bank, ...typed].map((t) => [t.id, t]));
    Object.entries(closed).forEach(([k, m]) => { const L = Object.entries(m.lines || {}); const free = bank.filter((t) => monthOf(t.date) === k && !(t.id in (m.lines || {}))); L.forEach(([id, x]) => { if (here.has(id)) { known.set(id, x); return; } const i = free.findIndex((t) => t.account === x.a && same(t.amount, x.v) && days(t.date, x.d) <= 4); if (i >= 0) known.set(free.splice(i, 1)[0].id, x); }); });
    const rules = (facts.rules || []);
    const categoryOf = (t, fx) => (known.get(t.id) || {}).c || fx.category || t.category || C.categorise({ id: t.id, desc: t.text || '', det: t.details, amt: t.amount }, rules, { bonusAbove: set.bonusAbove, main: byId.get(t.account).main });
    // the other account of a line: your choice first (an account, or the category that belongs to one), then the account number written on it, then the category
    const numberOn = (t) => { const x = `${t.text} ${(t.details || []).join(' ')}`; return (accounts.find((a) => a.id !== t.account && a.number && new RegExp(`CPT\\s*\\d*${a.number}\\b`).test(x)) || {}).id || null; };
    const holder = (cat, t) => (accounts.find((a) => a.id !== t.account && (a.categories || []).includes(cat)) || {}).id || null;
    const otherOf = (t, fx, cat) => fx.other || (!known.has(t.id) && fx.category && holder(fx.category, t)) || (['own', 'save'].includes(C.catGroup(cat)) && numberOn(t)) || holder(cat, t);
    const L = bank.map((t) => { const k0 = known.get(t.id); const fx = { ...(fix[t.id] || {}), ...(k0 ? { split: k0.split } : {}) }; const cat = categoryOf(t, fx); const other = otherOf(t, fx, cat); return { t, fx, cat, other, own: !!other || ['own', 'save'].includes(C.catGroup(cat)), pair: null, amt: t.amount }; });
    // a bonus is paid in one line with the salary: the salary of the nearest month without a bonus is taken out of it, and shows on the line
    const paid = (k, c) => sum(L.filter((x) => x.cat === c && monthOf(x.t.date) === k), (x) => x.amt); const payK = [...new Set(L.filter((x) => x.cat === 'Salary' || x.cat === 'Bonus').map((x) => monthOf(x.t.date)))].sort();
    payK.filter((k) => paid(k, 'Bonus') > 0).forEach((k) => { const at = (x) => +x.slice(0, 4) * 12 + +x.slice(5); const near = payK.filter((x) => paid(x, 'Salary') > 0 && !(paid(x, 'Bonus') > 0)).sort((x, y) => Math.abs(at(x) - at(k)) - Math.abs(at(y) - at(k)) || at(x) - at(y))[0]; if (!near) return;
      const all = paid(k, 'Salary') + paid(k, 'Bonus'), bonus = r2(all - Math.min(all, paid(near, 'Salary'))); const x = L.filter((y) => y.cat === 'Bonus' && monthOf(y.t.date) === k).sort((p, q) => q.amt - p.amt)[0]; if (bonus > 0 && bonus < x.amt - CENT && !x.fx.split && !known.has(x.t.id)) x.fx = { ...x.fx, split: [{ category: 'Salary', amount: r2(x.amt - bonus) }, { category: 'Bonus', amount: bonus }] }; });

    // ---------- 2. match the two sides of a transfer, and typed lines with their bank line ----------
    const byCents = group(L, (x) => Math.round(x.amt * 100)); const pick = (cents, ok, d) => (byCents.get(cents) || []).filter(ok).sort((a, b) => days(a.t.date, d) - days(b.t.date, d))[0];
    // the two sides sit at two accounts, carry opposite amounts and lie close in time; the surest pairs go first: a side that names the other account, then the nearest dates
    const own = L.filter((x) => x.own); const agrees = (x, y) => (!x.other || x.other === y.t.account) && (!y.other || y.other === x.t.account);
    const twin = (x) => (byCents.get(-Math.round(x.amt * 100)) || []).some((y) => y.own && y.t.account === x.t.account && y.t.date === x.t.date && !x.other && !y.other);
    const pairs = []; own.filter((x) => x.amt < 0).forEach((x) => (byCents.get(-Math.round(x.amt * 100)) || []).forEach((y) => { const n = days(x.t.date, y.t.date); if (y.own && y.t.account !== x.t.account && n <= NEAR_DAYS && agrees(x, y)) pairs.push([x, y, (x.other || y.other ? 0 : 10) + n + (twin(x) ? 0.5 : 0) + (twin(y) ? 0.5 : 0)]); }));
    pairs.sort((p, q) => p[2] - q[2]).forEach(([x, y]) => { if (!x.pair && !y.pair) { x.pair = y; y.pair = x; } });
    // what is left in one account on one day, in and out, is a pocket inside that account
    own.filter((x) => !x.pair && !x.other).forEach((x) => { if (x.pair) return; const y = pick(-Math.round(x.amt * 100), (z) => z !== x && !z.pair && z.own && !z.other && z.t.account === x.t.account && z.t.date === x.t.date, x.t.date); if (y) { x.pair = y; y.pair = x; } });
    // money changed into another currency and shown as two lines of the same account: what is lost on the way is a bank fee
    own.filter((x) => !x.pair && !x.other && /exchang/i.test(x.t.text)).forEach((x) => { if (x.pair || x.swap) return; const y = own.find((z) => z !== x && !z.pair && !z.swap && !z.other && z.t.account === x.t.account && z.t.date === x.t.date && z.t.text === x.t.text && z.amt * x.amt < 0); if (y) { x.swap = y; y.swap = x; } });
    const replaced = [], notInFile = [], kept = []; const taken = new Set();
    typed.forEach((t) => {
      if (t.explainsGap) { kept.push(t); return; }
      const legs = [[t.from, -t.amount], [t.to, t.amountIn != null ? t.amountIn : t.amount]].filter(([id]) => byId.has(id));
      const hit = legs.map(([id, v]) => pick(Math.round(v * 100), (y) => !taken.has(y) && y.t.account === id && days(y.t.date, t.date) <= NEAR_DAYS, t.date)).find(Boolean);
      if (hit) { taken.add(hit); replaced.push({ typed: t.id, bank: hit.t.id }); if (!hit.pair) { const o = hit.t.account === t.from ? t.to : t.from; if (byId.has(o)) { hit.other = o; hit.own = true; if (t.amountIn != null) hit.fx = { amountIn: t.amountIn, ...hit.fx }; } else if (!hit.fx.category && t.category) hit.cat = t.category; } return; }
      if (legs.some(([id]) => covered(id, t.date) && covered(id, dayAdd(t.date, NEAR_DAYS)))) { notInFile.push(t); return; }
      kept.push(t);
    });

    // ---------- 3. exchange rates: from your own transfers and the rates you type (units of the currency for one euro) ----------
    const rates = new Map(); const addRate = (cur, d, r) => { if (cur !== 'EUR' && r > 0) { if (!rates.has(cur)) rates.set(cur, []); rates.get(cur).push([d, r]); } }; const curOf = (id) => (byId.get(id) || {}).currency || 'EUR';
    (set.rates || []).forEach((x) => addRate(x.currency, x.date, x.rate)); (facts.balances || []).forEach((b) => { if (b.rate) addRate(curOf(b.account), b.date, b.rate); });
    const trRate = (from, to, d, out, inn) => { if (inn == null) return; if (curOf(from) === 'EUR') addRate(curOf(to), d, inn / out); else if (curOf(to) === 'EUR') addRate(curOf(from), d, out / inn); };
    L.forEach((x) => { if (x.other && x.fx.amountIn != null && x.amt < 0) trRate(x.t.account, x.other, x.t.date, -x.amt - (x.fx.fee || 0), x.fx.amountIn); });
    kept.forEach((t) => { if (byId.has(t.from) && byId.has(t.to)) trRate(t.from, t.to, t.date, t.amount, t.amountIn); });
    rates.forEach((l) => l.sort((a, b) => a[0].localeCompare(b[0])));
    const problems = []; const rate = (cur, d) => { if (cur === 'EUR') return 1; const l = rates.get(cur); if (!l) { if (!problems.some((p) => p.currency === cur)) problems.push({ kind: 'no-rate', currency: cur }); return null; } let r = l[0][1]; for (const [x, v] of l) { if (x > d) break; r = v; } return r; };
    const eur = (id, v, d) => { const r = rate(curOf(id), d); return r ? v / r : 0; };

    // ---------- 4. entries (what it was) and posts (which balance moved) ----------
    const entries = [], posts = new Map(accounts.map((a) => [a.id, []]));
    // a line that was not there when its month was closed counts in the next open month and keeps its real date
    const when = (t) => { const m = monthOf(t.date), c = closed[m]; if (!c || !c.lines || known.has(t.id)) return { month: m, day: t.date }; let k = m; while (closed[k]) k = C.addMonths(k, 1); return { month: k, day: range(k).from, late: m }; };
    const entry = (t, w, o) => { const e = { id: t.id, date: t.date, month: w.month, ...(w.late ? { late: w.late } : {}), text: t.text || t.note || '', details: t.details || [], source: t.source, oneoff: !!(o.oneoff || t.oneoff), posts: [], ...o }; entries.push(e); return e; };
    const post = (e, id, v, w) => { const p = { account: id, day: w.day, month: w.month, amount: r2(v), eur: eur(id, v, t0(w)) }; posts.get(id).push(p); e.posts.push(p); }; const t0 = (w) => w.day;
    // money crossing the border of your accounts: income, a cost, or a loan. v is in euros, positive when money comes in
    const outside = (t, w, account, cat, v, o) => { const g = C.catGroup(cat); return entry(t, w, { account, category: cat, amount: v, kind: loanOf(cat) ? 'loan' : g === 'in' ? 'income' : 'cost', ...o }); };
    L.forEach((x) => {
      const { t, fx, cat } = x; const w = when(t), one = { oneoff: fx.oneoff }; let other = x.other ? byId.get(x.other) : null;
      if (x.pair) { const e = entry(t, w, { account: t.account, category: cat, amount: eur(t.account, x.amt, t.date), kind: x.pair.t.account === t.account ? 'inside' : 'transfer', other: x.pair.t.account, matched: x.pair.t.id }); post(e, t.account, x.amt, w); return; }
      if (x.swap) { if (x.amt > 0) return; const lost = r2(x.amt + x.swap.amt), e = outside(t, w, t.account, 'Bank fees', eur(t.account, lost, t.date), { swap: x.swap.t.id }); post(e, t.account, lost, w); return; }
      // before an account is followed here, nothing shows what the money sent to it became: it stays what its category says
      if (other && !started(other, t.date)) other = null;
      if (other) {
        const fee = Math.min(fx.fee || 0, Math.abs(x.amt)); if (fee) { const f = outside(t, w, t.account, 'Bank fees', -eur(t.account, fee, t.date), { part: 'fee' }); post(f, t.account, -fee, w); }
        const v = x.amt + (x.amt < 0 ? fee : 0); const e = entry(t, w, { account: t.account, category: cat, amount: eur(t.account, v, t.date), kind: 'transfer', other: other.id }); post(e, t.account, v, w);
        if (covered(other.id, t.date)) { e.oneSided = true; return; } // that account's own file should show it
        const cross = curOf(other.id) !== curOf(t.account); const inn = fx.amountIn != null ? fx.amountIn : cross ? Math.abs(eur(t.account, v, t.date)) * (rate(curOf(other.id), t.date) || 0) : Math.abs(v); if (cross && fx.amountIn == null) e.receivedMissing = true;
        post(e, other.id, v < 0 ? inn : -inn, w); return;
      }
      if (['own', 'save'].includes(C.catGroup(cat))) { const e = entry(t, w, { account: t.account, category: cat, amount: eur(t.account, x.amt, t.date), kind: 'transfer', other: null, oneSided: !fx.notHere, notHere: !!fx.notHere }); post(e, t.account, x.amt, w); return; }
      const parts = fx.split && fx.split.length ? fx.split : [{ category: cat, amount: x.amt }];
      parts.forEach((p, i) => { const e = outside(t, w, t.account, p.category, eur(t.account, p.amount, t.date), { ...one, ...(parts.length > 1 ? { part: i + 1 } : {}) }); post(e, t.account, p.amount, w); });
    });
    kept.forEach((t) => {
      const w = when(t), a = byId.get(t.from), b = byId.get(t.to), wait = { provisional: !t.explainsGap && [a, b].some((x) => x && x.source === 'file') };
      if (a && b) { const inn = t.amountIn != null ? t.amountIn : eur(a.id, t.amount, t.date) * (rate(b.currency || 'EUR', t.date) || 0); const e = entry(t, w, { account: a.id, other: b.id, category: null, amount: -eur(a.id, t.amount, t.date), kind: 'transfer', ...wait }); post(e, a.id, -t.amount, w); post(e, b.id, inn, w); }
      else { const id = (a || b).id, v = a ? -t.amount : t.amount; const e = outside(t, w, id, t.category || (a ? 'To classify' : 'Other income & refunds'), eur(id, v, t.date), wait); post(e, id, v, w); }
    });
    posts.forEach((l) => l.sort((a, b) => a.day.localeCompare(b.day)));
    const moved = (id, from, to, f) => sum(posts.get(id).filter((p) => p.day > from && p.day <= to), f || ((p) => p.amount));

    // ---------- 5. confirmed balances, and the gap at each one ----------
    // the starting point is the last closed month: closing saves every balance. Until then an account starts from its first known one
    const lastClosed = Object.keys(closed).filter((k) => closed[k].lines).sort().pop() || null, startDay = lastClosed ? range(lastClosed).to : null;
    const anchors = new Map(), ignored = [];
    accounts.forEach((a) => {
      const at = new Map(); (files.get(a.id) || []).forEach((f) => { if (f.opening != null) at.set(dayAdd(f.from, -1), { amount: f.opening, source: 'file' }); });
      (files.get(a.id) || []).forEach((f) => { if (f.closing != null) at.set(f.to, { amount: f.closing, source: 'file' }); });
      // where a bank file covers the day, the bank's figure stands; the typed one is only compared
      (facts.balances || []).filter((b) => b.account === a.id && b.date <= today).forEach((b) => { if (covered(a.id, b.date) || (at.has(b.date) && at.get(b.date).source === 'file')) ignored.push(b); else at.set(b.date, { amount: b.amount, source: 'typed' }); });
      // a new account you keep by typing starts from zero, unless you gave a balance for its first day: its first count is checked like any other
      if (a.source === 'typed' && a.since && ![...at.keys()].some((d) => d <= a.since)) at.set(dayAdd(a.since, -1), { amount: 0, source: 'start' });
      const kept = startDay && (closed[lastClosed].balances || {})[a.id]; if (kept != null) at.set(startDay, { amount: kept, source: 'closed' });
      let l = [...at].map(([date, x]) => ({ date, ...x })).sort((p, q) => p.date.localeCompare(q.date));
      // after the starting point only the latest balance counts, typed or from a statement: the ones in between are neither a new start nor a difference of their own. A market value is a value, so each one stays
      if (GAP[a.type] !== 'gain' && l.length) { const from = startDay && l[0].date <= startDay ? startDay : l[0].date; l = l.filter((x, i) => x.date <= from || i === l.length - 1); }
      l.forEach((x, i) => { if (!i) { x.expected = null; x.gap = 0; return; } x.since = l[i - 1].date; x.expected = r2(l[i - 1].amount + moved(a.id, x.since, x.date)); x.gap = r2(x.amount - x.expected);
        // typed in the morning, before that day's movements: it is the balance of the evening before
        if (x.source === 'typed' && Math.abs(x.gap) >= CENT && x.since < dayAdd(x.date, -1)) { const eve = dayAdd(x.date, -1), v = r2(l[i - 1].amount + moved(a.id, x.since, eve)); if (same(x.amount, v)) { x.date = eve; x.expected = v; x.gap = 0; } }
        // a typed whole number within half a euro is the same balance, rounded
        if (x.source === 'typed' && GAP[a.type] !== 'gain' && Number.isInteger(x.amount) && Math.abs(x.gap) <= 0.5) { x.typed = x.amount; x.amount = x.expected; x.gap = 0; } });
      anchors.set(a.id, l);
    });
    function balance(id, day) {
      const a = byId.get(id), l = anchors.get(id); if (!started(a, day)) return { amount: 0, confirmed: null, estimated: false };
      const last = l.filter((x) => x.date <= day).pop(); if (last) return { amount: r2(last.amount + moved(id, last.date, day)), confirmed: last.source === 'start' ? null : last.date, estimated: false };
      if (l.length) return { amount: r2(l[0].amount - moved(id, day, l[0].date)), confirmed: null, estimated: true };
      return { amount: r2(moved(id, '', day)), confirmed: null, estimated: true };
    }
    const value = (id, day) => eur(id, balance(id, day).amount, day); const netWorth = (day) => r2(sum(accounts, (a) => value(a.id, day)));
    ignored.forEach((b, i) => { const eve = dayAdd(b.date, -1); if (!same(b.amount, balance(b.account, b.date).amount) && same(b.amount, balance(b.account, eve).amount)) ignored[i] = { ...b, date: eve }; });
    ignored.forEach((b) => { b = { ...b, expected: balance(b.account, b.date).amount }; if (!same(b.amount, b.expected) && !(Number.isInteger(b.amount) && Math.abs(b.amount - b.expected) <= 0.5)) problems.push({ kind: 'typed-differs', account: b.account, date: b.date, typed: b.amount, bank: b.expected }); });

    // ---------- 6. months ----------
    const firstDay = [...bank.map((t) => t.date), ...kept.map((t) => t.date), today].sort()[0]; const now = monthOf(today); const keys = []; for (let k = monthOf(firstDay); k <= now; k = C.addMonths(k, 1)) keys.push(k);
    const byMonth = group(entries, (e) => e.month); const cache = new Map();
    function month(key) {
      if (cache.has(key)) return cache.get(key); const R = range(key), before = dayAdd(R.from, -1), end = R.to < today ? R.to : today; const E = byMonth.get(key) || [];
      const total = (kind) => { const o = {}; E.filter((e) => e.kind === kind).forEach((e) => { o[e.category] = r2((o[e.category] || 0) + e.amount); }); return o; };
      const income = total('income'), costs = {}; Object.entries(total('cost')).forEach(([c, v]) => { costs[c] = r2(-v); }); const lent = r2(0 - sum(E.filter((e) => e.kind === 'loan'), (e) => e.amount));
      const buckets = C.BUCKET6.map(([id, name]) => ({ id, name, total: r2(sum(Object.entries(costs).filter(([c]) => (C.bucket6Of(c) || 'lifestyle') === id), ([, v]) => v)) }));
      const inT = r2(sum(Object.values(income), (v) => v)), costT = r2(sum(Object.values(costs), (v) => v)), left = r2(inT - costT);
      const rows = accounts.map((a) => {
        const s = value(a.id, before), e = value(a.id, end), flow = sum(posts.get(a.id).filter((p) => p.day >= R.from && p.day <= end), (p) => p.eur);
        const gaps = anchors.get(a.id).filter((x) => x.gap && x.date >= R.from && x.date <= end); const gap = sum(gaps, (x) => eur(a.id, x.gap, x.date));
        const opening = a.since && a.since >= R.from && a.since <= end ? eur(a.id, openingOf(a), a.since) : 0;
        const fxMove = curOf(a.id) === 'EUR' ? 0 : e - s - flow - gap - opening;
        return { account: a.id, start: r2(s), end: r2(e), flow: r2(flow), gap: r2(gap), gapMeans: GAP[a.type], gaps, opening: r2(opening), exchange: r2(fxMove), off: r2(e - s - flow - gap - opening - fxMove), estimated: balance(a.id, end).estimated, confirmed: balance(a.id, end).confirmed };
      });
      // transfers with only one side inside the month: money on its way, or gone to an account that is not here
      const oneSided = r2(sum(E.filter((e) => e.kind === 'transfer' || e.kind === 'inside'), (e) => sum(e.posts, (p) => p.eur)));
      const t = (f) => r2(sum(rows, f)); const gapT = (g) => r2(sum(rows.filter((r) => r.gapMeans === g), (r) => r.gap));
      const walk = { start: t((r) => r.start), left, lent: r2(0 - lent), gains: gapT('gain'), interest: gapT('interest'), unexplained: gapT('open'), exchange: t((r) => r.exchange), oneSided, opening: t((r) => r.opening), end: t((r) => r.end) };
      const add = r2(walk.start + walk.left + walk.lent + walk.gains + walk.interest + walk.unexplained + walk.exchange + walk.oneSided + walk.opening);
      // balances at its end, the current accounts together too (cash)
      const ends = { cash: r2(sum(rows.filter((r) => byId.get(r.account).type === 'cash'), (r) => r.end)), ...Object.fromEntries(rows.map((r) => [r.account, r.end])) };
      const m = { key, ends, from: R.from, to: R.to, current: key === now, closed: !!closed[key], income, costs, buckets, incomeTotal: inT, costTotal: costT, left, lent, accounts: rows, walk, addsUp: Math.abs(add - walk.end) < 0.05 && rows.every((r) => Math.abs(r.off) < 0.02), late: E.filter((e) => e.late), n: E.length };
      m.todo = todo(m, E); m.canClose = !m.closed && !m.current && !m.todo.length; cache.set(key, m); return m;
    }
    // what an account held on the day before it is first followed here
    const openingOf = (a) => { const l = anchors.get(a.id), d = dayAdd(a.since, -1); return l.length ? (l[0].date <= d ? l[0].amount : r2(l[0].amount - moved(a.id, d, l[0].date))) : 0; };
    // an account since it is first known here: what went in, what it earned, and its return over the last 12 complete months (money paid in counts for half the period)
    function position(id) {
      const l = anchors.get(id); if (!l.length) return null; const start = l[0].amount, paid = r2(moved(id, l[0].date, today)), value = balance(id, today).amount, gain = r2(value - start - paid), base = start + paid;
      const ks = complete.slice(-12), rows = ks.map((k) => month(k).accounts.find((r) => r.account === id)); let last12 = null; if (ks.length === 12 && l[0].date <= range(ks[0]).from) { const b = rows[0].start + sum(rows, (r) => r.flow) / 2; if (b > 0.5) last12 = sum(rows, (r) => r.gap) / b; }
      return { from: l[0].date, start, paid, value, gain, rate: base > 0.5 ? gain / base : null, last12 };
    }
    // days no file covers, unless a later confirmed balance ties, which proves nothing is missing
    function missing(a, m) {
      if (a.source !== 'file' || m.current || (a.closed && a.closed < m.from)) return null; const end = m.to < today ? m.to : today; const from = a.since && a.since > m.from ? a.since : m.from; const out = []; const c = !startDay || m.from > startDay ? checks().find((x) => x.account === a.id) : null, tied = c && c.latest && !c.off ? c.latest.date : '';
      for (let d = from; d <= end; d = dayAdd(d, 1)) { if (covered(a.id, d) || (tied >= d && c.start.date < d)) continue; const next = anchors.get(a.id).find((x) => x.date >= d); if (!(next && next.since && next.since < d && next.gap === 0)) out.push(d); }
      return out.length ? { from: out[0], to: out[out.length - 1], days: out.length } : null;
    }
    // Reconcile, one formula for every account: the starting balance + what moved since = expected, against the latest balance, typed or from a statement
    let checked = null; const checks = () => checked || (checked = accounts.filter((a) => started(a, today) && !(a.closed && startDay && a.closed <= startDay)).map((a) => {
      const l = anchors.get(a.id), at = startDay && (!a.since || a.since <= startDay) && l.length && l[0].date <= startDay ? startDay : l.length ? l[0].date : a.since ? dayAdd(a.since, -1) : keys.length ? dayAdd(range(keys[0]).from, -1) : today; const start = { date: at, amount: balance(a.id, at).amount, closed: at === startDay };
      const latest = l.filter((x) => x.date > at && x.source !== 'closed').concat(ignored.filter((b) => b.account === a.id && b.date > at).map((b) => ({ date: b.date, amount: b.amount, source: 'typed' }))).sort((x, y) => x.date.localeCompare(y.date) || (x.source === 'file') - (y.source === 'file')).pop() || null;
      const to = latest ? latest.date : today, flows = moved(a.id, at, to), expected = r2(start.amount + flows), got = latest && latest.typed != null ? latest.typed : latest ? latest.amount : null, d = latest ? r2(got - expected) : 0; const off = latest && latest.source === 'typed' && GAP[a.type] !== 'gain' && Number.isInteger(got) && Math.abs(d) <= 0.5 ? 0 : d;
      return { account: a.id, means: GAP[a.type], start, to, flows, expected, latest: latest && { date: latest.date, amount: got, source: latest.source }, off, moves: posts.get(a.id).filter((p) => p.day > at && p.day <= to).length };
    }));
    // everything that keeps a month open
    function todo(m, E) {
      const out = []; accounts.forEach((a) => { const x = missing(a, m); if (x) out.push({ kind: 'file-missing', account: a.id, ...x }); });
      // since the last closed month: one check an account. It keeps every month since then open; a finished month also needs a balance after the last movement of each bank or savings account; an account you count by hand never blocks
      if (!startDay || m.from > startDay) checks().forEach((c) => { if (c.means === 'gain') return; if (c.off && (!m.current || monthOf(c.latest.date) === m.key)) out.push({ kind: c.means === 'interest' ? 'interest' : 'gap', account: c.account, date: c.latest.date, since: c.start.date, amount: c.off, expected: c.expected, confirmed: c.latest.amount }); else if (!m.current && !c.off && (c.means === 'interest' || byId.get(c.account).source === 'file') && posts.get(c.account).some((p) => p.day > (c.latest || c.start).date && p.day <= m.to)) out.push({ kind: 'unchecked', account: c.account, date: m.to }); });
      else m.accounts.filter((r) => r.gapMeans !== 'gain').forEach((r) => r.gaps.forEach((g) => out.push({ kind: r.gapMeans === 'interest' ? 'interest' : 'gap', account: r.account, date: g.date, since: g.since, amount: g.gap, expected: g.expected, confirmed: g.amount })));
      E.filter((e) => e.oneSided).forEach((e) => out.push({ kind: 'other-side', account: e.account, other: e.other, id: e.id, date: e.date, amount: r2(e.amount) }));
      E.filter((e) => e.category === 'To classify' && (e.kind === 'income' || e.kind === 'cost')).forEach((e) => out.push({ kind: 'classify', id: e.id, date: e.date, amount: r2(e.amount) }));
      notInFile.filter((t) => monthOf(t.date) === m.key).forEach((t) => out.push({ kind: 'typed-not-in-file', id: t.id, date: t.date, amount: t.amount }));
      return out;
    }
    // ---------- 7. a month against your usual one ----------
    // lines in the shape core.js reads: one per entry, in euros
    // a transfer is named after the account it goes to or comes from, never after another one; bank = the account whose number the bank wrote, when you chose differently
    const nameOf = (e) => { const g = C.catGroup(e.category); if (g === 'save' && e.other && ![e.account, e.other].includes(holder(e.category, {}))) return [e.other, e.account].flatMap((id) => (byId.get(id) || {}).categories || []).find((c) => C.catGroup(c) === 'save') || 'Between my accounts'; return ['own', 'save'].includes(g) ? e.category : 'Between my accounts'; };
    const chosen = (e) => { const x = fix[e.id], t = x && (x.category || x.other) && here.get(e.id), n = t && t.source === 'file' && numberOn(t); return n && n !== e.other ? n : null; };
    const lines = entries.map((e) => { const move = e.kind === 'transfer' || e.kind === 'inside'; const cat = move ? nameOf(e) : e.category; return { id: e.id, date: e.date, month: e.month, late: e.late, amt: r2(e.amount), cat, group: C.catGroup(cat), desc: e.text, det: e.details, acct: e.account, other: e.other, kind: e.kind, part: e.part, oneoff: e.oneoff, typed: e.source === 'typed', bank: chosen(e), direct: e.source === 'typed' && e.kind === 'income' && !!e.account && byId.get(e.account).type !== 'cash' }; }).sort((a, b) => a.date.localeCompare(b.date) || b.amt - a.amt);
    const linesOf = (k) => lines.filter((t) => t.month === k); const main = accounts.find((a) => a.main) || accounts.find((a) => a.source === 'file'); const mainTo = main ? (files.get(main.id) || []).map((f) => f.to).sort().pop() : null;
    // a month is complete when it has ended and the main account's file reaches its end
    const complete = keys.filter((k) => k < now && C.covers(mainTo, range(k).to)); const first = set.firstMonth || complete[0]; const usualN = set.usualMonths || 6; const memo = (f) => { const m = new Map(); return (k) => { if (!m.has(k)) m.set(k, f(k)); return m.get(k); }; };
    const away = memo((k) => C.daysAway(lines, range(k).from, range(k).to, set.away));
    // the stays of a month as the lines show them, before your corrections: [[first day, last day]]
    const stays = (k) => [...C.daysAway(lines, range(k).from, range(k).to)].sort().reduce((l, d) => { const s = l[l.length - 1]; if (s && dayAdd(s[1], 1) === d) s[1] = d; else l.push([d, d]); return l; }, []);
    // a month spent mostly away says nothing about a usual one. past = the months a usual is made of: the last ones at home, or the last ones when too few are
    const mostlyAway = (k) => { const r = range(k); return away(k).size > RULE.awayShare * (C.dayIdx(r.from, r.to) + 1); }, atHome = (l) => { const h = l.filter((k) => !mostlyAway(k)); return h.length >= RULE.usualMin ? h : l; };
    const past = (k) => { const l = complete.filter((x) => x < k && x >= first); return atHome(l.length ? l : complete.filter((x) => x !== k && x >= first)).slice(-usualN); };
    const FLEX = ['everyday', 'lifestyle', 'trips']; const bucket = (c) => C.bucket6Of(c) || 'lifestyle';
    // the lines of a month a usual is made of, for its amounts and its counts alike: no one-off, and no day-to-day purchase made on a day away
    const usualLines = memo((m) => linesOf(m).filter((t) => !t.oneoff && ['income', 'cost'].includes(t.kind) && !(t.kind === 'cost' && t.amt < 0 && away(m).has(t.date) && FLEX.includes(bucket(t.cat)))));
    // the usual month: the median of the last complete ones, without the bonus, one-offs and day-to-day purchases made on days away
    const usual = memo((k) => {
      const ks = past(k); if (!ks.length) return null; const rows = ks.map((m) => { const l = usualLines(m); const o = { cat: {}, pay: 0, other: 0 };
        l.forEach((t) => { if (t.kind === 'cost') o.cat[t.cat] = (o.cat[t.cat] || 0) - t.amt; else if (t.cat === 'Salary') o.pay += t.amt; else if (t.cat !== 'Bonus' && byId.get(t.acct).type === 'cash') o.other += t.amt; }); return o; });
      const med = (f) => r2(C.median(rows.map(f))); const cats = [...new Set(rows.flatMap((r) => Object.keys(r.cat)))].map((c) => ({ cat: c, bucket: bucket(c), amt: med((r) => r.cat[c] || 0) }));
      // a bucket's usual is the median of its months, not the sum of its categories: the difference shows as Other
      // refunds of a trip can outweigh what is left once days away are out: a usual cost is never below zero
      const buckets = C.BUCKET6.map(([id, name]) => ({ id, name, amt: Math.max(0, med((r) => sum(Object.entries(r.cat).filter(([c]) => bucket(c) === id), ([, v]) => v))) })); const pay = med((r) => r.pay), other = med((r) => r.other);
      return { n: ks.length, keys: ks, pay, other, spendable: r2(pay + other), costs: r2(sum(buckets, (b) => b.amt)), buckets, cats };
    });
    // day-to-day spending (Everyday, Lifestyle, Trips) by day, at home and away, against the usual curve
    const daily = memo((k) => {
      const R = range(k), n = C.dayIdx(R.from, R.to) + 1, aw = away(k); const vals = C.flexDays(lines.filter((t) => t.kind === 'cost'), k, R.from, n); const awayIx = new Set(vals.map((_, i) => i).filter((i) => aw.has(dayAdd(R.from, i)))); const home = vals.map((v, i) => (awayIx.has(i) ? 0 : v));
      const old = past(k).filter((x) => x < k).map((m) => { const r = range(m), len = C.dayIdx(r.from, r.to) + 1, a = away(m); const v = C.flexDays(lines.filter((t) => t.kind === 'cost'), m, r.from, len, (t) => t.oneoff || (t.amt < 0 && a.has(t.date))); const d = len - [...a].filter((x) => x >= r.from && x <= r.to).length; return { cum: C.cumul(v), perHome: d > 0 ? sum(v) / d : null }; });
      const U = usual(k), uFlex = U ? sum(U.buckets.filter((b) => FLEX.includes(b.id)), (b) => b.amt) : null; let curve = old.length ? C.medCurve(old.map((p) => p.cum), n) : null; if (curve && uFlex != null) { const end = curve[n - 1]; curve = end > 0 ? curve.map((v) => (v * uFlex) / end) : curve.map((_, i) => (uFlex * (i + 1)) / n); }
      const open = !complete.includes(k), upTo = open ? Math.max(0, Math.min(n - 1, C.dayIdx(R.from, today))) : n - 1; const homeDays = Array.from({ length: upTo + 1 }, (_, i) => i).filter((i) => !awayIx.has(i)).length; const homeSum = sum(home.slice(0, upTo + 1)); const ph = old.map((p) => p.perHome).filter((x) => x != null);
      return { rg: R, n, vals, awayIx, usual: curve, uFlex, cum: C.cumul(home, upTo), upTo, open, homeDays, awayDays: upTo + 1 - homeDays, homeSum, awaySum: sum(vals.slice(0, upTo + 1)) - homeSum, perHome: homeDays ? homeSum / homeDays : null, uPerHome: ph.length ? C.median(ph) : null };
    });
    // steering. Free spending is daily life, Everyday and Lifestyle without one-offs, home or away; trips are followed over the year. A month's budget is a twelfth of the year planned, or where no year is planned the median of the last months less the percentage in Settings
    const LIFE = ['everyday', 'lifestyle'];
    const free = memo((k) => { const r = range(k), vals = C.sumDays(lines.filter((t) => t.kind === 'cost'), k, r.from, C.dayIdx(r.from, r.to) + 1, (t) => !t.oneoff && LIFE.includes(bucket(t.cat))); return { vals, total: r2(sum(vals, (v) => v)) }; });
    const budget = memo((k) => { const ks = complete.filter((x) => x < k && x >= first).slice(-usualN), cut = set.budgetCut == null ? 10 : +set.budgetCut; if (!ks.length) return null; const b = Math.max(0, C.median(ks.map((x) => free(x).total))) * (1 - cut / 100); const y = planOfYear(C.fyOf(k)); return y ? r2(sum(LIFE, (id) => y[id]) / 12) : r2(b); });
    // the plan of a fiscal year by group, as the forecast has it; null for a year without one
    const planOfYear = memo((y) => { const o = Object.fromEntries(C.BUCKET6.map(([id]) => [id, sum(((facts.plan || {}).costs || []).filter((l) => l.bucket === id), (l) => lineAt(l, y))])); return sum(Object.values(o), (v) => v) > 0 ? o : null; });
    const planRow = (name, plan, spent, gone) => ({ name, plan: r2(plan), spent: r2(spent), left: r2(plan - spent), used: plan > 0 ? spent / plan : null, over: spent > plan * (gone == null ? 1 : gone) + 0.5 }), groupName = (id) => C.BUCKET6.find(([b]) => b === id)[1];
    // what is left of a month's budget, group by group
    const planMonth = (k) => { const y = planOfYear(C.fyOf(k)), S = steering(k); return y && { rows: LIFE.map((id) => planRow(groupName(id), y[id] / 12, -sum(linesOf(k).filter((t) => t.kind === 'cost' && !t.oneoff && bucket(t.cat) === id), (t) => t.amt))), total: planRow('Total', S.budget, S.spent) }; };
    // the fiscal year so far, today included, against its whole plan. over = more of it is used than of the year
    const planYear = () => { const y = C.fyOf(now), p = planOfYear(y), ks = keys.filter((k) => C.fyOf(k) === y && k <= now); if (!p || !ks.length) return null; const from = range(`${y - 1}-11`).from, to = range(`${y}-10`).to, gone = (C.dayIdx(from, today) + 1) / (C.dayIdx(from, to) + 1), F = ks.map(figures);
      return { year: y, gone, rows: C.BUCKET6.map(([id, name]) => planRow(name, p[id], sum(F, (f) => f.cost[id] || 0), gone)).filter((r) => r.plan >= 0.5 || Math.abs(r.spent) >= 0.5), total: planRow('Total', sum(Object.values(p), (v) => v), sum(F, (f) => f.cost.total), gone) }; };
    // the month in progress if the budget is kept: the usual pay until the real one arrives; once over the budget, what was really spent. rest = family and one-offs
    const outlook = (k) => { const F = figures(k), U = usual(k), S = steering(k), f = F.cost, pay = U && F.in.pay < U.pay / 2 ? U.pay : F.in.pay, rest = -(f.family || 0) + S.spent - sum(LIFE, (id) => f[id] || 0);
      const o = { in: r2(pay + F.in.bonus + F.in.other + F.in.direct), bills: -bills(k).month, tax: r2(-(f.tax || 0)), trips: r2(-(f.trips || 0)), rest: r2(rest), budget: -Math.max(S.budget, S.spent) }; return { ...o, saved: r2(sum(Object.values(o), (v) => v)) }; };
    // where a month stands on a day: an even pace spends the budget in equal days; the path to the end mixes this month's pace with the even one, trusting this month more as days pass. One big day is not a habit: in the pace it counts for two even days at most
    const steering = (k, on) => { const r = range(k), f = free(k), B = budget(k), n = f.vals.length, day = Math.min(n, Math.max(1, C.dayIdx(r.from, on || today) + 1)), rest = n - day; const vals = f.vals.slice(0, day), spent = r2(sum(vals, (v) => v)); if (B == null) return { from: r.from, n, day, rest, vals, spent, budget: null };
      const w = day / (day + 14), pace = Math.max(0, sum(vals, (v) => Math.min(v, 2 * B / n)) / day), rate = w * pace + (1 - w) * B / n, left = r2(B - spent); return { from: r.from, n, day, rest, vals, spent, budget: B, left, perDay: rest ? Math.max(0, left) / rest : null, ahead: r2(B * day / n - spent), end: r2(left - rate * rest) }; };
    // times and average bill, for groceries and eating out
    const timesOf = (k, f, from) => { const l = (from || linesOf)(k).filter((t) => t.kind === 'cost' && t.amt < 0 && f(t)), v = r2(-sum(l, (t) => t.amt)); return { n: l.length, total: v, avg: l.length ? r2(v / l.length) : 0 }; }, ofCat = (c) => (t) => t.cat === c;
    const usualTimes = (k, f) => { const l = past(k).filter((x) => x < k).map((x) => timesOf(x, f, usualLines)), med = (g) => (l.length ? C.median(l.map(g)) : null); return { n: l.length ? Math.round(med((x) => x.n)) : null, avg: med((x) => x.avg) }; };
    const counts = memo((k) => ({ groceries: timesOf(k, ofCat('Groceries')), eating: timesOf(k, ofCat('Eating out & cafés')) })), usualCounts = memo((k) => ({ groceries: usualTimes(k, ofCat('Groceries')), eating: usualTimes(k, ofCat('Eating out & cafés')) }));
    // ---------- 8. the figures every table and chart reads: one month, or several together ----------
    // one month. direct = income paid straight into savings or an investment; regular = left over without the bonus and that money; assets = where the left over went, current accounts together
    const figures = memo((k) => {
      const m = month(k), L = linesOf(k).filter((t) => t.kind === 'income'), directBy = {}, inCats = Object.fromEntries(C.incomeCats().map((c) => [c, m.income[c] || 0])), assets = {}; L.filter((t) => t.direct).forEach((t) => { directBy[t.acct] = r2((directBy[t.acct] || 0) + t.amt); if (t.cat in inCats) inCats[t.cat] = r2(inCats[t.cat] - t.amt); });
      const direct = r2(sum(Object.values(directBy), (v) => v)), bonus = m.income.Bonus || 0, other = C.otherIncome(inCats), spendable = r2(m.incomeTotal - bonus - direct); m.accounts.forEach((r) => { const id = byId.get(r.account).type === 'cash' ? 'cash' : r.account; assets[id] = r2((assets[id] || 0) + r.flow); }); assets.total = r2(sum(Object.values(assets), (v) => v));
      const d = daily(k), n = counts(k); return { in: { pay: r2(spendable - other), bonus, other, direct, spendable, total: m.incomeTotal }, inCats, cost: { total: m.costTotal, ...Object.fromEntries(m.buckets.map((b) => [b.id, b.total])) }, cats: m.costs, directBy, assets,
        one: { left: m.left, regular: r2(m.left - bonus - direct), lent: m.lent, elsewhere: r2(0 - m.walk.oneSided), oneoff: r2(sum(L.filter((t) => t.oneoff), (t) => t.amt)) },
        habits: { homeSum: d.homeSum, homeDays: d.homeDays, awayDays: d.awayDays, awaySum: d.awaySum, groceryTrips: n.groceries.n, groceryTotal: n.groceries.total, eatingTimes: n.eating.n, eatingTotal: n.eating.total } };
    });
    // months together: their total, or a month on average. A rate, a price a day or an average ticket is always total over total, never an average of averages. Saving rate: one-off income aside
    // months of usual costs the savings accounts could pay, at the end of the last month
    const cushion = (k) => { const U = usual(k); return U && U.costs > 0 ? sum(accounts.filter((a) => a.type === 'savings'), (a) => month(k).ends[a.id] || 0) / U.costs : null; };
    const periods = new Map(); const period = (ks, avg) => {
      const id = ks.join() + (avg ? ' avg' : ''); if (periods.has(id)) return periods.get(id); if (!ks.length) return null; const ms = ks.map(figures), n = avg ? ks.length : 1, add = (g) => { const o = {}; ms.forEach((m) => Object.entries(m[g]).forEach(([f, v]) => { o[f] = (o[f] || 0) + v; })); Object.keys(o).forEach((f) => { o[f] = r2(o[f] / n); }); return o; };
      const p = { ...add('one'), ...Object.fromEntries(['in', 'inCats', 'cost', 'cats', 'directBy', 'assets'].map((g) => [g, add(g)])) }, t = (f) => sum(ms, f), h = (f) => t((m) => m.habits[f]), per = (a, b) => (h(b) > 0 ? h(a) / h(b) : null); const base = t((m) => m.in.total - m.one.oneoff);
      p.metrics = { rate: base > 0 ? t((m) => m.one.left - m.one.oneoff) / base : 0, cushion: cushion(ks[ks.length - 1]), perHome: per('homeSum', 'homeDays'), awayDays: h('awayDays') / n, awaySum: h('awaySum') / n, groceryTrips: h('groceryTrips') / n, groceryAvg: per('groceryTotal', 'groceryTrips'), eatingTimes: h('eatingTimes') / n, eatingAvg: per('eatingTotal', 'eatingTimes') };
      periods.set(id, p); return p;
    };
    // ---------- 9. regular payments ----------
    // direct debits, bank fees, subscriptions and fixed bills of the last 12 months. A payee is the same when its names share a word, so a new label at the bank does not start a new payment. One payee can hold several (three phone lines): each follows its own amount, month after month
    const runsOf = (src) => {
      const payees = [];
      const wordsOf = (t) => { const n = C.merchant(t).toUpperCase(), w = [...new Set(n.split(/[^A-Z]+/).filter((x) => x.length >= 5 && !COMMON.has(x)))]; return w.length ? w : [n]; };
      src.sort((a, b) => a.date.localeCompare(b.date)).forEach((t) => {
        const w = wordsOf(t), hit = payees.filter((p) => p.cat === t.cat && w.some((x) => p.words.has(x))), p = hit[0] || { cat: t.cat, words: new Set(), list: [] }; if (!hit.length) payees.push(p);
        hit.slice(1).forEach((q) => { q.words.forEach((x) => p.words.add(x)); p.list.push(...q.list); payees.splice(payees.indexOf(q), 1); }); w.forEach((x) => p.words.add(x)); p.list.push(t); });
      return payees.flatMap((p) => {
        let runs = []; const end = (r) => r[r.length - 1];
        p.list.sort((a, b) => a.date.localeCompare(b.date)).forEach((t) => { const gap = (r) => Math.abs(end(r).amt - t.amt), near = runs.filter((r) => { const g = days(end(r).date, t.date); return g >= RULE.monthGap[0] && (g <= RULE.monthGap[1] || (g >= RULE.yearGap && !p.list.some((x) => x.date > end(r).date && x.date < t.date))) && gap(r) <= Math.max(1, Math.abs(end(r).amt) * RULE.drift); }).sort((a, b) => gap(a) - gap(b))[0]; if (near) near.push(t); else runs.push([t]); });
        // a new price: one amount stops and another takes over a month later. A single line far from the old price is something else
        const follows = (a, b) => { const g = b[0].date > end(a).date ? days(end(a).date, b[0].date) : 0, q = b[0].amt / end(a).amt; return a !== b && g >= RULE.monthGap[0] && g <= RULE.monthGap[1] && (b.length > 1 || (q >= 0.5 && q <= 2)); };
        for (;;) { const c = runs.flatMap((x) => runs.filter((y) => follows(x, y)).map((y) => [x, y, Math.abs(days(end(x).date, y[0].date) - 30)])).sort((p, q) => p[2] - q[2])[0]; if (!c) break; const [a, b] = c; a.push(...b); runs = runs.filter((x) => x !== b); }
        return runs.filter((r) => r.length > 2 || (r.length === 2 && Math.abs(r[0].amt - r[1].amt) <= Math.max(1, Math.abs(r[1].amt) * 0.1)));
      });
    };
    const isBill = (t) => t.kind === 'cost' && t.amt < 0 && !['tax', 'family'].includes(bucket(t.cat)) && (/PRELEVEMENT|VIR PERM|COTISATION/.test(t.desc) || C.catGroup(t.cat) === 'fixed');
    // ---------- contracts: what each one cost over the last 12 complete months, and what it costs a year at today's price ----------
    // a bill between the old price and the new one is a step, not a one-off
    // one contract = one direct-debit mandate; without one, the payments found above, where a name and a price agree month after month. A price counts once two bills in a row agree: a bill alone is a one-off. Rent is one of them, for the bills to come; the card leaves it out
    let contractsC = null; const contracts = () => { if (contractsC) return contractsC; const ks = complete.slice(-12), since = sameDay(today, -14), L = lines.filter((t) => isBill(t) && t.date >= since && bucket(t.cat) === 'home' && !/\b(FRAIS|COMMISSION)\b/.test(t.desc)), by = new Map(), rest = [];
      L.forEach((t) => { const m = C.mandate(t); if (!m) return rest.push(t); if (!by.has(m)) by.set(m, []); by.get(m).push(t); });
      const near = (a, b) => Math.abs(a - b) <= Math.max(0.5, Math.abs(b) * RULE.near), runs = runsOf(rest).filter((r) => -C.median(r.map((t) => t.amt)) >= 0.5), all = [...by.values(), ...runs], payee = (l) => C.merchant(l[l.length - 1]).toUpperCase().split(/[^A-Z]+/).find((w) => w.length > 2);
      // a bill left alone, about a month after the last one of its company, still belongs to a contract: the one with that price, or the only one, whose price may have changed
      const taken = new Set(all.flat().map((t) => t.id)), wordsIn = (l) => new Set(l.flatMap((t) => C.merchant(t).toUpperCase().split(/[^A-Z]+/).filter((w) => w.length >= 5 && !COMMON.has(w))));
      const same = (a, b) => a[0].cat === b[0].cat && ((!!payee(a) && payee(a) === payee(b)) || [...wordsIn(a)].some((x) => wordsIn(b).has(x)));
      rest.filter((t) => !taken.has(t.id)).sort((a, b) => a.date.localeCompare(b.date)).forEach((t) => { const its = all.filter((l) => same(l, [t])), due = its.filter((l) => { const d = l[l.length - 1].date, g = days(d, t.date); return d < t.date && g >= RULE.monthGap[0] && g <= RULE.monthGap[1]; }), price = due.filter((l) => near(t.amt, l[l.length - 1].amt)), hit = price.length === 1 ? price[0] : its.length === 1 ? due[0] : null; if (hit) { hit.push(t); taken.add(t.id); } });
      // the same company with a new mandate, or back after a break, is the same contract when none of its contracts overlap
      for (let k = 0; k < all.length; k++) { const g = all.filter((l) => same(all[k], l)).sort((a, b) => a[0].date.localeCompare(b[0].date)); if (g.length < 2 || g.some((l, n) => n && g[n - 1][g[n - 1].length - 1].date >= l[0].date)) continue; g.slice(1).forEach((l) => { g[0].push(...l); all.splice(all.indexOf(l), 1); }); k = -1; }
      const items = all.map((l) => { const a = l.map((t) => r2(-t.amt)), n = a.length, ok = a.map((v, i) => (i > 0 && near(v, a[i - 1])) || (i < n - 1 && near(a[i + 1], v))), last = ok.lastIndexOf(true), price = last >= 0 ? a[last] : n > 1 ? a[n - 1] : null;
        const extra = a.map((v, i) => { if (ok[i] || n === 1) return 0; const p = ok.lastIndexOf(true, i), q = ok.indexOf(true, i), b = p >= 0 ? a[p] : q >= 0 ? a[q] : v; return p >= 0 && q >= 0 && (v - a[p]) * (v - a[q]) < 0 ? 0 : r2(v - b); }), gaps = l.slice(1).map((t, i) => { const g = Math.round(days(l[i].date, t.date) / 30.4) - 1; return g > 0 && g < 3 && C.mandate(l[0]) ? g : 0; }), skipped = sum(gaps.filter((_, i) => l[i + 1].date > sameDay(today, -12)), (g) => g);
        const z = l[n - 1], yearly = n > 1 && days(l[n - 2].date, z.date) > 180, step = yearly ? 12 : 1, ago = sameDay(z.date, step), pause = l.some((t, i) => i && gaps[i - 1] && sameDay(l[i - 1].date, 12).slice(0, 7) === z.date.slice(0, 7)), due = pause ? sameDay(z.date, 2) : ago, closing = n > 3 && !ok[n - 1] && !ok[n - 2] && a[n - 1] < price / 2, ended = closing || (!!mainTo && dayAdd(due, RULE.grace) <= mainTo), times = yearly ? 1 : 12 - Math.min(11, skipped);
        const inYear = l.map((t, i) => [t, i]).filter(([t]) => ks.includes(t.month)), paid = r2(sum(inYear, ([, i]) => a[i])), oneoff = r2(sum(inYear, ([, i]) => Math.max(0, extra[i]))), year = ended ? 0 : price == null ? null : r2(price * times), isNew = !ended && l[0].date > sameDay(today, -RULE.newFor);
        const tag = ended ? 'ended' : isNew ? 'new' : ''; const before = price == null ? -1 : a.map((v, i) => ok[i] && !near(v, price) && l[i].date > sameDay(today, -12)).lastIndexOf(true), peak = extra.reduce((m, v, i) => (ks.includes(l[i].month) && v > (m < 0 ? 0 : extra[m]) ? i : m), -1); return { lower: price != null && !ok[n - 1] && a[n - 1] < price ? a[n - 1] : null, was: before >= 0 ? a[before] : null, first: a[0], peak: peak >= 0 && extra[peak] >= RULE.oneOff ? { amount: extra[peak], month: l[peak].month } : null, name: l.slice(-4).map(C.merchant).sort((x, y) => x.length - y.length)[0], cat: z.cat, ref: ((m) => (m ? `${m[1]}…${m[2]}` : ''))(l.map((t) => /\b(0\d)x+(\d{2,4})\b/.exec(`${t.desc} ${(t.det || []).join(' ')}`)).find(Boolean)), lines: l, price, times, paid, oneoff, year, tag, last: z, next: ended ? null : due, extra, bills: n }; }).filter((x) => x.paid > 0 || !x.last || x.year);
      const mine = items.filter((x) => x.cat !== 'Rent'), live = mine.filter((x) => x.tag !== 'ended').sort((a, b) => (b.price || 0) - (a.price || 0)), ended = mine.filter((x) => x.tag === 'ended').sort((a, b) => b.last.date.localeCompare(a.last.date)), month = (l) => r2(sum(l, (x) => (x.price || 0) / (x.times === 1 ? 12 : 1)));
      return (contractsC = { items, live, ended, month: month(live), stopped: month(ended), year: r2(sum(live, (x) => x.year || 0)), unknown: live.filter((x) => x.year == null).length }); };
    // support paid to parents in a calendar year, against its ceiling, and the tax it saves at a marginal rate
    const support = (year, rate) => { const paid = r2(-sum(entries.filter((x) => x.kind === 'cost' && x.category === 'Support for parents' && x.date.slice(0, 4) === String(year) && x.amount < 0), (x) => x.amount)), cap = +set.parentsLimit || 0; return { paid, cap, room: cap ? Math.max(0, cap - paid) : null, saved: r2((cap ? Math.min(paid, cap) : paid) * (rate || 0)) }; };
    // ---------- daily spending: each category of Everyday and Lifestyle against its usual, and the reason ----------
    // the reason is what moved most in the direction of the change: how many times, or how much each time. None for a small change
    const reason = (a, u, diff) => { if (!a.n || !u.n || Math.abs(diff) < RULE.minDiff || (a.n <= 1 && u.n <= 1)) return null; // one payment against one: nothing moved it but its price
      const s = Math.sign(diff), t = s * (a.n / u.n - 1), p = s * (a.avg / u.avg - 1); return Math.max(t, p) < RULE.minMove ? null : t >= p ? { kind: 'times', now: a.n, was: u.n } : { kind: 'each', now: a.avg, was: u.avg }; };
    const isDaily = (c) => ['everyday', 'lifestyle'].includes(bucket(c)) && C.catGroup(c) !== 'fixed', small = +set.smallUnder || RULE.small, isSmall = (t) => t.amt > -small && isDaily(t.cat);
    // spending(k) is the daily categories, spending(k, group) those of one group of the statement, where nothing is left out: other = what the categories do not explain
    const groupOf = (c) => C.bucket6Of(c) || 'lifestyle';
    const spendingOf = (k, group) => { const U = usual(k), F = figures(k), ks = past(k).filter((x) => x < k), uOf = (cat) => (U ? (U.cats.find((c) => c.cat === cat) || { amt: 0 }).amt : null), names = [...new Set(Object.keys(F.cats).concat(U ? U.cats.map((c) => c.cat) : []))].filter((c) => (group ? groupOf(c) === group : isDaily(c)));
      // a daily category bought in none of the last two months of the usual is over: it shows only when something is spent
      const shown = (x) => (group ? Math.abs(x.amount) >= 0.5 || Math.abs(x.usual || 0) >= 0.5 : x.amount >= RULE.minRow || (x.usual >= RULE.minRow && ks.slice(-2).some((m) => timesOf(m, ofCat(x.cat)).n)));
      const rows = names.map((cat) => ({ cat, amount: F.cats[cat] || 0, usual: uOf(cat) })).filter(shown).map((x) => ({ ...x, why: x.usual == null || !isDaily(x.cat) ? null : reason(timesOf(k, ofCat(x.cat)), usualTimes(k, ofCat(x.cat)), x.amount - x.usual) })).sort((a, b) => Math.max(b.amount, b.usual || 0) - Math.max(a.amount, a.usual || 0));
      const ub = U && group ? (U.buckets.find((b) => b.id === group) || { amt: 0 }).amt : null, other = group ? { amount: F.cost[group] - sum(rows, (x) => x.amount), usual: U ? ub - sum(rows, (x) => x.usual || 0) : null } : null;
      return { rows, other, open: !complete.includes(k), awayDays: daily(k).awayDays, away: mostlyAway(k) }; };
    const spendingC = memo((id) => spendingOf(...id.split('/'))), spending = (k, group) => spendingC(group ? k + '/' + group : k);
    // the days of a month for one category, or for one group
    const daysOf = (k, { cat, group }) => { const r = range(k); return C.sumDays(lines.filter((t) => t.kind === 'cost'), k, r.from, C.dayIdx(r.from, r.to) + 1, (t) => (cat ? t.cat === cat : groupOf(t.cat) === group)); };
    // the largest habits month by month, and the small purchases: the last three months at home on average, against the usual month before them (the median, so one odd month does not count). A month spent mostly away is shown but not compared
    const habits = (ks) => { const home = ks.filter((k) => !mostlyAway(k)), rec = home.slice(-RULE.recent), old = home.slice(0, -RULE.recent); if (rec.length < RULE.recent || old.length < RULE.usualMin) return []; const avg = (l) => sum(l, (v) => v) / l.length, of = (l, f, how) => { const x = l.map((k) => timesOf(k, f, usualLines)); return { n: Math.round(how(x.map((m) => m.n))), avg: how(x.map((m) => m.avg)), month: r2(how(x.map((m) => m.total))) }; };
      const cats = [...new Set(rec.flatMap((k) => Object.keys(figures(k).cats)))].filter(isDaily).map((c) => [c, of(rec, ofCat(c), avg).month]).sort((a, b) => b[1] - a[1]).slice(0, RULE.top);
      return cats.map(([c]) => [c, ofCat(c)]).concat([[null, isSmall]]).map(([cat, f]) => { const a = of(rec, f, avg), u = of(old, f, C.median); return { cat, under: cat ? null : small, months: ks.map((k) => ({ k, amount: timesOf(k, f, usualLines).total, away: mostlyAway(k), recent: rec.includes(k) })), now: a.month, was: u.month, change: u.month && Math.abs(a.month / u.month - 1) >= RULE.same ? a.month / u.month - 1 : null, why: reason(a, u, a.month - u.month) || { kind: 'times', now: a.n, was: u.n } }; }); };
    // the bills of Home and bills still to come in a month: each regular payment of the last complete month, on its day, unless a line of this month pays it. late = its day has passed on the main file. rest = what a usual month of bills has beyond them
    const bills = memo((k) => {
      const before = complete.filter((x) => x < k).pop(), R = range(k), got = new Set(), U = usual(k), home = U ? U.buckets.find((b) => b.id === 'home').amt : 0; const on = (d) => { const x = [R.from.slice(0, 7), R.to.slice(0, 7)].map((ym) => sameDay(ym + '-' + d.slice(8), 0)); return x[0] >= R.from ? x[0] : x[1]; };
      const due = contracts().items.filter((x) => { const paid = x.lines.filter((t) => t.month === k); paid.forEach((t) => got.add(t.id)); return !paid.length && x.price != null && x.tag !== 'ended' && x.next <= R.to; }).map((x) => ({ name: x.name, cat: x.cat, amt: x.price, d: x.last.date }));
      const items = due.map((x) => ({ name: x.name, cat: x.cat, amt: x.amt, date: on(x.d), late: !!mainTo && on(x.d) <= mainTo })).filter((x) => x.date >= today || x.late).sort((a, b) => a.date.localeCompare(b.date) || b.amt - a.amt);
      const known = r2(sum(items, (x) => x.amt)), total = r2(Math.max(known, home - month(k).buckets.find((b) => b.id === 'home').total, 0)); const paid = r2(figures(k).cost.home || 0); return { items, total, rest: r2(total - known), paid, month: r2(paid + total) };
    });
    // the lowest the current accounts with a bank file get before the next pay: the bills on their day, the budget left day by day, and no transfer. A pay whose day has passed since the last file counts as received
    const lowestCash = memo((k) => {
      const pays = lines.filter((t) => t.cat === 'Salary').map((t) => t.date).sort().slice(-6), S = steering(k), U = usual(k); if (!pays.length || S.budget == null) return null;
      const payDay = Math.round(C.median(pays.map((d) => +d.slice(8)))), on = (n) => sameDay(`${pays[pays.length - 1].slice(0, 7)}-${String(payDay).padStart(2, '0')}`, n); const list = accounts.filter((a) => a.type === 'cash' && a.source === 'file').map((a) => ({ id: a.id, amount: value(a.id, today) })); let n = 1, v = sum(list, (x) => x.amount);
      if (on(1) <= today) { if (U) v += U.pay; while (on(n) <= today) n++; }
      const B = bills(k), end = range(k).to, out = B.items.map((x) => ({ date: x.date > today ? x.date : today, amt: x.amt })).concat({ date: end, amt: B.rest }); let low = { date: today, amount: r2(v) }, below = null, spend = 0; const pay = r2(v - sum(list, (x) => x.amount));
      for (let d = today; d < on(n); d = dayAdd(d, 1)) { if (d > today) { const x = d <= end ? S.perDay || 0 : S.budget / S.n; v -= x; spend += x; } v -= sum(out.filter((x) => x.date === d), (x) => x.amt); if (v < low.amount - CENT) low = { date: d, amount: r2(v) }; if (!below && v < -CENT) below = d; } return { ...low, accounts: list, pay, bills: B.total, spend: r2(spend), below };
    });
    // the pace of the last 12 complete months: what net worth gained, whatever moved it, and where it leads on a day
    const pace = (day) => { const l = complete.slice(-12); if (l.length < 12) return null; const a = month(l[0]).walk.start, from = range(l[11]).to, start = month(l[11]).walk.end, year = r2(start - a); return { from, start, year, at: r2(start + year * days(from, day) / 365.25) }; };
    // the day net worth reaches an amount at that pace; null when it never does
    const paceTo = (amount) => { const p = pace(today); return p && p.year > 0 ? dayAdd(p.from, Math.max(0, Math.round((amount - p.start) / p.year * 365.25))) : null; };
    // some accounts together at the end of some months (today for the open one): what they are worth, what you paid in, the gain. Before an account is known, all of it counts as paid in
    const invested = (ids, ks) => ks.map((k) => { const end = range(k).to < today ? range(k).to : today, paidOf = (id) => { const p = position(id); return p && end >= p.from ? p.start + moved(id, p.from, end) : value(id, end); }, v = r2(sum(ids, (id) => value(id, end))), paid = r2(sum(ids, paidOf)); return { k, value: v, paid, gain: r2(v - paid), rate: paid > 0.5 ? (v - paid) / paid : null }; });
    // one savings account on a day: the room left under its limit, and what it earns in a year at its return
    const savings = (id, day) => { const a = byId.get(id), v = value(id, day), p = position(id), used = a.limitOn === 'deposits' && p ? p.start + p.paid : v; return { room: a.limit ? r2(Math.max(0, a.limit - used)) : null, rate: a.return || 0, year: r2(v * (a.return || 0)) }; };
    // some accounts together over some months, in euros: each day's balance, and month by month what went in and out, the average and the lowest
    const overTime = (ids, ks) => { const from = range(ks[0]).from, l = []; for (let d = from; d <= today; d = dayAdd(d, 1)) l.push({ date: d, amount: r2(sum(ids, (id) => value(id, d))) }); const pick = (x, f) => x.reduce((m, y) => (f(y.amount, m.amount) ? y : m), x[0]), low = (x) => pick(x, (a, b) => a < b);
      const byMonth = ks.map((k) => { const P = ids.flatMap((id) => posts.get(id)).filter((p) => p.month === k), D = l.filter((x) => monthOf(x.date) === k), inn = r2(sum(P.filter((p) => p.eur > 0), (p) => p.eur)), out = r2(sum(P.filter((p) => p.eur < 0), (p) => p.eur)); return { k, in: inn, out, net: r2(inn + out), mean: D.length ? r2(sum(D, (x) => x.amount) / D.length) : 0, low: D.length ? low(D).amount : 0, end: r2(sum(ids, (id) => value(id, range(k).to < today ? range(k).to : today))) }; });
      return { days: l, months: byMonth, in: r2(sum(byMonth, (m) => m.in)), out: r2(sum(byMonth, (m) => m.out)), mean: r2(sum(l, (x) => x.amount) / l.length), high: pick(l, (a, b) => a > b), low: low(l), below: l.filter((x) => x.amount < -CENT).length }; };
    // what to remember when you close a month
    const freeze = (k) => { const o = {}; const put = (id, c, x) => { const t = here.get(id); if (t) o[id] = { c, a: t.account || t.from || t.to, d: t.date, v: t.amount, ...x }; }; const l = entries.filter((e) => e.month === k && e.part !== 'fee'); const parts = group(l.filter((e) => e.part), (e) => e.id);
      l.forEach((e) => { if (e.part) { if (!(e.id in o)) put(e.id, 'Bonus', { split: parts.get(e.id).map((p) => ({ category: p.category, amount: p.amount })) }); } else { put(e.id, e.swap ? 'Between my accounts' : e.category, {}); if (e.swap) put(e.swap, 'Between my accounts', {}); } }); return o; };
    const owed = loans.map((l) => { const x = entries.filter((e) => e.kind === 'loan' && e.category === l.category && e.date > l.asOf); return { id: l.id, name: l.name, category: l.category, base: l.base, asOf: l.asOf, sent: r2(-sum(x.filter((e) => e.amount < 0), (e) => e.amount)), back: r2(sum(x.filter((e) => e.amount > 0), (e) => e.amount)), owed: r2(l.base - sum(x, (e) => e.amount)) }; });
    return { today, stays, planYear, planMonth, outlook, daysOf, support, small, isSmall, keys, now, accounts, entries, month, balance, value, netWorth, position, anchors: (id) => anchors.get(id), checks, closing: (k) => Object.fromEntries(accounts.filter((a) => started(a, range(k).to)).map((a) => [a.id, balance(a.id, range(k).to).amount])), posts: (id) => posts.get(id), loans: owed, replaced, notInFile, problems, rate, range, lines, complete, mainTo, first, away, usual, daily, counts, usualCounts, figures, period, free: (k) => free(k).total, budget, steering, contracts, spending, habits, bills, lowestCash, pace, paceTo, invested, savings, overTime, freeze };
  }

  // ---------- the forecast: one expected path, a year at a time ----------
  // plan = { income: [{ id, name, amount, from, growth, account }], costs: [{ bucket, amount, from, growth }], order: [...] }; amounts are a year, growth starts the year after from.
  // o = { accounts, start: { id: euros }, firstYear, part (what is left of the year before it, 0 to 1), rest: { income: { id: euros }, costs: { bucket: euros } }, years }
  const CASH = 'cash'; const yearOf = (d) => +String(d).slice(0, 4);
  const lineAt = (l, y) => { const f = yearOf(l.from || 0) || 0; return l.on === false || (f && y < f) ? 0 : (+l.amount || 0) * Math.pow(1 + (+l.growth || 0), f ? y - f : 0); };
  function forecast(plan, o) {
    const A = new Map(o.accounts.map((a) => [a.id, a])); const row = (id) => (A.has(id) && A.get(id).type !== 'cash' && A.get(id).type !== 'deposit' ? id : CASH); const keys = [CASH, ...o.accounts.filter((a) => a.type !== 'cash').map((a) => a.id)];
    const zero = () => Object.fromEntries(keys.map((k) => [k, 0])); const tot = (x) => sum(Object.values(x), (v) => v); const b = zero(); o.accounts.forEach((a) => { b[a.type === 'cash' ? CASH : a.id] += +(o.start || {})[a.id] || 0; }); const paid = { ...b };
    const room = (id) => { const a = A.get(id); return a && a.limit ? Math.max(0, a.limit - (a.limitOn === 'deposits' ? paid[id] : b[id])) : Infinity; };
    const lines = plan.income.concat(plan.costs).filter((l) => l.on !== false && +l.amount), y1 = o.firstYear, part = o.part || 0; const early = lines.length && !lines.some((l) => !l.from || yearOf(l.from) <= y1 - 1);
    const P = part > 0.005 ? [{ year: y1 - 1, f: part, use: early ? y1 : y1 - 1 }] : []; for (let i = 0; i < (o.years || 5); i++) P.push({ year: y1 + i, f: 1, use: y1 + i });
    return P.map(({ year, f, use }, i) => {
      const start = { ...b }, into = zero(), direct = zero(), income = {}, lines = {}, costs = {}, placed = {}; const put = (k, v) => { b[k] += v; into[k] += v; paid[k] += v; }; const R = i === 0 && f < 1 && o.rest ? o.rest : {};
      plan.income.forEach((l) => { const v = R.income && l.id in R.income ? R.income[l.id] : lineAt(l, use) * f; if (!v) return; const n = l.name || 'Income'; income[n] = (income[n] || 0) + v; lines[l.id] = v; if (l.account && row(l.account) !== CASH) direct[l.account] += v; });
      plan.costs.forEach((l) => { if (!(R.costs && l.bucket in R.costs)) costs[l.bucket] = (costs[l.bucket] || 0) + lineAt(l, use) * f; }); Object.assign(costs, R.costs || {});
      const left = tot(income) - tot(costs); let free = left; keys.forEach((k) => { if (direct[k]) { put(k, direct[k]); free -= direct[k]; } }); let short = 0;
      plan.order.filter((r) => r.on !== false && !(r.from && use < yearOf(r.from)) && !(r.to && use > yearOf(r.to))).forEach((r) => {
        const amt = Math.max(0, +r.amount || 0); if (r.rule === 'keep') { const d = b[CASH] - amt; free += d; into[CASH] -= d; b[CASH] = amt; return; }
        const id = r.account; if (!A.has(id) || row(id) === CASH) return;
        if (r.rule === 'out') { const v = f < 1 ? 0 : Math.min(amt, Math.max(0, b[id])); if (v > 0) { put(id, -v); free += v; placed[r.id] = -v; } return; }
        if (r.rule === 'cap' && !A.get(id).limit) return; const yearly = r.rule === 'fixed' ? amt * 12 * f : r.rule === 'year' ? amt * f : null; if (free <= 0) { short += yearly || 0; return; }
        const want = yearly != null ? yearly : r.rule === 'target' ? Math.max(0, amt - b[id]) : r.rule === 'share' ? free * Math.min(1, amt) : free; const v = Math.min(want, free, room(id)); if (yearly != null && want > v + 0.5) short += want - v; if (v > 0) { put(id, v); free -= v; placed[r.id] = v; }
      });
      // a shortfall is taken from cash, then savings, then investments you can sell
      if (free >= 0) put(CASH, free); else { [CASH, ...o.accounts.filter((a) => a.type === 'savings').map((a) => a.id), ...o.accounts.filter((a) => a.type === 'invested').sort((x, y) => (x.limit ? 1 : 0) - (y.limit ? 1 : 0)).map((a) => a.id)].forEach((k) => { const t = Math.min(-free, Math.max(0, b[k])); if (t > 0) { put(k, -t); free += t; } }); if (free < 0) put(CASH, free); }
      const gain = zero(); keys.forEach((k) => { if (k === CASH) return; const r = Math.pow(1 + (+A.get(k).return || 0), f) - 1; gain[k] = start[k] * r + into[k] * r / 2; b[k] += gain[k]; });
      return { year, part: f, income, lines, incomeTotal: tot(income), costs, costTotal: tot(costs), left, into, placed, short, gain, start, startTotal: tot(start), end: { ...b }, endTotal: tot(b) };
    });
  }
  // real money in on the lines of the plan: pay and bonus on theirs, money paid straight into an account on the line that goes there
  function incomeLines(p, lines) {
    const o = { pay: p.in.pay, bonus: p.in.bonus, other: p.in.other }; Object.entries(p.directBy).forEach(([a, v]) => { const l = lines.find((x) => x.account === a), k = l ? l.id : 'into:' + a; o[k] = (o[k] || 0) + v; }); return o;
  }
  // a year in the shape of a period, so that tables and charts read real and planned years the same way: y = what is planned (or null), p = the months already real (or null)
  function yearOfPlan(y, p, lines) {
    const add = (a, b) => { const o = { ...a }; Object.entries(b || {}).forEach(([k, v]) => { o[k] = (o[k] || 0) + v; }); return o; }; const ln = add(y ? y.lines : {}, p ? incomeLines(p, lines) : {}), total = (y ? y.incomeTotal : 0) + (p ? p.in.total : 0), direct = sum(Object.keys(ln).filter((k) => k.startsWith('into:') || (lines.find((l) => l.id === k) || {}).account), (k) => ln[k]);
    return { lines: ln, in: { pay: ln.pay || 0, bonus: ln.bonus || 0, other: total - (ln.pay || 0) - (ln.bonus || 0) - direct, direct, total }, cost: add(y ? { ...y.costs, total: y.costTotal } : {}, p && p.cost), left: (y ? y.left : 0) + (p ? p.left : 0), assets: add(y ? y.into : {}, p && p.assets), lent: p ? p.lent : 0, elsewhere: p ? p.elsewhere : 0 };
  }
  // what the savings order sets for some accounts: a fixed amount a month, and what the current accounts keep
  const planOf = (plan, ids) => { const on = (plan.order || []).filter((r) => r.on !== false), keep = on.find((r) => r.rule === 'keep'); return { month: sum(on.filter((r) => r.rule === 'fixed' && ids.includes(r.account)), (r) => +r.amount || 0), keep: keep ? Math.max(0, +keep.amount || 0) : 0 }; };
  // the years of a forecast for some of its rows: the balance, the gain since the start (after the gain already made), and what is paid in
  const investedPlan = (years, rows, made) => { let g = made || 0; return years.map((y) => { const v = sum(rows, (r) => y.end[r] || 0); g += sum(rows, (r) => y.gain[r] || 0); return { year: y.year, value: v, paid: v - g, gain: g }; }); };
  // a balance in two: what is kept, and what is above it
  const keptOf = (v, keep) => ({ kept: Math.max(0, Math.min(v, keep)), extra: Math.max(0, v - keep) });

  const Engine = { facts, build, forecast, lineAt, incomeLines, yearOfPlan, planOf, investedPlan, keptOf, GAP };
  if (typeof module !== 'undefined' && module.exports) module.exports = Engine; else root.Engine = Engine;
})(typeof window !== 'undefined' ? window : globalThis);
