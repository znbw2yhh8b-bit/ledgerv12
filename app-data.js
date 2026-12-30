'use strict';
  // ---------- export, import, start ----------
  async function offerFile(filename, data) {
    // iPad: the share sheet (Save to Files, iCloud Drive); elsewhere a normal download
    const file = new File([data], filename, { type: /\.json$/.test(filename) ? 'application/json' : 'text/csv' });
    try { if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: filename }); toast('File ready'); return true; } } catch (e) { if (e && e.name === 'AbortError') return false; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = filename; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); toast('File ready'); return true;
  }
  const dataCount = (d) => ({ files: Object.keys(d.files || {}).length, lines: C.sum(Object.values(d.files || {}), (f) => f.lines.length), entries: Object.keys(d.entries || {}).length });
  const backupData = () => ({ app: 'ledger', ...S, schemaVersion: SCHEMA, exportedAt: new Date().toISOString(), check: { netWorth: D.nw, ...dataCount(S) } });
  // the export counts as done only once the file has left the app, not when the share sheet is cancelled
  async function backup() {
    if (!loaded) return toast('Your data is not open yet'); const day = todayISO(), was = S.settings.lastExport; S.settings.lastExport = day; const text = JSON.stringify(backupData()); S.settings.lastExport = was;
    if (await offerFile(`ledger-backup-${day}.json`, text)) { S.settings.lastExport = day; save(); render(); }
  }
  // a backup of this app, in the current format or an earlier one, as { data, check }
  async function readBackup(v) {
    if (!v || v.app !== 'ledger') throw new Error('not a backup'); if (v.schemaVersion > SCHEMA) throw new Error('newer');
    if (v.schemaVersion === SCHEMA) { const { app, exportedAt, check, ...data } = v; return { data: { ...emptyData(), ...data }, check }; }
    const old = v.schemaVersion ? v : { ...v, model: v.cfg }; if (!old.model || !Array.isArray(old.model.accounts)) throw new Error('not a backup'); const { data, report } = await oldFormat(old); const { netWorth, files, lines } = v.check || {}; return { data, check: v.check && { netWorth, files, lines }, left: report.dropped.length };
  }
  function summary(d) {
    const n = dataCount(d), dates = Object.values(d.files).flatMap((f) => [f.from, f.to]).concat(Object.values(d.entries).map((e) => e.date)).sort();
    return [['Accounts', d.accounts.length], ['Bank files', n.files], ['Bank lines', n.lines], ['Typed entries', n.entries], ['Category rules', d.rules.length], ['Choices on single lines', Object.keys(d.corrections).length], ['Closed months', Object.keys(d.settings.closed || {}).length], ['From', dates[0]], ['To', dates[dates.length - 1]]];
  }
  // reading the file only shows what it holds; nothing changes until you press Replace
  async function openBackup(file) {
    if (!file) return;
    try { const r = await readBackup(JSON.parse(await file.text())); ui.restore = { name: file.name, ...r, sum: summary(r.data) }; render(); setTimeout(() => { const el = document.getElementById('restore-card'); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, 60); }
    catch (e) { console.error(e); toast(e && e.message === 'newer' ? 'That backup is from a newer version of Ledger' : 'That file is not a Ledger backup'); }
  }
  // saves everything in one go; the screen only changes once the save has worked
  async function replaceData(next) { clearTimeout(timer); dirty = false; while (writing) await new Promise((r) => setTimeout(r, 50)); const ok = await storeDo(() => Store.replaceAll(dataRows(next), SAFE)); if (ok) { S = next; changed(); } return ok; }
  async function importGo() {
    const r = ui.restore; if (!r || r.busy) return; r.busy = true; const before = { at: new Date().toISOString(), netWorth: D.nw, data: backupData() };
    if (!await storeDo(() => Store.set(BEFORE_IMPORT, before))) { r.busy = false; return toast('No safety copy could be saved, so nothing was imported'); }
    if (!await replaceData(r.data)) { r.busy = false; return toast('Import failed. Your data was not changed'); }
    const want = r.check, got = { netWorth: D.nw, ...dataCount(S) }; const off = want ? Object.keys(got).filter((k) => want[k] != null && Math.abs(want[k] - got[k]) >= 0.01) : [];
    ui.restore = null; ui.restored = { before: before.netWorth, after: got.netWorth, checked: !!want, off: off.map((k) => [k, want[k], got[k]]) }; ui.undo = before.at; render(); toast(off.length ? 'Imported, but some totals differ' : 'Data imported');
  }
  async function importUndo() {
    const c = await Store.get(BEFORE_IMPORT).catch(() => null); if (!c) return toast('There is no import to undo'); let r; try { r = await readBackup(c.data); } catch (e) { return toast('The copy could not be read'); }
    if (!await replaceData(r.data)) return toast('Undo failed. Your data was not changed'); await storeDo(() => Store.remove(BEFORE_IMPORT)); ui.undo = null; ui.restored = null; render(); toast('Import undone');
  }
  async function exportBefore12() { const c = await Store.get(BEFORE_12).catch(() => null); if (c) offerFile(`ledger-backup-before-v12-${c.exportedAt.slice(0, 10)}.json`, JSON.stringify(c)); }
  function dataCard() {
    const r = ui.restored, L = { netWorth: 'Net worth', files: 'Bank files', lines: 'Bank lines', entries: 'Typed entries' }; const act = (a, l) => `<button type="button" class="btn-sm" data-act="${a}">${l}</button>`;
    const res = !r ? '' : `<p class="sm">Net worth: ${eurT(r.before)} before, ${eurT(r.after)} after. ${r.off.length ? '' : r.checked ? 'Totals match the file.' : 'This older file has no totals to compare.'}</p>${r.off.map(([k, a, b]) => `<p class="sm rc-bad-t">${L[k]}: ${frNum(a, 0, 2)} in the file, ${frNum(b, 0, 2)} here.</p>`).join('')}`;
    return `<section class="card"><details data-k="data"${ui.restore || ui.dOpen.data || !S.accounts.length ? ' open' : ''}><summary><h2 class="inl">Your data</h2></summary>
      <p class="sm">${ONLINE() ? 'Saved in your Supabase account, the same on every device you sign in on.' : 'Saved on this iPad only. Deleting the app or clearing Safari data deletes it, so export after each month close.'}</p>
      <div class="row wrap"><button type="button" class="btn-sm" data-act="backup">${icon('save', 'sm')} Export all data</button><button type="button" class="btn-sm" data-act="export-csv">${icon('save', 'sm')} Export lines (CSV)</button><label class="btn-sm" for="restore-in">${icon('import', 'sm')} Import data</label>${ONLINE() ? act('sign-out', 'Sign out') : ''}<input id="restore-in" type="file" accept=".json,application/json" hidden></div>
      ${S.settings.lastExport ? `<p class="muted sm">Last export ${fmtDate(S.settings.lastExport)}</p>` : ''}${res}
      ${ui.undo || ui.before12 ? `<div class="row wrap">${ui.undo ? act('restore-undo', `Undo the import of ${esc(fmtDate(ui.undo.slice(0, 10)))}`) : ''}${ui.before12 ? act('before-12', 'Export the copy from before version 12') : ''}</div>` : ''}
      ${ui.restore ? `<div class="pend" id="restore-card"><h3>Import ${esc(ui.restore.name)}</h3><table class="tm-t ot-t w-kv"><tbody>${ui.restore.sum.map(([l, v]) => `<tr><th class="tm-l">${esc(l)}</th><td class="num">${v == null ? '–' : typeof v === 'number' ? frNum(v) : esc(fmtDate(v) + ' ' + v.slice(0, 4))}</td></tr>`).join('')}</tbody></table>
        <p class="sm">This replaces everything saved here with the file’s content.</p><div class="row end"><button type="button" class="btn-ghost" data-act="restore-no">Cancel</button><button type="button" class="btn" data-act="restore-go">Replace with this file</button></div></div>` : ''}</details></section>`;
  }
  function exportCsv() {
    const q = (x) => '"' + String(x).replace(/"/g, '""') + '"';
    offerFile(`ledger-lines-${todayISO()}.csv`, ['date;month;account;category;group;one_off;amount;description'].concat(bookLines(true).map((t) => [t.date, t.month, q(accName(t.acct)), q(t.cat), BL[catBucket(t.cat)], t.oneoff ? 'yes' : '', String(t.amt).replace('.', ','), q(t.desc)].join(';'))).join('\n'));
  }

  // ---------- start: this file loads last ----------
  if (!intake(location.hash)) { const r = resolveView(location.hash); if (r) { ui.view = r.view; ui.sect = r.sect; } }
  render(); connect();
