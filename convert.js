/* Reads data saved by versions before 12 (schemaVersion 1) and returns it in the current format, with a report of what was left out. Pure: the old data is not changed.
   The app loads this file only when it meets old data or an old backup. What used to be written into the code for you (your rules, account roles, limits) is here, and goes into your saved data. */
(function (root) {
  'use strict';
  const C = root.Core || require('./core.js'), E = root.Engine || require('./engine.js');
  const TYPE = { cash: 'cash', savings: 'savings', invest: 'invested', locked: 'locked' };
  const CODE = { REV: 'rev', TR: 'tr', FO: 'fo' }, BANK = { sg: 'Société Générale', rev: 'Revolut', tr: 'Trade Republic', fo: 'Fortuneo', pea: 'Trade Republic' };
  const CATS = { rev: ['Spent via Revolut'], tr: ['Spent via Trade Republic'], la: ['Livret A'], ld: ['LDDS'], pea: ['PEA & investments'] };
  const PAUL = 'Paid for Paul', LEB = 'Spending in Lebanon', FIRST_MONTH = '2025-11';
  // the rules that were built in and are yours, in their order
  const RULES = [['EY EXPERTISES &', 'Salary', 'In'], ['EY EXPERTISES', 'Other income & refunds', 'In'], ['SITBON', 'Rent', 'Any'], ['LOYER', 'Rent', 'Out'],
    ['BANK AUDI', 'Support for parents', 'Out'], ['BANQUE AUDI', 'Support for parents', 'Out'], ['AUDBLB', 'Support for parents', 'Out'],
    ['DGFIP', 'Income tax', 'Any'], ['FINANCES PUBLIQUES', 'Income tax', 'Any'], ['IMPOT', 'Income tax', 'Any'], ['TRESOR PUBLIC', 'Income tax', 'Any'], ['EPSOR', 'Epsor (PEE / PERCOL)', 'Any'],
    ['BUDGET MENSUEL', 'Spent via Trade Republic', 'Out'], ['TRADE REPUBLIC', 'Spent via Trade Republic', 'Out'], ['TRADE REPUBLIC', 'Between my accounts', 'In'], ['FORTUNEO', 'Other own accounts', 'Any'],
    ['PAUL ALHELOU', PAUL, 'Any'], ['PAUL AL HELOU', PAUL, 'Any'], ['ENSA ', PAUL, 'Any'], ['CROUS', PAUL, 'Out'], ['HEYME', PAUL, 'Out'], ['IMAGINE R', PAUL, 'Out'],
    ['M. CHARBEL ALHELOU', 'Livret A', 'Any'], ['CHARBEL ALHELOU', 'Between my accounts', 'Any'], ['VIREMENT DE CHARBEL', 'Between my accounts', 'In'], ['TO CHARBEL', 'Between my accounts', 'Any']];
  const RENAMED = { 'Transport & travel': 'Transport', 'Card bill (Amex)': 'Card bill (closed)' };
  const clean = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== ''));

  function fromOld(d) {
    const m = d.model, o = d.overrides || {}, start = m.cutoff || 23; const report = { dropped: [], notes: [] }; const drop = (what, why) => report.dropped.push({ what, why });
    const cat = (c) => RENAMED[c] || c; const stmts = Object.values(d.stmts || {}).filter((s) => s.kind === 'statement'); const accOf = (s) => s.acctKey || CODE[s.account] || (String(s.account).startsWith('SG') ? 'sg' : s.account);
    // ---------- accounts ----------
    const old = (m.accounts || []).filter((a) => a.tier !== 'receivable' && a.key !== 'paul');
    const accounts = old.map((a) => { const type = TYPE[a.tier] || (/deposit/i.test(a.name) ? 'deposit' : 'invested'); const cash = type === 'cash';
      return clean({ id: a.key, name: a.name.replace(/\s*••\d+/, ''), type, currency: a.cur || 'EUR', since: a.since || (!cash && a.past && +a.past.bal === 0 ? C.dayAdd(C.monthRange(a.past.until, start).to, 1) : null), main: a.key === 'sg' || null,
        number: (/••(\d+)/.exec(a.name) || [])[1], bank: BANK[a.key], categories: CATS[a.key], limit: a.cap, limitOn: a.cap ? a.capOn : null, return: a.ret, lockedUntil: a.unlock }); });
    const ids = new Set(accounts.map((a) => a.id)), byId = Object.fromEntries(accounts.map((a) => [a.id, a])); const ld = byId.ld;
    // the two savings accounts shared one category once; a transfer filed under the LDDS before it was opened went to the Livret A
    const savings = (c, t) => (c === 'Livret A & LDDS' ? (/LDDS|0757/.test(`${t.desc} ${(t.det || []).join(' ')}`) ? 'LDDS' : 'Livret A') : c); const early = (c, t) => { c = savings(cat(c), t); if (c === 'LDDS' && ld && ld.since > t.date) { report.notes.push({ what: `${t.date} ${t.amt}`, detail: 'filed under LDDS before it was opened: read as Livret A' }); return 'Livret A'; } return c; };
    // ---------- bank files, with their lines as the bank wrote them, and your choices for single lines ----------
    const files = {}, corrections = {}, known = [];
    stmts.forEach((s) => { const account = accOf(s); if (!ids.has(account)) { drop(`Bank file ${s.from} to ${s.to}`, 'its account no longer exists'); return; }
      files[s.id] = clean({ id: s.id, account, from: s.from, to: s.to, opening: s.opening, closing: s.closing, name: s.fileName, reader: s.bank, lines: (s.tx || []).map((t) => clean({ id: t.id, date: t.date, amount: t.amt, text: t.desc, details: (t.det || []).length ? t.det : null, category: t.cat0 ? savings(cat(t.cat0), t) : null })) });
      (s.tx || []).forEach((t) => { known.push(t); const x = clean({ category: (o.map || {})[t.id] ? early(o.map[t.id], t) : null, oneoff: (o.oneoff || {})[t.id] ? true : null, ...((o.lines || {})[t.id] || {}) }); if (Object.keys(x).length) corrections[t.id] = x; }); });
    // ---------- typed entries: the Apple Pay log goes, and so does an entry a bank line already shows ----------
    const entries = {}, used = new Set(); const put = (e) => { if (![e.from, e.to].some((k) => ids.has(k))) { drop(`${e.date} ${e.amount} ${e.note || ''}`, 'its account no longer exists'); return; } entries[e.id] = clean(e); };
    Object.values(d.live || {}).forEach((e) => {
      if (!e.amt) return; if (!e.xfer && !e.hand && !e.gap) { const l = known.find((t) => !used.has(t.id) && Math.abs(t.amt - e.amt) < 0.011 && Math.abs(Date.parse(t.date) - Date.parse(e.date)) <= 5 * 864e5); if (l) used.add(l.id); if (l || e.src === 'applepay') { drop(`${e.date} ${e.amt} ${e.merchant || e.name || ''}`.trim(), l ? 'already on a bank line' : 'Apple Pay log'); return; } }
      if (e.pair && e.amt < 0) return; const usd = (k) => ids.has(k) && byId[k].currency !== 'EUR'; const acc = e.acctKey || (e.hand ? e.acct : /revolut/i.test(e.card || '') ? 'rev' : /trade/i.test(e.card || '') ? 'tr' : 'sg'), abs = Math.abs(e.amt);
      put({ id: e.id, date: e.date, amount: e.amtCur != null ? Math.abs(e.amtCur) : abs, amountIn: e.amtIn != null ? e.amtIn : e.xfer && usd(e.from) ? abs : null, from: e.xfer ? e.from : e.amt < 0 ? acc : e.from, to: e.xfer ? e.to : e.amt < 0 ? e.to : acc, category: e.kind === 'adjust' || e.xfer ? null : cat((o.map || {})[e.id] || e.cat), note: e.name || e.merchant, explainsGap: e.gap || null, oneoff: e.oneoff || (o.oneoff || {})[e.id] || null });
    });
    Object.values(o.paidIn || {}).forEach((p) => put({ id: p.id, date: p.date, amount: Math.abs(p.amt), from: p.amt < 0 ? p.to : null, to: p.amt < 0 ? null : p.to, category: cat(p.cat || 'Other income & refunds'), note: p.name, explainsGap: p.gap || null, oneoff: p.oneoff || null }));
    // ---------- balances you confirmed. The old app copied every balance at each save: a copy that did not move is not a confirmation ----------
    const balances = [], last = {}; const add = (account, date, amount) => balances.push({ account, date, amount: +amount }); const cash = (a) => a.type === 'cash' && stmts.some((s) => accOf(s) === a.id);
    old.forEach((a) => { if (a.past && a.tier !== 'cash') { add(a.key, C.monthRange(a.past.until, start).to, a.past.bal); last[a.key] = +a.past.bal; } if (a.since && a.startBal != null) add(a.key, C.dayAdd(a.since, -1), a.startBal); });
    Object.entries((d.snapshots || {}).points || {}).sort((a, b) => a[0].localeCompare(b[0])).forEach(([date, p]) => accounts.forEach((a) => { const v = a.currency !== 'EUR' ? (p._cur || {})[a.id] : p[a.id]; if (v == null || (a.since && date < a.since)) return; const said = p._typed ? p._typed.includes(a.id) : !cash(a) && v !== last[a.id]; last[a.id] = v; if (said) add(a.id, date, v); }));
    old.forEach((a) => { const x = byId[a.key]; if (!cash(x) && !x.since && a.asOf && !balances.some((b) => b.account === a.key)) add(a.key, a.asOf, (x.currency !== 'EUR' ? a.balCur : a.balance) || 0); });
    // ---------- plan and settings ----------
    const A = m.assume || {}; if (!Array.isArray(A.inc) && (A.lines || A.income)) drop('Monthly assumptions', 'from before the yearly plan: fill it again on Assumptions'); if ((A.lines || []).length) drop('Dated plan lines', 'not used by the yearly forecast'); if (A.cases) drop('Forecast cases', 'removed');
    const line = (l) => clean({ id: l.id, name: l.name, bucket: l.bucket, amount: +l.amount || 0, from: l.from, growth: +l.growth || 0, account: l.acct, on: l.on === false ? false : null });
    if ((m.holdings || []).length) drop('PEA price feed and trades', 'the PEA value is typed or read from the bank file'); Object.keys(o.recon || {}).forEach((k) => drop(`Booked adjustment ${k}`, 'the real gap shows instead')); ['trPea', 'targets', 'swr', 'spendOverride', 'flexBudget', 'pay', 'payslip'].forEach((k) => { if (m[k] != null) drop(`Setting ${k}`, 'no longer used') });
    const rules = ((d.rules || {}).list || []).map(([k, c, dir]) => [k, cat(c), dir]).concat(RULES).filter((r, i, l) => l.findIndex((x) => x[0] === r[0] && x[2] === r[2]) === i);
    const buckets = Object.fromEntries(Object.entries(m.bucket6 || {}).filter(([c, b]) => (C.BUCKET6_OF[c] || (c === LEB ? 'trips' : null)) !== b && c !== PAUL && c !== LEB));
    const closed = {}; Object.keys(o.reviewed || {}).filter((k) => o.reviewed[k]).forEach((k) => { closed[k] = (o.closed || {})[k] || {}; });
    const data = { schemaVersion: 2, accounts, balances, rules, corrections, loans: m.paul ? [clean({ id: 'paul', name: 'Paul', category: PAUL, base: +m.paul.base || 0, asOf: m.paul.asOf || '2000-01-01' })] : [],
      plan: { income: (A.inc || []).map(line), costs: (A.costL || []).map(line), order: (A.order || []).map(({ acct, ...r }) => clean({ ...r, account: acct })), inflation: (A.general || {}).infl != null ? A.general.infl : 0.02, marginalRate: (A.general || {}).mr != null ? A.general.mr : 0.3, goals: (m.goals || []).map((g) => clean({ id: g.id, name: g.name, target: g.target, accounts: (g.keys || ['*']).includes('*') ? null : g.keys.flatMap((k) => (k === 'liquid' ? accounts.filter((a) => a.type === 'cash' || a.id === 'la').map((a) => a.id) : k)) })) },
      settings: clean({ monthStart: start, firstMonth: m.firstMonth || FIRST_MONTH, usualMonths: m.runMonths || 6, bonusAbove: 6000, parentsLimit: +m.parentsCap > 0 ? +m.parentsCap : 7200, currencyCategory: { USD: LEB, GBP: 'Trips & holidays' }, categories: [...(m.cats || []), { name: LEB, group: 'everyday', bucket: (m.bucket6 || {})[LEB] || 'trips' }], buckets, away: m.away, rates: m.rates, closed, reviewed: m.subs, lastExport: m.lastExport }), files, entries };
    // a month closed before months remembered their lines remembers them from now on
    const open = Object.keys(closed).filter((k) => !closed[k].lines); if (open.length) { const b = E.build(E.facts(data), new Date().toISOString().slice(0, 10)); open.forEach((k) => { closed[k] = { at: new Date().toISOString(), lines: b.freeze(k) }; }); }
    return { data, report };
  }
  const Convert = { fromOld }; if (typeof module !== 'undefined' && module.exports) module.exports = Convert; else root.Convert = Convert;
})(typeof window !== 'undefined' ? window : globalThis);
