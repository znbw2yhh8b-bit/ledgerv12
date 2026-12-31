/* Shared helpers: dates, categories and rules, reading a CSV. Pure functions, no screen and no saved data. */
(function (root) {
  'use strict';
  // ---------- numbers and dates ----------
  const r2 = (n) => Math.round(n * 100) / 100;
  const sum = (a, f) => a.reduce((s, x) => s + (f ? f(x) : x), 0);
  const pad = (n) => String(n).padStart(2, '0');
  function hash(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); }
  const ymKey = (y, m) => `${y}-${pad(m)}`;
  const addMonths = (key, n) => { let [y, m] = key.split('-').map(Number); m += n; while (m > 12) { m -= 12; y++; } while (m < 1) { m += 12; y--; } return ymKey(y, m); };
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const monthLabel = (key, long) => { const [y, m] = key.split('-').map(Number); return `${MONTHS[m - 1]} ${long ? y : String(y).slice(2)}`; };
  function fmtDate(iso) { if (!iso) return ''; const [y, m, d] = iso.split('-').map(Number); return `${d} ${MONTHS[m - 1]}`; }
  const dayIdx = (from, d) => Math.round((Date.parse(d) - Date.parse(from)) / 86400000);
  const dayAdd = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * 86400000).toISOString().slice(0, 10);
  const median = (a) => { const v = a.filter((x) => isFinite(x)).sort((x, y) => x - y); if (!v.length) return 0; const m = Math.floor(v.length / 2); return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2; };
  // a month runs from its start day (Settings) to the day before it in the next month, and is named after the month it ends in
  function budgetMonth(iso, cutoff) {
    const [y, m, d] = iso.split('-').map(Number);
    return d >= (cutoff || 23) ? addMonths(ymKey(y, m), 1) : ymKey(y, m);
  }
  function monthRange(key, cutoff) {
    cutoff = cutoff || 23;
    const prev = addMonths(key, -1);
    return { from: `${prev}-${pad(cutoff)}`, to: `${key}-${pad(cutoff - 1)}` };
  }
  // a bank statement that stops on a Friday or Saturday still covers a cycle ending that weekend: banks post nothing on Saturdays and Sundays
  function covers(to, end) {
    if (!to || !end) return false; if (to >= end) return true;
    for (let t = Date.parse(to + 'T12:00:00Z') + 864e5; t <= Date.parse(end + 'T12:00:00Z'); t += 864e5) { const wd = new Date(t).getUTCDay(); if (wd !== 0 && wd !== 6) return false; }
    return true;
  }

  // ---------- categories ----------
  // group: in (income) | fixed | everyday | family | tax | save | own (between your accounts) | loan | todo
  const CATS = [
    ['Salary', 'in'], ['Bonus', 'in'], ['Other income & refunds', 'in'],
    ['Rent', 'fixed'], ['Energy', 'fixed'], ['Internet & mobile', 'fixed'], ['Home insurance', 'fixed'], ['Bank fees', 'fixed'], ['Subscriptions', 'fixed'],
    ['Groceries', 'everyday'], ['Eating out & cafés', 'everyday'], ['Transport', 'everyday'], ['Shopping & leisure', 'everyday'], ['Trips & holidays', 'everyday'], ['Health & pharmacy', 'everyday'], ['Other spending', 'everyday'],
    ['Card bill (closed)', 'everyday'], ['Spent via Revolut', 'everyday'], ['Spent via Trade Republic', 'everyday'],
    ['Support for parents', 'family'], ['Income tax', 'tax'],
    ['Livret A', 'save'], ['LDDS', 'save'], ['PEA & investments', 'save'], ['Epsor (PEE / PERCOL)', 'save'], ['Other own accounts', 'save'],
    ['Between my accounts', 'own'], ['To classify', 'todo'],
  ];
  // the six cost groups; every category sits in exactly one
  const BUCKET6 = [['home', 'Home and bills'], ['everyday', 'Everyday'], ['lifestyle', 'Lifestyle'], ['family', 'Family'], ['trips', 'Trips'], ['tax', 'Tax']];
  const BUCKET6_OF = {
    'Rent': 'home', 'Energy': 'home', 'Internet & mobile': 'home', 'Home insurance': 'home', 'Bank fees': 'home', 'Subscriptions': 'home',
    'Groceries': 'everyday', 'Transport': 'everyday', 'Health & pharmacy': 'everyday',
    'Eating out & cafés': 'lifestyle', 'Shopping & leisure': 'lifestyle', 'Other spending': 'lifestyle', 'Card bill (closed)': 'lifestyle', 'Spent via Revolut': 'lifestyle', 'Spent via Trade Republic': 'lifestyle', 'To classify': 'lifestyle',
    'Support for parents': 'family',
    'Trips & holidays': 'trips',
    'Income tax': 'tax',
  };
  // your own categories and your loans join the built-in list; your choice of group wins over the table above
  const BASE = CATS.slice(); let CUSTOM = {}, CHOICE = {};
  function setCats(settings, loans) {
    CATS.length = 0; CATS.push(...BASE); CUSTOM = {}; CHOICE = (settings || {}).buckets || {}; const add = (name, group) => { if (name && !CATS.some((c) => c[0] === name)) CATS.push([name, group]); };
    ((settings || {}).categories || []).forEach((x) => { add(x.name, x.group === 'in' ? 'in' : 'everyday'); CUSTOM[x.name] = x; }); (loans || []).forEach((l) => add(l.category, 'loan'));
  }
  const catGroup = (c) => (CATS.find((x) => x[0] === c) || [0, 'todo'])[1];
  const bucket6Of = (c) => (['in', 'save', 'own', 'loan'].includes(catGroup(c)) ? null : CHOICE[c] || BUCKET6_OF[c] || (CUSTOM[c] || {}).bucket || 'lifestyle');
  const incomeCats = () => CATS.filter((c) => c[1] === 'in').map((c) => c[0]);
  const otherIncomeCats = () => incomeCats().filter((c) => c !== 'Salary' && c !== 'Bonus');
  const otherIncome = (by) => r2(sum(otherIncomeCats(), (c) => (by || {})[c] || 0));

  // ---------- rules: keyword, category, direction (Any, In or Out). Yours come first, then these; the first match wins ----------
  const RULES = [
    ['LOYER', 'Rent', 'Out'],
    ['DGFIP', 'Income tax', 'Any'], ['FINANCES PUBLIQUES', 'Income tax', 'Any'], ['IMPOT', 'Income tax', 'Any'], ['TRESOR PUBLIC', 'Income tax', 'Any'],
    ['EPSOR', 'Epsor (PEE / PERCOL)', 'Any'],
    ['TRADE REPUBLIC', 'Spent via Trade Republic', 'Out'], ['TRADE REPUBLIC', 'Between my accounts', 'In'],
    ['FORTUNEO', 'Other own accounts', 'Any'],
    ['SAVINGS PLAN', 'PEA & investments', 'Any'], ['SPARPLAN', 'PEA & investments', 'Any'], ["PLAN D'INVESTISSEMENT", 'PEA & investments', 'Any'], ['SAVEBACK', 'PEA & investments', 'Any'],
    ['LIVRET', 'Livret A', 'Any'], ['LDDS', 'LDDS', 'Any'],
    ['REVOLUT', 'Spent via Revolut', 'Out'], ['REVOLUT', 'Between my accounts', 'In'],
    ['AMERICAN EXPRESS', 'Card bill (closed)', 'Out'], ['AMERICAN EXPRESS', 'Other income & refunds', 'In'],
    ['EDF', 'Energy', 'Any'], ['ENGIE', 'Energy', 'Any'], ['TOTALENERGIES', 'Energy', 'Any'],
    ['BOUYGUES', 'Internet & mobile', 'Any'], ['FREE MOBILE', 'Internet & mobile', 'Any'], ['ORANGE SA', 'Internet & mobile', 'Any'], ['SFR', 'Internet & mobile', 'Any'],
    ['SOGESSUR', 'Home insurance', 'Any'], ['LOVYS', 'Home insurance', 'Out'], ['ACHEEL', 'Home insurance', 'Out'], ['LEMONADE', 'Home insurance', 'Out'], ['LEOCARE', 'Home insurance', 'Out'],
    ['ALLIANZ', 'Home insurance', 'Out'], ['DIRECT ASSURANCE', 'Home insurance', 'Out'], ['LUKO', 'Home insurance', 'Out'], ['MACIF', 'Home insurance', 'Out'], ['MAIF', 'Home insurance', 'Out'], ['MATMUT', 'Home insurance', 'Out'], ['HISCOX', 'Home insurance', 'Out'],
    ['SOBRIO', 'Bank fees', 'Any'], ['HORS ZONE EURO', 'Bank fees', 'Any'], ['COMMISSION', 'Bank fees', 'Out'], ['AGIOS', 'Bank fees', 'Out'], ['FRAIS ', 'Bank fees', 'Out'],
    ['APPLE.COM', 'Subscriptions', 'Any'], ['WELLPASS', 'Subscriptions', 'Any'], ['GYMLIB', 'Subscriptions', 'Any'], ['NETFLIX', 'Subscriptions', 'Any'], ['SPOTIFY', 'Subscriptions', 'Any'],
    ['DISNEY', 'Subscriptions', 'Any'], ['PRIME VIDEO', 'Subscriptions', 'Any'], ['CHATGPT', 'Subscriptions', 'Any'], ['OPENAI', 'Subscriptions', 'Any'], ['CLAUDE.AI', 'Subscriptions', 'Any'], ['ANTHROPIC', 'Subscriptions', 'Any'],
    ['COMUTITRES', 'Transport', 'Any'], ['NAVIGO', 'Transport', 'Any'],
    ['UBER EATS', 'Eating out & cafés', 'Any'], ['DELIVEROO', 'Eating out & cafés', 'Any'],
    ['MONOP', 'Groceries', 'Any'], ['FRANPRIX', 'Groceries', 'Any'], ['U EXPRESS', 'Groceries', 'Any'], ['N.S.S', 'Groceries', 'Any'], ['CARREFOUR', 'Groceries', 'Any'], ['AUCHAN', 'Groceries', 'Any'],
    ['LIDL', 'Groceries', 'Any'], ['PICARD', 'Groceries', 'Any'], ['NATURALIA', 'Groceries', 'Any'], ['INTERMARCHE', 'Groceries', 'Any'], ['LECLERC', 'Groceries', 'Any'], ['CASINO', 'Groceries', 'Any'],
    ['G20', 'Groceries', 'Any'], ['MARKET', 'Groceries', 'Any'], ['GRAND FRAIS', 'Groceries', 'Any'], ['BIOCOOP', 'Groceries', 'Any'],
    ['TOUR FIRST', 'Eating out & cafés', 'Any'], ['SUMUP', 'Eating out & cafés', 'Any'], ['SQ ', 'Eating out & cafés', 'Any'], ['CAFE', 'Eating out & cafés', 'Any'], ['RESTAU', 'Eating out & cafés', 'Any'],
    ['RAMEN', 'Eating out & cafés', 'Any'], ['PHO ', 'Eating out & cafés', 'Any'], ['TGTG', 'Eating out & cafés', 'Any'], ['TOO GOOD TO GO', 'Eating out & cafés', 'Any'], ['SMITH AND SON', 'Eating out & cafés', 'Any'],
    ['MONTAIGNE', 'Eating out & cafés', 'Any'], ['FAMILLE IRIS', 'Eating out & cafés', 'Any'], ['AFILAL', 'Eating out & cafés', 'Any'], ['OKITO', 'Eating out & cafés', 'Any'], ['HALLYU', 'Eating out & cafés', 'Any'],
    ['CORCORAN', 'Eating out & cafés', 'Any'], ['DEBONNAIRE', 'Eating out & cafés', 'Any'], ['FROG', 'Eating out & cafés', 'Any'], ['SECCO', 'Eating out & cafés', 'Any'], ['AREAS', 'Eating out & cafés', 'Any'],
    ['RELAY AIR', 'Eating out & cafés', 'Any'], ['KURUCA', 'Eating out & cafés', 'Any'], ['AYASHI', 'Eating out & cafés', 'Any'], ['MAISON SHAN', 'Eating out & cafés', 'Any'], ['LUCKY HOUSE', 'Eating out & cafés', 'Any'],
    ['FAURN', 'Eating out & cafés', 'Any'], ['CQF', 'Eating out & cafés', 'Any'], ['BOULANG', 'Eating out & cafés', 'Any'], ['STARBUCKS', 'Eating out & cafés', 'Any'], ['MCDO', 'Eating out & cafés', 'Any'],
    ['BURGER', 'Eating out & cafés', 'Any'], ['PIZZA', 'Eating out & cafés', 'Any'], ['SELECTA', 'Eating out & cafés', 'Any'], ['DAILY DEFENSE', 'Eating out & cafés', 'Any'], ['BELLY', 'Eating out & cafés', 'Any'],
    ['BERYTE', 'Eating out & cafés', 'Any'], ['RANA', 'Eating out & cafés', 'Any'], ['CATY', 'Eating out & cafés', 'Any'],
    ['UBR', 'Transport', 'Any'], ['UBER', 'Transport', 'Any'], ['SNCF', 'Transport', 'Any'], ['LIME', 'Transport', 'Any'], ['SMOVENGO', 'Transport', 'Any'],
    ['AIRBNB', 'Trips & holidays', 'Any'], ['RATP', 'Transport', 'Any'], ['BOLT', 'Transport', 'Any'], ['AIR FRANCE', 'Trips & holidays', 'Any'], ['BOOKING', 'Trips & holidays', 'Any'],
    ['TRANSAVIA', 'Trips & holidays', 'Any'], ['EASYJET', 'Trips & holidays', 'Any'], ['RYANAIR', 'Trips & holidays', 'Any'], ['MIDDLE EAST AIR', 'Trips & holidays', 'Any'], ['G7', 'Transport', 'Out'],
    ...['EUROSTAR', 'VUELING', 'LUFTHANSA', 'EMIRATES', 'TURKISH AIR', 'QATAR AIR', 'HOTEL', 'HOTELS.COM', 'EXPEDIA', 'ACCOR', 'IBIS', 'NOVOTEL', 'GETYOURGUIDE', 'TRAINLINE'].map((k) => [k, 'Trips & holidays', 'Any']),
    ['PHARMACIE', 'Health & pharmacy', 'Any'], ['HOSPITALIERE', 'Health & pharmacy', 'Any'], ['CPAM', 'Health & pharmacy', 'In'], ['AON', 'Health & pharmacy', 'In'], ['DOCTOLIB', 'Health & pharmacy', 'Any'],
    ['LAUNDRYHEAP', 'Other spending', 'Any'], ['LAVERIE', 'Other spending', 'Any'], ['PRESSING', 'Other spending', 'Any'],
    ['DECATHLON', 'Shopping & leisure', 'Any'], ['UNIQLO', 'Shopping & leisure', 'Any'], ['ABERCROMBIE', 'Shopping & leisure', 'Any'], ['GYMSHARK', 'Shopping & leisure', 'Any'], ['MYPROTEIN', 'Shopping & leisure', 'Any'],
    ['BULK', 'Shopping & leisure', 'Any'], ['HAHN', 'Shopping & leisure', 'Any'], ['DARTY', 'Shopping & leisure', 'Any'], ['CITADIUM', 'Shopping & leisure', 'Any'], ['ANYBUDDY', 'Shopping & leisure', 'Any'],
    ['FITNESS PARK', 'Shopping & leisure', 'Any'], ['HOOPS', 'Shopping & leisure', 'Any'], ['BARBER', 'Shopping & leisure', 'Any'], ['WU ET VU', 'Shopping & leisure', 'Any'], ['MAISON LFL', 'Shopping & leisure', 'Any'],
    ['ZARA', 'Shopping & leisure', 'Any'], ['FNAC', 'Shopping & leisure', 'Any'], ['AMAZON', 'Shopping & leisure', 'Any'], ['IKEA', 'Shopping & leisure', 'Any'], ['APPLE STORE', 'Shopping & leisure', 'Any'],
    ['GRAND REX', 'Shopping & leisure', 'Any'], ['PB CHATELET', 'Shopping & leisure', 'Any'],
    ['RETRAIT DAB', 'Other spending', 'Any'], ['COPY TOP', 'Other spending', 'Any'], ['DISTRIBEN', 'Other spending', 'Any'], ['AJKONSEIL', 'Other spending', 'Any'], ['IVS FRANCE', 'Other spending', 'Any'],
    ['LIMDIS', 'Other spending', 'Any'], ['MOMENTUM', 'Other spending', 'Any'], ['RIBEAU', 'Other spending', 'Any'], ['SEDPA', 'Other spending', 'Any'], ['RELAY', 'Other spending', 'Any'], ['TIMBRE FISCAL', 'Other spending', 'Any'],
    ['PRIME COMPTE', 'Other income & refunds', 'In'], ['PRIME PARRAINAGE', 'Other income & refunds', 'In'], ['REGULARISATION DE COMMISSION', 'Bank fees', 'Any'],
    // restaurants, bars and cafés seen on your statements
    ...['BRASSERI', 'BISTRO', 'PUB ', 'TAVERNE', 'CREPERIE', 'CHAWARMA', 'SHAWARMA', 'SHWAR', 'SCHWARTZ', 'TAWOUK', 'LEBANESE', 'PHENICIEN', 'FIVE GUYS', 'WINGSTOP', 'QUICK', 'OSAKA', 'SUSHI', 'KEBAB',
      'AMORINO', 'FOURNIL', 'BOUL ', 'GRILL', 'CANAILLES', 'COMPTOIR', 'WINE BAR', 'NEWREST', 'ROSEFOOD', 'SBX', 'SAAS F', 'SPECIMEN', "NIEL'S", 'ELY S BAR', 'CASTELLI', 'LUTECE', 'MABILLON', 'CONTRE ALLEE',
      'LA FAVORITE', 'BISOU', 'LOUIS PHILIPPE', 'SANCERNE', 'RONG SHUN', 'MANGEZ', 'DAKAR EAT', 'SHIFU', 'QASTI', "L'ACHTA", 'LILIANE', 'CHEZ ZAZA', 'P\'TIT BRETON', 'MOULIN D', 'LES 3 MALADROITS', 'FIBUSTIERS',
      'GEORGE V', 'TD PYRAMIDES', 'BBGN', 'SUNDAY*', 'GREAT CANADIA', 'GSM BONNARD', 'LOTUS', 'COMPAS D', 'AU RELAIS', 'BIENHEUREUSE', 'FERIA', 'MISTER GARDEN', 'LOURMEL', 'ETIENNE', 'SARL NAZAE', 'CHATEAU BOUL']
      .map((k) => [k, 'Eating out & cafés', 'Any']),
    ...['GAUMONT', 'PATHE', 'UGC ', 'CINE', 'BILLETREDUC', 'TICKETAC', 'COMEDY', 'DAZN', 'TENNIS', 'THE ONE BALL', 'NEONESS', 'TRAINING YOU', 'PUGIL', 'FOLIE DOUCE', 'LE CLUB', 'TOUR EIFFEL', 'PHOTOMATON',
      'MASSIMO', 'HOLLISTER', 'NIKE', 'AIGLE', 'WITHINGS', 'EXALT', 'SAUVAIN', 'FG LES HALLES']
      .map((k) => [k, 'Shopping & leisure', 'Any']),
    ...['STIB', 'TFL ', 'ESSO', 'TOTAL ', 'TERMINAL', 'SNCB', 'HEETCH', 'MARCEL', 'FREENOW'].map((k) => [k, 'Transport', 'Any']),
    ...['DOCTEUR', 'DR ', 'PHCIE', 'DENTIST', 'KINE', 'LABO', 'OPTIC'].map((k) => [k, 'Health & pharmacy', 'Any']),
    ...['MOPRIX', 'MARCHE DE', 'JARDIN DE NEUILLY', 'V H DISTRIBUTION', 'HD SEINE', 'HELIOS DISTRIB', 'AVIDIS', 'BERRIE', 'ENKAS', 'BARBIN FAMILY', 'AJEM'].map((k) => [k, 'Groceries', 'Any']),
    ['TOP-UP', 'Between my accounts', 'In'], ['TOPUP', 'Between my accounts', 'In'],
    ['WERO', 'Other income & refunds', 'In'], ['VIR INST RE', 'Other income & refunds', 'In'], ['VIR RECU', 'Other income & refunds', 'In'], ['TRANSFER TO ', 'Other spending', 'Out'],
  ];
  const txText = (t) => (t.desc + ' | ' + (t.det || []).join(' | ')).toUpperCase();
  // o: { bonusAbove: pay above this holds a bonus, main: the line sits on the account your savings are paid from }
  function categorise(t, rules, o) {
    const d = txText(t); const hit = (rules || []).concat(RULES).find(([kw, , dir]) => d.includes(String(kw).toUpperCase()) && (dir === 'In' ? t.amt > 0 : dir === 'Out' ? t.amt < 0 : true)); let c = hit ? hit[1] : 'To classify';
    if (c === 'Salary' && o && o.bonusAbove > 0 && t.amt > o.bonusAbove) c = 'Bonus';
    // a Livret A or LDDS only pays to and from the main account: the same words on another account's line are a move between your current accounts
    if ((c === 'Livret A' || c === 'LDDS') && !(o && o.main)) c = 'Between my accounts';
    return c;
  }
  const titleCase = (x) => String(x).toLowerCase().replace(/(^|[\s(/-])([a-zà-ÿ])/g, (m, a, b) => a + b.toUpperCase()).slice(0, 40);
  // a keyword that can become a rule, taken from the line
  function suggestKeyword(t) {
    const de = (t.det || []).find((l) => /^(DE|POUR)\s*:/.test(l));
    if (de) return de.replace(/^(DE|POUR)\s*:\s*/, '').trim().toUpperCase().slice(0, 30);
    let s = t.desc.toUpperCase().replace(/^CARTE X\d{4}\s+(TRANSF\s+)?\d\d\/\d\d\s+/, '').replace(/^PRELEVEMENT EUROPEEN \d+\s*/, '').replace(/^\d{6}\s+VIR\s+\w+\s+\w+\s*/, '');
    s = s.replace(/\*+\d+\*?/g, '').replace(/\s+\d{3,}.*$/, '').trim();
    return s.split(' ').slice(0, 3).join(' ').slice(0, 30);
  }
  const merchant = (t) => {
    const de = (t.det || []).find((l) => /^(DE|POUR( CPTE DE)?)\s*:/.test(l));
    if (de) return de.replace(/^(DE|POUR( CPTE DE)?)\s*:\s*/, '').replace(/\s+/g, ' ').trim();
    // bank CSV lines carry the payee inside the description ("PRELEVEMENT EUROPEEN DE: EDF ...", "VIR PERM POUR: LANDLORD"): use it, so they match the PDF lines
    const inl = /^(?:\d{6}\s+)?(?:PRELEVEMENT EUROPEEN|VIR PERM|VIR (?:EUROPEEN |INTL )?EMIS(?: LOGITEL| INTERNET)?|VIR RECU|VIR INST RE|VIR INSTANTANE EMIS LOGITEL)\s+(?:\d+[A-Z]?\s+)?(?:WERO\s+)?(?:DE|POUR(?: CPTE DE)?)\s*:\s*(.+?)(?=\s+(?:ID|MOTIF|REF|DATE|CHEZ|MANDAT)\s*:|\s+\d\d\s\d\d\s|$)/.exec(t.desc || '');
    if (inl) return inl[1].replace(/\s+/g, ' ').trim();
    return t.desc.replace(/^CARTE X\d{4}\s+(TRANSF\s+)?\d\d\/\d\d\s+/, '').replace(/^PRELEVEMENT EUROPEEN \d+\s*/, '').replace(/^\d{6}\s+/, '').trim();
  };

  // ---------- recurring payments ----------
  function detectRecurring(txs, lastKey, nMonths) {
    const keys = []; for (let i = nMonths - 1; i >= 0; i--) keys.push(addMonths(lastKey, -i));
    const by = {};
    for (const t of txs) {
      if (!keys.includes(t.month) || t.amt >= 0) continue;
      if (!/PRELEVEMENT|VIR PERM|COTISATION/.test(t.desc) && !['Subscriptions'].includes(t.cat)) continue;
      const k = merchant(t).toUpperCase().replace(/\s+/g, ' ').slice(0, 40) + (/MOTIF:\s*(\S+)/.exec((t.det || []).join(' ')) || ['', ''])[1];
      (by[k] = by[k] || []).push(t);
    }
    return Object.entries(by).filter(([, l]) => new Set(l.map((t) => t.month)).size >= 2).map(([k, l]) => {
      l.sort((a, b) => a.date.localeCompare(b.date));
      const last = l[l.length - 1], prev = l[l.length - 2];
      return { key: k, name: merchant(last), cat: last.cat, last: -last.amt, prev: -prev.amt, day: +last.date.slice(8), months: new Set(l.map((t) => t.month)).size, lastDate: last.date };
    }).sort((a, b) => b.last - a.last);
  }

  // ---------- days away and day by day ----------
  const BOOKING = /AIR FRANCE|TRANSAVIA|\bMEA\b|MIDDLE EAST|PEGASUS|TURKISH|RYANAIR|EASYJET|\bKLM\b|LUFTHANSA|VUELING|AJET|ROYAL JORDANIAN|AEGEAN|SKYSCANNER|KAYAK|OPODO|EDREAMS/i;
  // a day is away when a purchase that day is in the Trips group (bookings aside) or in a foreign currency; gaps of up to two days inside a stay are filled
  // manual = { away: [[from, to]], home: [[from, to]] } corrects a stay by hand
  function daysAway(txs, from, to, manual) {
    const hit = new Set(); const foreign = (t) => /\b(USD|LBP)\b\s?[\d.,]+/.test(t.desc || '');
    for (const t of txs) { if (t.amt >= 0 || t.date < from || t.date > to) continue; if (bucket6Of(t.cat) === 'trips' ? !BOOKING.test(`${t.desc} ${(t.det || []).join(' ')}`) : foreign(t)) hit.add(t.date); }
    const days = []; for (let d = from; d <= to; d = dayAdd(d, 1)) days.push(d);
    const away = new Set(hit); const idx = days.map((d) => hit.has(d));
    for (let i = 0; i < days.length; i++) { if (idx[i]) continue; let j = i; while (j < days.length && !idx[j]) j++; const gap = j - i; if (i > 0 && j < days.length && gap <= 2) for (let k = i; k < j; k++) away.add(days[k]); i = j; }
    const inR = (d, rs) => (rs || []).some(([a, b]) => d >= a && d <= b);
    days.forEach((d) => { if (inR(d, (manual || {}).away)) away.add(d); if (inR(d, (manual || {}).home)) away.delete(d); });
    return away;
  }
  // day-to-day spending per day of a month: Everyday, Lifestyle and Trips; a line dated outside the month sits on its first or last day
  const FLEX = ['everyday', 'lifestyle', 'trips'];
  function flexDays(txs, key, from, len, skip) {
    const a = new Array(len).fill(0);
    txs.forEach((t) => { if (t.month !== key || (skip && skip(t)) || !FLEX.includes(bucket6Of(t.cat))) return; a[Math.max(0, Math.min(len - 1, dayIdx(from, t.date)))] -= t.amt; });
    return a;
  }
  const cumul = (a, upTo) => { let s = 0; return a.map((v, i) => (upTo != null && i > upTo ? null : (s += v))); };
  const medCurve = (curves, len) => Array.from({ length: len }, (_, i) => (curves.length ? median(curves.map((c) => c[Math.min(i, c.length - 1)])) : null));

  // ---------- reading a CSV ----------
  function parseCSV(text) {
    text = text.replace(/^﻿/, '');
    const firstLine = text.split(/\r?\n/)[0];
    const delim = [';', ',', '\t'].map((d) => [d, firstLine.split(d).length]).sort((a, b) => b[1] - a[1])[0][0];
    const rows = []; let row = [], cell = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
      else if (c === '"') q = true;
      else if (c === delim) { row.push(cell); cell = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
      else cell += c;
    }
    if (cell || row.length) { row.push(cell); rows.push(row); }
    const clean = rows.filter((r) => r.some((c) => c.trim()));
    const bare = clean[0].some((c) => /^\d{4}-\d\d-\d\d|^\d\d[/.]\d\d[/.]\d{2,4}$/.test(c.trim())); if (bare) clean.unshift(clean[0].map((_, i) => `Column ${i + 1}`)); const header = clean[0].map((h) => h.trim());
    const guess = (res) => header.findIndex((h) => res.some((re) => re.test(h)));
    const map = {
      date: guess([/^date$/i, /date op/i, /completed date/i, /^datum$/i, /^date\b/i, /started date/i, /timestamp/i]),
      desc: guess([/^description$/i, /libell/i, /^name$/i, /merchant/i, /payee/i, /bénéficiaire/i, /^note$/i, /description/i]),
      amount: guess([/^amount$/i, /^montant$/i, /^betrag$/i, /^value$/i, /amount/i, /montant/i]),
      debit: guess([/^d[ée]bit/i]), credit: guess([/^cr[ée]dit/i]),
    };
    if (bare) { const has = (re) => header.map((_, i) => i).filter((i) => clean.slice(1).every((r) => re.test(String(r[i] || '').trim()))), len = (i) => sum(clean.slice(1), (r) => String(r[i] || '').length); map.date = [...has(/^(\d{4}-\d\d-\d\d|\d\d[/.]\d\d[/.]\d{2,4})/), -1][0]; map.amount = [...has(/^[-+−]?[\d\s.,]*\d[.,]\d\d\s*€?$/), -1][0]; map.desc = [...header.keys()].filter((i) => i !== map.date && i !== map.amount).sort((x, y) => len(y) - len(x))[0]; if (map.desc == null) map.desc = -1; }
    return { header, rows: clean.slice(1), map, delim };
  }
  function csvToTx(parsed, map, account) {
    const out = []; const seen = {};
    const toIso = (s) => {
      s = s.trim();
      let m = s.match(/^(\d{4})-(\d\d)-(\d\d)/); if (m) return `${m[1]}-${m[2]}-${m[3]}`;
      m = s.match(/^(\d\d)[/.](\d\d)[/.](\d{4})/); if (m) return `${m[3]}-${m[2]}-${m[1]}`;
      m = s.match(/^(\d\d)[/.](\d\d)[/.](\d\d)$/); if (m) return `20${m[3]}-${m[2]}-${m[1]}`;
      return null;
    };
    const num = (s) => {
      if (s == null) return NaN; s = String(s).trim().replace(/[€\s ]/g, '');
      if (!s) return NaN;
      if (/,\d{1,2}$/.test(s)) s = s.replace(/\./g, '').replace(',', '.'); else s = s.replace(/,/g, '');
      return parseFloat(s);
    };
    for (const r of parsed.rows) {
      const date = toIso(r[map.date] || ''); if (!date) continue;
      let amt = map.amount >= 0 ? num(r[map.amount]) : NaN;
      if (isNaN(amt) && (map.debit >= 0 || map.credit >= 0)) {
        const d = num(r[map.debit]); const c = num(r[map.credit]);
        amt = (isNaN(c) ? 0 : Math.abs(c)) - (isNaN(d) ? 0 : Math.abs(d));
      }
      if (isNaN(amt) || amt === 0) continue;
      const desc = (r[map.desc] || '').trim() || '(no description)';
      const base = `${account}|${date}|${r2(amt)}|${desc}`; seen[base] = (seen[base] || 0) + 1;
      out.push({ id: hash(base + '|' + seen[base]), date, vdate: date, desc, det: [], amt: r2(amt), acct: account });
    }
    out.sort((a, b) => a.date.localeCompare(b.date));
    return out;
  }

  const Core = { r2, sum, hash, addMonths, MONTHS, monthLabel, fmtDate, dayIdx, dayAdd, median, budgetMonth, monthRange, covers, CATS, BUCKET6, BUCKET6_OF, setCats, catGroup, bucket6Of, incomeCats, otherIncomeCats, otherIncome, RULES, categorise, titleCase, suggestKeyword, merchant, detectRecurring, daysAway, flexDays, cumul, medCurve, parseCSV, csvToTx };
  if (typeof module !== 'undefined' && module.exports) module.exports = Core; else root.Core = Core;
})(typeof window !== 'undefined' ? window : globalThis);
