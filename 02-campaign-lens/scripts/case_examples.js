// Invented cases for the troubleshooter: the files of an account in which one cause is hidden, the examples on the first page, and the test.

// ---------- 1. An invented account with one hidden cause ----------
const DAMAGE = { // share of conversions that stop being recorded
  tag_broken:[.7, 1], consent:[.4, .75], ga4_event:[.9, 1], ga4_link:[.9, 1], autotag:[.5, .9], connector:[.9, 1], conn_source:[.9, 1], upload_bad:[.45, .9], wrong_primary:[.7, 1], goal_off:[.85, 1]
};
const EDITS = { budget:'Daily budget changed from INR 7200 to INR 3500', bid_change:'Target CPA changed from INR 900 to INR 450', ctr:'Responsive search ad headlines replaced', targeting:'Location targeting changed, 14 locations removed', wrong_primary:'Conversion action changed from Primary to Secondary', goal_off:'Campaign goal changed to Page views' };
function makeCase(issue, cause, source, seed) {
  let s = seed * 2654435761 >>> 0; const rnd = () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const between = (a, b) => a + (b - a) * rnd(), pick = a => a[Math.floor(rnd() * a.length)], gauss = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd());
  const count = m => { if (m > 40) return Math.max(0, Math.round(m + Math.sqrt(m) * gauss())); let k = 0, p = Math.exp(-m), q = rnd(); while (q > p) { q *= rnd(); k++; } return k; };
  const N = 77, days = Array.from({ length:N }, (_, i) => addDays('2026-09-28', i)), at = N - 3 - Math.round(between(8, 28)), one = ['goal_off', 'budget', 'bid_change', 'rank', 'ctr', 'targeting', 'waste', 'aud_mode'].includes(cause), hit = 'Generic search', cost = issue === 'cost', size = between(.8, 1.8), cvr = between(.03, .055);
  const loss = DAMAGE[cause] ? between(...DAMAGE[cause]) : 0, weak = between(.4, .65), more = between(.28, .45), dear = between(1.5, 2), few = cause === 'billing' ? between(0, .08) : between(.25, .6);
  const from = cause === 'double' && rnd() < .5 ? 0 : at, csv = { campaigns:['Day,Campaign,Campaign type,Currency code,Cost,Impr.,Clicks,Conversions,Conv. value,Search impr. share,Search lost IS (budget),Search lost IS (rank)'], truth:['Date,Orders'], ga4:['Date,Key events'], actions:['Day,Conversion action,Conversions'], changes:['Date & time,User,Campaign,Ad group,Changes'] };
  const sh = (a, b) => { const x = 100 * a / b; return x < 10 ? '< 10%' : x > 90 ? '> 90%' : x.toFixed(2) + '%'; };
  days.forEach((day, i) => {
    const on = i >= at, week = [1, .97, .95, .98, 1.05, 1.12, 1.08][i % 7]; let real = 0, seen = 0;
    [['Brand search', 'Search', 900, .12, 9, 2.5], [hit, 'Search', 7000, .05, 23, 1], ['Shopping', 'Shopping', 10000, .014, 10, 1]].forEach(([name, type, n, ctr, cpc, rate]) => {
      const me = on && (!one || name === hit), it = c => me && cause === c, gone = ['disapproved', 'targeting', 'demand', 'billing', 'aud_mode'].some(it) && !(cost && cause === 'targeting');
      const e = count(n * size * week * between(.92, 1.08) * (gone ? few : 1)), lb = between(.02, .06) + (it('budget') ? more : 0), lr = between(.1, .18) + (!cost && (it('rank') || it('bid_change')) ? more : 0), b = Math.round(e * lb), r = Math.round(e * lr), impr = Math.max(0, e - b - r);
      let clicks = count(impr * ctr * (it('ctr') ? weak : 1)); const good = clicks; if (it('waste')) clicks = Math.round(clicks * (cost ? 1.9 : 1.2));
      const price = cpc * between(.94, 1.06) * (cost && (it('rank') || it('bid_change') || it('ctr')) ? dear : 1), sold = count(good * cvr * rate * (it('site') || (cost && it('targeting')) ? weak : 1));
      let rec = sold; if (me && loss) { rec = 0; for (let k = 0; k < sold; k++) if (rnd() > loss) rec++; } if (cause === 'double' && i >= from) rec = sold + count(sold * .95);
      real += sold; seen += rec; csv.campaigns.push([day, name, type, 'INR', (clicks * price).toFixed(2), impr, clicks, rec.toFixed(2), (rec * 2400).toFixed(2), sh(impr, e || 1), sh(b, e || 1), sh(r, e || 1)].join(','));
    });
    const other = count(size * 9 * (cause === 'demand' && on ? few : cause === 'site' && on ? weak : 1) * week), all = real + other, seesAll = !(on && (cause === 'consent' || cause === 'ga4_event' || (cause === 'tag_broken' && source === 'ga4'))); let events = 0; for (let k = 0; k < all; k++) if (rnd() < .92 * (seesAll ? 1 : 1 - loss)) events++;
    csv.truth.push(`${day},${all}`); csv.ga4.push(`${day},${events}`);
    const half = cause === 'double' && i >= from ? Math.round(seen / 2) : seen, adds = count(90 * size * (on && ['consent', 'autotag'].includes(cause) ? 1 - loss : on && cause === 'site' ? weak : 1) * (on && ['demand', 'billing', 'disapproved'].includes(cause) ? few : 1));
    csv.actions.push(`${day},Purchase (${source === 'ga4' ? 'GA4' : source === 'crm' ? 'CRM import' : 'website tag'}),${half}`, `${day},Add to cart,${adds}`); if (cause === 'double') csv.actions.push(`${day},Purchase (GA4 import),${i >= from ? seen - half : 0}`);
  });
  const log = [[N - 5, 'Shopping', 'Campaign label added'], [at - 9, 'Brand search', '2 sitelinks updated'], [at - 20, hit, '4 negative keywords added']]; if (EDITS[cause] && rnd() < .85) log.push([at, hit, EDITS[cause]]);
  log.sort((a, b) => b[0] - a[0]).forEach(([i, c, t]) => csv.changes.push(`${days[i]},analyst@example.com,${c},,"${t}"`));
  const terms = ['Search term,Match type,Added/Excluded,Campaign,Clicks,Cost,Conversions'], bad = cause === 'waste' ? [['dress drawing', 420], ['fashion designing course', 380], ['dress for rent', 300], ['how to stitch a dress', 240]] : [['dress drawing', 45]];
  [['womens dresses online', 620], ['party wear dress', 540], ['cotton kurta for women', 480], ['black dress', 360], ['maxi dress online', 330], ['kurta set', 300], ['floral dress', 190]].forEach(([t, n]) => terms.push(`${t},Phrase match,Added,${hit},${n},${(n * 23).toFixed(2)},${Math.max(1, count(n * cvr))}`)); bad.forEach(([t, n]) => terms.push(`${t},Broad match,None,${hit},${n},${(n * 22).toFixed(2)},0`));
  const text = Object.fromEntries(Object.entries(csv).map(([k, l]) => [k, l.join('\n') + '\n'])); text.terms = terms.join('\n') + '\n';
  return { issue, cause, source, seed, text, start:days[at], rnd, pick, always:from === 0 };
}
// What the user would see on a screen. usual: the most typical answer. Otherwise it is drawn, so some answers mislead.
function screenAnswer(made, id, st, usual) {
  const outs = CHECK[id].options.map(o => [o[0], pOut(id, made.cause, o[0], st)]); if (usual) return outs.sort((a, b) => b[1] - a[1])[0][0];
  let t = made.rnd() * outs.reduce((s, o) => s + o[1], 0); for (const [o, p] of outs) if ((t -= p) <= 0) return o; return outs[0][0];
}
const CASE_FILE = { campaigns:'campaign_report_by_day.csv', truth:'real_orders_by_day.csv', ga4:'ga4_key_events_by_day.csv', actions:'conversions_by_action.csv', changes:'change_history_report.csv', terms:'search_terms_report.csv' };
function answerFrom(made, st, id, usual) { // answers one check from the invented account
  if (!CHECK[id].file) return addAnswer(st, id, { out:screenAnswer(made, id, st, usual) });
  const parsed = CASE_READ[id](made.text[id]), r = readCase(st, id, parsed); st.files[id] = parsed; addAnswer(st, id, { ...r, via:'file', name:CASE_FILE[id] });
}

// ---------- 2. Examples on the first page ----------
const EXAMPLES = [
  { name:'Sales fell in Google Ads, but not in the shop', small:'Campaign report, shop orders, GA4', issue:'conv_drop', cause:'tag_broken', source:'tag', truthFrom:'shop', account:'Example fashion shop', campaign:'', seed:11 },
  { name:'Google Ads shows more sales than the shop', small:'Two conversion actions, GA4', issue:'mismatch', cause:'double', source:'tag', truthFrom:'shop', account:'Example furniture shop', campaign:'', seed:24 },
  { name:'Leads from the CRM stopped arriving', small:'CRM, Data manager', issue:'conv_drop', cause:'connector', source:'crm', truthFrom:'crm', account:'Example training school', campaign:'', seed:35 },
  { name:'A campaign almost stopped showing', small:'Status, change history', issue:'no_show', cause:'bid_change', source:'', truthFrom:'', account:'Example travel agency', campaign:'Generic search', seed:42 },
  { name:'A remarketing list does not grow', small:'Audience manager, tags', issue:'audience', cause:'aud_source', source:'tag', truthFrom:'', account:'Example beauty shop', campaign:'', seed:53 },
  { name:'Cost per sale went up', small:'Search terms', issue:'cost', cause:'waste', source:'tag', truthFrom:'shop', account:'Example gift shop', campaign:'Generic search', seed:61 }
];
const madeFor = st => S.made && S.made.seed === st.example.seed ? S.made : S.made = makeCase(st.example.issue, st.example.cause, st.example.source, st.example.seed);
function exampleCase(x) { const made = makeCase(x.issue, x.cause, x.source, x.seed); return newCase({ issue:x.issue, account:x.account, cid:'000-000-0000', campaign:x.campaign, type:x.campaign ? 'Search' : '', since:x.issue === 'audience' || made.always ? '' : made.start, always:made.always && x.issue !== 'audience', source:x.source, truthFrom:x.truthFrom, example:x, step:'check' }); }
function finishExample(st) { let id, n = 0; while ((id = nextCheck(st)) && n++ < 14) { try { answerFrom(madeFor(st), st, id, true); } catch (e) { addAnswer(st, id, { out:null, via:'skip' }); } } st.step = 'result'; return st; }

// ---------- 3. The test: hide a cause, let the tool ask, and see if it finds the cause ----------
function testCases(n = 400, first = 20001) {
  const by = {}, all = { n, right:0, two:0, asked:0, sure:0, sureRight:0, unsure:0, unsureRight:0, misses:{} };
  for (let i = first; i < first + n; i++) {
    const d = makeCase('conv_drop', 'no_drop', 'tag', i), issue = Object.keys(ISSUE)[i % Object.keys(ISSUE).length], source = d.pick(issue === 'audience' ? ['tag', 'ga4', 'list'] : issue === 'connection' ? ['ga4', 'crm'] : ['tag', 'tag', 'ga4', 'crm']), cause = d.pick(Object.keys(ISSUE[issue].causes).filter(c => setupFactor(c, { issue, source }) >= .2)), made = makeCase(issue, cause, source, i), r = made.rnd();
    const st = newCase({ issue, source, step:'check', campaign:made.rnd() < .4 && !['demand', 'billing'].includes(cause) ? 'Generic search' : '', since:r < .6 && !made.always ? addDays(made.start, Math.round(made.rnd() * 4 - 2)) : '' }); let id, k = 0;
    while ((id = nextCheck(st)) && k++ < 14) { if (made.rnd() < .1) { addAnswer(st, id, { out:null, via:'skip' }); continue; } try { answerFrom(made, st, id, false); } catch (e) { addAnswer(st, id, { out:null, via:'skip' }); all.errors = (all.errors || 0) + 1; all.lastError = `${i} ${issue} ${cause} ${id}: ${e.message}`; } }
    const l = ranked(likely(st)), ok = l[0][0] === cause, o = by[issue] = by[issue] || { n:0, right:0, two:0, asked:0 }; o.n++; o.right += ok; o.two += ok || l[1][0] === cause; o.asked += st.log.length;
    all.right += ok; all.two += ok || l[1][0] === cause; all.asked += st.log.length; if (l[0][1] >= .9) { all.sure++; all.sureRight += ok; } if (l[0][1] < .65) { all.unsure++; all.unsureRight += ok; } if (!ok) { const m = `${issue}: ${cause} > ${l[0][0]}`; all.misses[m] = (all.misses[m] || 0) + 1; }
  }
  return { by, all };
}
function caseTestCards() {
  const { by, all } = S.caseTest = S.caseTest || testCases(), p = (a, b) => b ? pct(a / b) : '–';
  return [tile('Right cause found', p(all.right, all.n), `${all.right} of ${all.n} invented cases`, '#d6eef0'), tile('In the first two', p(all.two, all.n), 'the hidden cause was first or second', '#e2e6fa'), tile('When it says “Very likely”', p(all.sureRight, all.sure), `right in ${all.sureRight} of ${all.sure}`, '#e3f3da'), tile('Checks needed', (all.asked / all.n).toFixed(1), 'on average for one case', '#ffe8c4'),
    card('c12', 'Can the troubleshooter find a hidden cause?', 'Each case is an invented account with one hidden cause. The tool read its files and asked its questions. One in ten checks was skipped, some screens gave a misleading answer, and the start date was often wrong by a day or two or missing.', table([['Problem', x => ISSUE[x[0]].name], ['Cases', x => int(x[1].n), 1], ['Right cause', x => p(x[1].right, x[1].n), 1], ['First or second', x => p(x[1].two, x[1].n), 1], ['Checks asked', x => (x[1].asked / x[1].n).toFixed(1), 1]], Object.entries(by)),
      el('p', 'note part', 'Read this with care. The screen answers were drawn from the same estimates that the tool uses, so this shows that the logic works. It does not show that the estimates fit real accounts. Expect lower numbers with real ones.'))];
}
