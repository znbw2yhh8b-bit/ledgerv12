'use strict';
  // ---------- the engine's results in the shape the pages use. No page adds up a balance, a month or a year by itself ----------
  let bookC = null; const resetBook = () => { bookC = null; };
  const book = () => bookC || (bookC = Engine.build(Engine.facts(S), todayISO()));

  // ---------- accounts: what one is follows from its type and its bank files, never from its name ----------
  const TYPES = [['cash', 'Current accounts'], ['savings', 'Savings'], ['invested', 'Investments'], ['locked', 'Locked'], ['deposit', 'Deposit']];
  const acc = (id) => S.accounts.find((a) => a.id === id) || { id, name: id || '' };
  const accName = (id) => acc(id).name;
  const hasFile = (id) => Object.values(S.files).some((f) => f.account === id);
  const byType = () => TYPES.flatMap(([t]) => S.accounts.filter((a) => a.type === t));
  // the rows of every wealth table: your current accounts together, then each other account; and the four groups they belong to
  const GRP = [['cur', 'Current accounts', 'var(--s5)', ['cash']], ['sav', 'Savings', 'var(--t2)', ['savings']], ['inv', 'Investments', 'var(--s2)', ['invested']], ['lock', 'Locked', 'var(--n3)', ['locked', 'deposit']]];
  const grpOf = (a) => GRP.find((g) => g[3].includes(a.type))[0];
  const assetRows = () => [['cash', 'Current accounts', 'cur']].concat(byType().filter((a) => a.type !== 'cash').map((a) => [a.id, a.name, grpOf(a)]));
  const rowOf = (a) => (a.type === 'cash' ? 'cash' : a.id);
  // balances at the end of a month ('2026-12') or of a forecast year ('y2027'): by account, the current accounts together (cash), and the total
  const worthOf = (k) => { if (k[0] === 'y') { const y = fcYear(k); return { ...y.end, total: y.endTotal }; } const m = book().month(k); return { ...m.ends, total: m.walk.end }; };
  // a month is estimated when balances worked back from a later one make up more than 1% of it; a deposit does not move
  const worthEst = (k) => { if (k[0] === 'y') return false; const m = book().month(k), est = C.sum(m.accounts.filter((r) => r.estimated && acc(r.account).type !== 'deposit'), (r) => Math.abs(r.end)); return est >= 0.5 && est > Math.abs(m.walk.end) / 100; };
  const groupSums = (b) => { const o = {}; assetRows().forEach(([k, , g]) => { o[g] = (o[g] || 0) + (+b[k] || 0); }); return o; };

  // ---------- currencies: units of the currency for one euro, from the rates you type and your own transfers ----------
  const isUsd = (a) => !!a && a.currency === 'USD';
  const usdTxt = (v) => (v < 0 ? '(' : '') + frNum(Math.abs(+v || 0), 2) + '\u00a0$' + (v < 0 ? ')' : '');
  const money = (a, v) => (isUsd(a) ? usdTxt(v) : usdTxt(v).replace('$', '€')); // to compare with the bank: always with cents
  const rateOn = (d) => book().rate('USD', d || todayISO());
  function saveRate(rate, date) { S.settings.rates = (S.settings.rates || []).filter((x) => !(x.currency === 'USD' && x.date === date)).concat({ currency: 'USD', date, rate }); resetBook(); save(); }
  // a balance you confirm; the same day replaces the earlier one
  function setBalance(account, date, amount) { S.balances = S.balances.filter((b) => !(b.account === account && b.date === date)).concat({ account, date, amount }); }

  // ---------- categories: income, one of the six cost groups, a loan, or a move between your accounts ----------
  const catBucket = (c) => ({ loan: 'loan', in: 'income', own: 'moves', save: 'moves' })[C.catGroup(c)] || C.bucket6Of(c);
  const CAT_GROUPS = [['income', 'Money in'], ...C.BUCKET6, ['loan', 'Loans'], ['moves', 'Transfers and savings']]; const BL = Object.fromEntries(CAT_GROUPS);
  const canFlag = (t) => (t.kind === 'cost' || t.kind === 'income') && !['Salary', 'Bonus'].includes(t.cat);
  // your choice for one bank line: { category, oneoff, split, other, amountIn, fee, notHere }; an empty value takes the choice away. Returns its undo
  function setLine(id, x) {
    const old = S.corrections[id], next = { ...(old || {}), ...x }; Object.keys(next).forEach((k) => { if (next[k] == null || next[k] === false) delete next[k]; }); if (Object.keys(next).length) S.corrections[id] = next; else delete S.corrections[id];
    save(); changed(); return () => { if (old) S.corrections[id] = old; else delete S.corrections[id]; save(); changed(); };
  }

  // ---------- lines and months ----------
  // income typed straight into savings or an investment is kept apart in the lists; the month counts it
  const bookLines = (all) => book().lines.filter((t) => all || !t.direct);
  // what a line is called: the other account of a transfer, or the shop or person
  const lineName = (t) => (t.kind === 'transfer' && t.other && t.other !== t.acct ? `${t.amt < 0 ? 'To' : 'From'} ${accName(t.other)}` : t.desc ? C.titleCase(C.merchant(t)) : t.kind === 'transfer' ? 'Transfer' : t.cat);
  // the company of a contract: as the bank writes it when it uses small letters, its short names in capitals
  const payeeName = (s) => { const t = s.split(' - ')[0].replace(/[*]/g, '').replace(/\.(com|fr|net)\b.*/i, ''); return /[a-z]/.test(t) ? t : t.split(' ').map((w) => (w.length < 4 ? w : C.titleCase(w))).join(' '); };
  // why a habit moved, in one short line, on Month and on Over time. word = Usual or Before
  const whyTxt = (w, word) => { return !w ? '' : w.kind === 'times' ? `${w.now} time${w.now === 1 ? '' : 's'}, ${word} ${w.was}` : `${eur(w.now)} each, ${word} ${eur(w.was)}`; };
  const usualOf = (k) => book().usual(k), dayInfo = (k) => book().daily(k);
  // the figures of one month: money in, costs by group and category, left over, where it went, and the metrics
  const pl = (k) => book().period([k]);

  // ---------- closing a month: it is locked, and remembers its lines ----------
  const isClosed = (k) => !!(S.settings.closed || {})[k];
  const lastMonth = () => C.addMonths(book().now, -1);
  function lockMonth(k) { S.settings.closed = { ...(S.settings.closed || {}), [k]: { at: new Date().toISOString(), lines: book().freeze(k), balances: book().closing(k) } }; save(); changed(); }
  function reopenMonth(k) { const c = S.settings.closed[k]; delete S.settings.closed[k]; save(); changed(); toast(`${ML(k, true)} is open again`, () => { S.settings.closed[k] = c; save(); changed(); }); }

  // ---------- the forecast: from the last closed month, the rest of its fiscal year (Nov to Oct), then five full years ----------
  const FC_YEARS = 5, fcPlace = (k) => { const m = +k.slice(5, 7); return m >= 11 ? m - 10 : m + 2; }; // Nov = 1 ... Oct = 12
  const fcStartKey = () => { const B = book(); return B.keys.filter((k) => k < B.now && isClosed(k)).pop() || B.complete[B.complete.length - 1] || C.addMonths(B.now, -1); };
  const fcPart = () => (12 - fcPlace(fcStartKey())) / 12, fcY1 = () => fyOf(fcStartKey()) + 1, fcYStart = () => (fcPart() > 0 ? fcY1() - 1 : fcY1());
  function fcRun() {
    if (D.fc) return D.fc; const P = S.plan, B = book(), start = fcStartKey(), part = fcPart(), y0 = fcY1() - 1; const done = part > 0 ? B.complete.filter((k) => fyOf(k) === y0 && k <= start) : [];
    // the rest of the part year: each line's year less what its closed months already show, never below zero, so a bonus already paid is not planned again
    let rest = null; if (done.length) {
      const act = B.period(done), left = (yr, got) => Math.max(0, yr - got), on = P.income.filter((l) => l.on !== false), real = Engine.incomeLines(act, on); rest = { income: {}, costs: {} };
      on.forEach((l) => { const yr = Engine.lineAt(l, y0), got = real[l.id] || 0; if (['pay', 'bonus'].includes(l.id) || (got && on.filter((x) => x.account === l.account).length === 1)) rest.income[l.id] = left(yr, got); });
      C.BUCKET6.forEach(([b]) => { const yr = C.sum(P.costs.filter((l) => l.bucket === b), (l) => Engine.lineAt(l, y0)), got = act.cost[b] || 0; if (yr || got) rest.costs[b] = left(yr, got); });
    }
    const from = Object.fromEntries(B.month(start).accounts.map((r) => [r.account, r.end])); let t = 0;
    const years = Engine.forecast(P, { accounts: B.accounts, start: from, firstYear: fcY1(), part, rest, years: FC_YEARS }).map((y) => { const est = y.part < 1, n = fcPlace(start); t += y.part; return { ...y, code: yearCode(y.year, est ? 'E' : 'F'), sub: est ? `${n}A + ${12 - n}F` : '', done: est ? done : [], fig: Engine.yearOfPlan(y, est && done.length ? B.period(done) : null, P.income.filter((l) => l.on !== false)), real: y.endTotal / Math.pow(1 + (+P.inflation || 0), t) }; });
    return (D.fc = { startKey: start, part, years, start: years[0].start, startTotal: years[0].startTotal });
  }
  const fcYear = (k) => fcRun().years.find((y) => 'y' + y.year === k);
  // where each goal stands, and the day it is reached on the expected path (a straight line between year ends)
  function goalStatus() {
    const B = book(), f = fcRun();
    return S.plan.goals.map((g) => { const now = g.accounts ? C.sum(g.accounts, (id) => (acc(id).type ? B.value(id, D.today) : 0)) : D.nw, target = +g.target || 0; let date = null;
      if (now >= target) date = D.today; else { let pv = now, pt = Date.parse(D.today); for (const y of f.years) { const v = g.accounts ? C.sum([...new Set(g.accounts.map((id) => rowOf(acc(id))))], (r) => y.end[r] || 0) : y.endTotal, t = Date.parse(B.range(y.year + '-10').to); if (t > pt && v >= target) { date = isoD(new Date(pt + (v > pv ? (target - pv) / (v - pv) : 1) * (t - pt))); break; } pv = v; pt = Math.max(pt, t); } }
      return { ...g, target, now, date, reached: now >= target }; });
  }
  // a first plan from your usual month, for you to correct
  function planFromUsual() {
    const U = usualOf(book().now); if (!U) return; const from = fcYStart(), g = +S.plan.inflation || 0; S.plan.income = [['pay', 'Net pay', U.pay], ['other', 'Other income', U.other]].filter(([, , v]) => v > 0).map(([id, name, v]) => ({ id, name, amount: Math.round(v * 12), from, growth: g }));
    S.plan.costs = U.buckets.filter((b) => b.amt > 0).map((b) => ({ id: 'c' + b.id, bucket: b.id, amount: Math.round(b.amt * 12), from, growth: g })); save(); changed();
  }
