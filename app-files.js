'use strict';
  // ---------- reading bank files. A reader returns { name, bank, account, from, to, opening, closing, lines } or { name, error }; nothing is saved until you say so ----------
  // full: the file replaces what it covers. Otherwise only the lines that are not here yet are added
  const decodeBuf = (buf) => { try { return new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch (e) { return new TextDecoder('windows-1252').decode(buf); } };
  function csvSplit(line) { const out = []; let cur = '', q = false; for (let i = 0; i < line.length; i++) { const ch = line[i]; if (q) { if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') q = false; else cur += ch; } else if (ch === '"') q = true; else if (ch === ',') { out.push(cur); cur = ''; } else cur += ch; } out.push(cur); return out; }
  const csvNum = (v) => { const s = String(v == null ? '' : v).trim().replace(/\s/g, ''); return s ? parseFloat(s) : NaN; };
  const line = (id, date, amount, text, details, category) => ({ id, date, amount, text: text || '(no description)', ...(details && details.length ? { details } : {}), ...(category ? { category } : {}) });
  const bankAccount = (bank) => (S.accounts.find((a) => a.type === 'cash' && a.bank === bank) || {}).id || null;
  const linesOf = (id) => Object.values(S.files).filter((f) => f.account === id).flatMap((f) => f.lines);
  const period = (l) => { const d = l.map((t) => t.date).sort(); return { from: d[0], to: d[d.length - 1] }; };

  // Revolut "consolidated statement" CSV: one section per currency account and pocket, each with its running balance.
  // Amounts are taken in euros (the euro column for USD/GBP accounts); pockets are included so moves into them net to zero.
  function revConsolidatedCsv(text, name) {
    const L = text.replace(/^﻿/, '').split(/\r?\n/).map(csvSplit);
    const MON = { Jan: '01', Feb: '02', Mar: '03', Apr: '04', May: '05', Jun: '06', Jul: '07', Aug: '08', Sep: '09', Oct: '10', Nov: '11', Dec: '12' };
    const iso = (s) => { const m = /^([A-Z][a-z]{2}) (\d{1,2}), (\d{4})$/.exec(String(s || '').trim()); return m ? `${m[3]}-${MON[m[1]]}-${m[2].padStart(2, '0')}` : null; };
    const num = (s) => { s = String(s == null ? '' : s).trim(); if (!s) return NaN; const neg = /^-/.test(s); const v = parseFloat(s.replace(/[^\d.]/g, '')); return isNaN(v) ? NaN : neg ? -v : v; };
    let inTx = false, sec = null, hdr = null; const secs = {}; const order = [];
    for (const r of L) {
      const c0 = String(r[0] || '').trim();
      if (/^Current Accounts Transaction Statements$/.test(c0)) { inTx = true; continue; }
      if (/^(Savings Accounts|Flexible Cash Funds|Investment Services|Crypto) Transaction Statements$/.test(c0)) { inTx = false; continue; }
      if (!inTx) continue;
      if (/^(Personal Account|Savings)\s*\(/.test(c0)) { sec = c0.replace(/\s+/g, ' '); hdr = null; if (!secs[sec]) { secs[sec] = []; order.push(sec); } continue; }
      if (c0 === 'Date') { hdr = r; continue; }
      const d = iso(c0); if (!hdr || !d || !sec) continue;
      const two = hdr.filter((h) => /money in\/out/i.test(h)).length === 2;
      const eur = two ? num(r[4]) : num(r[3]); const bal = two ? num(r[6]) : num(r[4]); if (isNaN(eur)) continue;
      secs[sec].push({ date: d, desc: String(r[1] || '').trim(), kind: String(r[2] || '').trim(), amt: C.r2(eur), bal: isNaN(bal) ? null : bal, orig: two ? String(r[3] || '').trim() : '' });
    }
    const lines = []; let opening = 0, closing = 0;
    order.forEach((s) => { const l = secs[s]; if (!l.length) return; opening += l[0].bal - l[0].amt; closing += l[l.length - 1].bal;
      const cur = (/\((\w{3})\)/.exec(s) || [])[1] || 'EUR'; const pocket = /^Savings/.test(s);
      l.forEach((x) => lines.push({ ...x, cur, pocket }));
      // a foreign-currency account's euro value also moves with the exchange rate: one line per account makes the euros add up
      // booked month by month, so each month-end balance matches Revolut's own euro figure
      if (cur !== 'EUR') { const by = {}; let prevBal = l[0].bal - l[0].amt;
        l.forEach((x) => { if (x.bal == null) return; const d = x.bal - (prevBal + x.amt); prevBal = x.bal; const m = C.budgetMonth(x.date, S.settings.monthStart); (by[m] = by[m] || { v: 0, date: x.date }).v += d; by[m].date = x.date; });
        Object.values(by).forEach((g) => { const v = C.r2(g.v); if (Math.abs(v) >= 0.01) lines.push({ date: g.date, desc: `Exchange rate effect on the ${cur} account`, kind: 'FX', amt: v, bal: null, orig: '', cur: 'EUR', pocket: false, fx: true }); }); } });
    if (!lines.length) return null;
    lines.sort((a, b) => a.date.localeCompare(b.date));
    // lines already here keep their id and category, so your corrections stay with them
    const account = bankAccount('Revolut'), old = linesOf(account), used = new Set(), byCur = S.settings.currencyCategory || {};
    const out = lines.map((x, i) => {
      const prev = x.pocket ? null : old.find((o) => !used.has(o.id) && o.date === x.date && Math.abs(o.amount - x.amt) < 0.011); if (prev) used.add(prev.id);
      const category = prev ? prev.category : x.fx ? (x.amt < 0 ? 'Bank fees' : 'Other income & refunds') : x.pocket || /^(Top up|Exchange)$/i.test(x.kind) || /^(To pocket|Pocket Withdrawal|Exchanged to|Apple Pay top-up|Top-up)/i.test(x.desc) ? 'Between my accounts' : x.amt < 0 ? byCur[x.cur] : null;
      return line(prev ? prev.id : 'rv' + C.r2(Math.abs(x.amt)).toString(36).replace('.', '') + x.date.replace(/-/g, '').slice(2) + i.toString(36), x.date, x.amt, x.pocket ? `Pocket: ${x.desc}` : x.desc, prev ? prev.details : x.cur !== 'EUR' && x.orig ? [`Paid in ${x.cur}: ${x.orig.replace(/^-/, '')}`] : null, category);
    });
    return { name, bank: 'Revolut', account, reader: 'REVCSV', full: true, from: lines[0].date, to: lines[lines.length - 1].date, opening: C.r2(opening), closing: C.r2(closing), lines: out };
  }

  // Trade Republic "Transaction export": one file for the cash account and the PEA. Cash lines run from the account's first line, so it opens at 0; the PEA part gives its value, units x last price + its cash
  function trExportCsv(text, name) {
    const L = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter((l) => l.trim()).map(csvSplit), h = L[0].map((x) => x.trim().toLowerCase()); if (['date', 'account_type', 'amount', 'transaction_id'].some((k) => !h.includes(k))) return null; const get = (r, k) => (h.includes(k) ? String(r[h.indexOf(k)] || '').trim() : ''), n = (r, k) => csvNum(get(r, k).replace(',', '.')) || 0;
    const lines = [], pea = { cash: 0, units: 0, price: 0, to: null };
    L.slice(1).sort((a, b) => (get(a, 'datetime') || get(a, 'date')).localeCompare(get(b, 'datetime') || get(b, 'date'))).forEach((r) => {
      const date = get(r, 'date').slice(0, 10); if (!/^\d{4}-\d\d-\d\d$/.test(date)) return; const fee = n(r, 'fee'), v = C.r2(n(r, 'amount') + fee + n(r, 'tax'));
      if (get(r, 'account_type').toUpperCase() === 'PEA') { pea.cash = C.r2(pea.cash + v); pea.to = date; if (get(r, 'category') === 'TRADING') { pea.units += n(r, 'shares'); pea.price = n(r, 'price') || pea.price; } return; }
      if (v) lines.push(line('tr' + C.hash(get(r, 'transaction_id')), date, v, (get(r, 'description') || get(r, 'name') || get(r, 'type')).replace(/\s+/g, ' '), fee ? ['Fee ' + fee] : null));
    });
    const out = []; if (lines.length) out.push({ name, bank: 'Trade Republic', account: bankAccount('Trade Republic'), reader: 'TR', full: true, ...period(lines), opening: 0, closing: C.r2(C.sum(lines, (t) => t.amount)), lines });
    const a = S.accounts.find((x) => (x.categories || []).includes('PEA & investments')); if (pea.to && pea.price && a) out.push({ name, account: a.id, to: pea.to, closing: C.r2(pea.units * pea.price + pea.cash) }); return out.length ? out : null;
  }
  // Société Générale export, no balance. The old one: a few lines about the account, then its columns. The new one (end of 2026): the columns at once, with the account number and the full description on each row
  function sgCsv(text, name) {
    const L = text.replace(/^\uFEFF/, '').split(/\r?\n/), hi = L.findIndex((l) => /date/i.test(l) && /(libell|montant|d[ée]bit|cr[ée]dit)/i.test(l)); if (hi < 0) return null;
    const parsed = C.parseCSV(L.slice(hi).join('\n')), at = (re) => parsed.header.findIndex((h) => re.test(h)), full = at(/libell. complet/i), num = at(/num.*compte/i);
    if (full >= 0) { parsed.map.desc = full; parsed.rows.forEach((r) => { r[full] = String(r[full] || '').replace(/\s+/g, ' ').trim(); }); const n = num < 0 ? '' : String((parsed.rows[0] || [])[num] || '').trim(), a = n && S.accounts.find((x) => x.number && n.endsWith(x.number)); const main = acc(bankAccount('Société Générale')), to = a ? a.id : n && main.number ? null : main.id || null, x = anyCsv(parsed, parsed.map, name, 'Société Générale', to); return x && !to && n ? { ...x, number: n.slice(-4) } : x; }
    const di = parsed.header.findIndex((h) => /d[ée]tail/i.test(h)), detail = {}; if (di >= 0) parsed.rows.forEach((r) => { const d = (r[di] || '').trim(), t = (r[parsed.map.desc] || '').trim(); if (d && d !== t) detail[t] = d.slice(0, 200); });
    return anyCsv(parsed, parsed.map, name, 'Société Générale', bankAccount('Société Générale'), detail);
  }
  // any CSV with a date, a description and an amount (or debit and credit)
  function anyCsv(parsed, map, name, bank, account, detail) {
    if (map.date < 0 || map.desc < 0 || (map.amount < 0 && map.debit < 0 && map.credit < 0)) return null; const l = C.csvToTx(parsed, map, account || bank).map((t) => line(t.id, t.date, t.amt, t.desc, detail && detail[t.desc] ? [detail[t.desc]] : null));
    return l.length ? { name, bank, account, reader: 'CSV', ...period(l), opening: null, closing: null, lines: l } : null;
  }
  // the Ledger template: date,account,amount,description,currency,balance,category,id. One file can hold every account, named by its id or its name
  const TEMPLATE = /^\uFEFF?date,account,amount,description(,|$)/i;
  function templateCsv(text, name) {
    const L = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter((l) => l.trim()).map(csvSplit), h = L[0].map((x) => x.trim().toLowerCase()); const get = (r, k) => (h.includes(k) ? String(r[h.indexOf(k)] || '').trim() : ''); const by = {}, bad = [], out = [];
    L.slice(1).forEach((r, i) => { const x = { date: get(r, 'date'), amount: C.r2(csvNum(get(r, 'amount'))), text: get(r, 'description').replace(/\s+/g, ' '), balance: csvNum(get(r, 'balance')), category: get(r, 'category'), ref: get(r, 'id'), i }, a = get(r, 'account').toLowerCase(); if (!/^\d{4}-\d\d-\d\d$/.test(x.date) || !a || isNaN(x.amount)) bad.push(i + 2); else (by[a] = by[a] || []).push(x); });
    if (bad.length) out.push({ name, error: `${bad.length} row${bad.length > 1 ? 's' : ''} skipped (no date, account or amount): line ${bad.slice(0, 6).join(', ')}${bad.length > 6 ? '…' : ''}` });
    Object.entries(by).forEach(([key, rows]) => {
      const a = S.accounts.find((x) => x.id.toLowerCase() === key || x.name.toLowerCase() === key); if (!a) { out.push({ name, error: `Account “${key}” is not one of yours. Add it in Settings` }); return; }
      rows.sort((x, y) => x.date.localeCompare(y.date) || x.i - y.i); const last = [...rows].reverse().find((x) => !isNaN(x.balance)), closing = last ? C.r2(last.balance) : null, seen = {};
      if (!['cash', 'savings'].includes(a.type)) { if (last) out.push({ name, account: a.id, to: last.date, closing }); return; } // investments: the balance only
      const l = rows.filter((x) => x.amount).map((x) => { const base = `${key}|${x.date}|${x.amount}|${x.text}`; seen[base] = (seen[base] || 0) + 1; return line(x.ref ? 'x' + C.hash(`${key}|${x.ref}`) : 't' + C.hash(`${base}|${seen[base]}`), x.date, x.amount, x.text, null, x.category); });
      out.push({ name, bank: a.name, account: a.id, reader: 'TPL', from: rows[0].date, to: rows[rows.length - 1].date, opening: null, closing, lines: l });
    });
    return out;
  }
  // rows of the new Société Générale export copied without their title row
  const SG_ROW = /^"?\d\d\/\d\d\/\d{4}"?[;\t]"?\d\d\/\d\d\/\d{4}"?[;\t]"?\d{8,}"?[;\t]/, SG_HEAD = ['Date transaction', 'Date comptabilisation', 'Num Compte', 'Libellé Compte', 'Libellé opération', 'Libellé complet', 'Catégorie', 'Sous-Catégorie', 'Montant', 'Pointée'];
  function readCsv(text, name) {
    if (!/libell/i.test(text.slice(0, 1500))) { const l = text.split(/\r?\n/).filter((x) => SG_ROW.test(x)); if (l.length) text = [SG_HEAD.join(l[0].includes(';') ? ';' : '\t')].concat(l).join('\n'); }
    if (TEMPLATE.test(text.slice(0, 200))) return templateCsv(text, name); const head = text.slice(0, 1500);
    if (/Current Accounts Transaction Statements/.test(text.slice(0, 20000))) { const x = revConsolidatedCsv(text, name); if (x) return x; } if (/account_type/.test(head) && /transaction_id/.test(head)) { const x = trExportCsv(text, name); if (x) return x; }
    const ownDates = /started date|completed date/i.test(head); if (!ownDates && /d[ée]tail de l|date de l.op|libell/i.test(head)) { const x = sgCsv(text, name); if (x) return x; }
    const parsed = C.parseCSV(text), bank = ownDates ? 'Revolut' : /fortuneo/i.test(parsed.header.join() + name) ? 'Fortuneo' : /trade.?republic/i.test(name) ? 'Trade Republic' : null; const x = bank && anyCsv(parsed, parsed.map, name, bank, bankAccount(bank)); if (x) return x;
    if (parsed.header.length < 2 || !parsed.rows.length) return { name, error: 'No bank lines found' };
    ui.csv = { name, parsed, map: parsed.map, account: bank ? bankAccount(bank) : null }; return null;
  }
  // which lines are new. A line is already here when the id is the same, or the day, the amount and the shop or person are: a bank writes the same payment differently from one export to the next. One line here answers for one line of the file
  // a line of a closed month that is not found is old: it stays out, unless it is from the last days of the month closed last. Nothing old moves the current month
  const LATE_DAYS = 3, firstOpen = () => { const last = Object.keys(S.settings.closed || {}).sort().pop(); return last ? C.dayAdd(C.monthRange(last, S.settings.monthStart).to, 1) : null; };
  function compare(src) {
    const p = src.src || src, pick = src.pick || {}; if (p.error || !p.lines) return p; const account = pick.account === 'new' ? null : pick.account || p.account, plain = (x) => String(x || '').toUpperCase().replace(/[^A-Z0-9]/g, ''), who = (t) => plain(C.merchant({ desc: t.text || '', det: t.details })) || plain(t.text), all = (t) => plain([t.text].concat(t.details || []).join(' ')), starts = (a, b) => a.startsWith(b) || b.startsWith(a);
    const start = account ? acc(account).since || null : pick.start || firstOpen() || p.from, cut = start ? p.lines.filter((t) => t.date >= start) : p.lines;
    const old = account ? linesOf(account).concat(p.full ? [] : ui.pending.filter((x) => x !== src && x.lines && x.account === account).flatMap((x) => x.lines)) : [], ids = new Set(old.map((t) => t.id)), days = {}; old.forEach((t) => { const k = `${t.date}|${C.r2(t.amount)}`; (days[k] = days[k] || []).push(t); });
    // a direct debit already here without its mandate takes the full text of this file. Its amount, date and category stay, so no figure of a month moves
    const more = {}, asTx = (t) => ({ desc: t.text || '', det: t.details, amt: t.amount }), fuller = (o, t) => { const n = { ...asTx(o), desc: t.text }; return !C.mandate(asTx(o)) && !!C.mandate(n) && C.categorise(n, S.rules) === C.categorise(asTx(o), S.rules); };
    const take = (t, same) => { const l = days[`${t.date}|${C.r2(t.amount)}`] || [], i = l.findIndex((o) => same(o, t)); if (i < 0) return false; const [o] = l.splice(i, 1); if (fuller(o, t)) more[o.id] = t.text; return true; };
    const left = cut.filter((t) => !take(t, (o) => o.id === t.id || starts(all(o), all(t)))).filter((t) => !take(t, (o) => starts(who(o), who(t))) && !ids.has(t.id));
    const k = (t) => C.budgetMonth(t.date, S.settings.monthStart), first = Object.keys(S.settings.closed || {}).sort()[0], isOld = (t) => (isClosed(k(t)) || k(t) < first) && t.date < C.dayAdd(firstOpen(), -LATE_DAYS), out = left.filter(isOld), fresh = left.filter((t) => !isOld(t)), gone = new Set(out.map((t) => t.id)), kept = p.full ? cut.filter((t) => !gone.has(t.id)) : fresh;
    const r = { ...p, src: p, pick, account, start, lines: kept, newIds: fresh.map((t) => t.id), fresh: fresh.length, dupes: cut.length - left.length, more, old: out, before: p.lines.length - cut.length }; if (start) { r.from = start > p.from ? start : p.from; if (p.closing != null) r.opening = C.r2(p.closing - C.sum(kept, (t) => t.amount)); }
    const prev = Object.values(S.files).filter((f) => f.account === account && f.closing != null && f.to < p.from).sort((a, b) => b.to.localeCompare(a.to))[0]; if (p.closing != null && prev) { const g = C.r2(p.closing - C.sum(p.lines, (t) => t.amount) - prev.closing); if (Math.abs(g) >= 0.01) r.gap = g; }
    return r;
  }
  const recheck = () => { ui.pending = ui.pending.map((p) => (p.src ? compare(p) : p)); render(); };
  // every file and every paste goes through here
  function readText(text, name) { let got; try { got = readCsv(text, name); } catch (e) { console.error(e); got = { name, error: 'Could not read this: ' + ((e && e.message) || e) }; } if (got) [].concat(got).forEach((p) => ui.pending.push(compare(p))); }
  const showPending = () => { ui.busy = null; render(); setTimeout(() => { const p = document.querySelector('.pend, .csv'); if (p) p.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, 60); };
  async function readFiles(files) {
    for (const f of files) { ui.busy = f.name; render(); if (/\.csv$/i.test(f.name) || /^text\//.test(f.type)) readText(decodeBuf(await f.arrayBuffer()), f.name); else ui.pending.push({ name: f.name, error: 'Only CSV files can be read. Download the CSV from your bank' }); }
    showPending();
  }
  // what was copied: a file, or lines of text. When the browser does not hand it over, a box opens to paste into
  function readPaste(data) { const files = [...(data.files || [])]; ui.pasteBox = false; if (files.length) return readFiles(files); const text = data.getData('text/plain'); if (text.trim()) readText(text, 'Pasted lines'); showPending(); }
  async function pasteNow() { let text = ''; try { text = await navigator.clipboard.readText(); } catch (e) { /* not allowed, or nothing to read as text */ } if (text.trim()) { ui.pasteBox = false; readText(text, 'Pasted lines'); showPending(); return; } ui.pasteBox = true; render(); const b = document.getElementById('paste-in'); if (b) b.focus(); }
  // a new account; one that a category pays into takes that category, and the first cash account is the main one
  const PAYS = [['Livret A', /livret a/i], ['LDDS', /ldds/i], ['PEA & investments', /\bpea\b/i], ['Spent via Revolut', /revolut/i], ['Spent via Trade Republic', /^trade republic/i]];
  function addAccount(a) { const own = PAYS.filter(([c, re]) => re.test(a.name) && !S.accounts.some((x) => (x.categories || []).includes(c))).map(([c]) => c); const x = { id: 'a' + uid8(), currency: 'EUR', ...a, ...(own.length ? { categories: own } : {}) }; if (x.type === 'cash' && !S.accounts.some((y) => y.main)) x.main = true; S.accounts.push(x); return x.id; }
  // your choices follow a line that comes back under another id
  function moveChoices(old, lines) { const ids = new Set(lines.map((t) => t.id)); old.forEach((o) => { const x = S.corrections[o.id]; if (!x || ids.has(o.id)) return; const t = lines.find((y) => Math.abs(y.amount - o.amount) < 0.011 && Math.abs(daysBetween(y.date, o.date)) <= 4 && !S.corrections[y.id]); if (t) S.corrections[t.id] = x; }); }
  const newKey = (p) => `new-${p.bank || ''}${p.number || ''}`; // files of one new account share it
  const canSave = (p) => !p.error && (!p.lines || p.lines.length > 0 || p.closing != null || Object.keys(p.more).length > 0);
  async function savePending() {
    const list = ui.pending.filter(canSave), made = {}; let last = null;
    for (const p of list) {
      if (!p.lines) { setBalance(p.account, p.to, p.closing); continue; } const { bank, full, newIds, fresh, dupes, more, gap, src, pick, old, before, start, number, ...f } = p; const nk = newKey(p); if (!f.account) f.account = made[nk]; if (!f.account) { f.account = made[nk] = addAccount({ name: (pick.name || '').trim() || `${bank || 'New account'}${number ? ' ' + number : ''}`, type: pick.type || 'cash', bank, ...(number ? { number } : {}), since: start }); if (num(pick.balance) || pick.balance === '0') setBalance(f.account, D.today, num(pick.balance)); } f.id = `${f.account}_${f.from}_${f.to}_${f.reader.toLowerCase()}`;
      if (!full) { for (const o of Object.values(S.files).filter((x) => x.lines.some((t) => more[t.id]))) await putFile({ ...o, lines: o.lines.map((t) => (more[t.id] ? { ...t, text: more[t.id] } : t)) }); if (!f.lines.length && f.closing == null) continue; }
      // a full export replaces the days it covers in every file it overlaps; what lies before or after stays
      if (full) for (const o of Object.values(S.files).filter((x) => x.account === f.account && x.id !== f.id && x.to >= f.from && x.from <= f.to)) {
        const cut = (t) => t.date >= f.from && t.date <= f.to; moveChoices(o.lines.filter(cut), f.lines); await dropFile(o.id);
        if (o.from < f.from) await putFile({ ...o, lines: o.lines.filter((t) => t.date < f.from), to: C.dayAdd(f.from, -1), closing: f.opening });
        if (o.to > f.to) await putFile({ ...o, id: o.id + '_rest', lines: o.lines.filter((t) => t.date > f.to), from: C.dayAdd(f.to, 1), opening: f.closing });
      }
      const was = S.files[f.id]; if (was && !full) f.lines = was.lines.concat(f.lines); await putFile(f); if (!last || f.to > last) last = f.to;
    }
    ui.pending = []; save(); if (last) ui.month = C.budgetMonth(last, S.settings.monthStart); changed(); toast(`${list.length} saved`);
  }
