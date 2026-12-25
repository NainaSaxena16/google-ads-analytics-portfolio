// Experiments: the original campaign (A) against the experiment (B). Who won, is it real or luck, and what to do now.

// ---------- 1. The maths ----------
// Conversions are counts, so log(B / A) has a standard error of about sqrt(1/a + 1/b).
// Real accounts vary more than pure counting, so the error is made 15% larger and gets 5% on top. The test page shows how often it is wrong.
const XP_WIDE = 1.15, Z = 1.96;
const ncdf = z => { const t = 1 / (1 + .2316419 * Math.abs(z)), d = .3989423 * Math.exp(-z * z / 2), p = d * t * (.3193815 + t * (-.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return z > 0 ? 1 - p : p; };
function ratio(a, b, se) { if (!(a > 0 && b > 0)) return null; const m = Math.log(b / a), s = Math.hypot(se * XP_WIDE, .05); return { change:Math.exp(m) - 1, low:Math.exp(m - Z * s) - 1, high:Math.exp(m + Z * s) - 1, p:2 * (1 - ncdf(Math.abs(m) / s)), se:s, m }; }
// x: { name, goal:'cpa'|'roas'|'conv', split (share of B), days, delay, a:{impr,clicks,cost,conv,value}, b:{...} }
function judgeExperiment(x) {
  const a = x.a, b = x.b, split = x.split || .5, k = (1 - split) / split, seC = Math.sqrt(1 / Math.max(a.conv, .5) + 1 / Math.max(b.conv, .5)), seK = Math.sqrt(1 / Math.max(a.clicks, 1) + 1 / Math.max(b.clicks, 1));
  // Values differ from order to order. Without single orders, the spread of one order is taken as 80% of its average.
  const seV = seC * Math.sqrt(1 + .64), m = {};
  m.conv = { name:'Conversions', up:1, r:ratio(a.conv, b.conv * k, seC), a:a.conv, b:b.conv }; m.cpa = { name:'Cost per conversion', up:-1, r:ratio(a.cost / (a.conv || 1), b.cost / (b.conv || 1), seC), a:a.conv ? a.cost / a.conv : null, b:b.conv ? b.cost / b.conv : null, money:1 };
  if (a.value && b.value) { m.value = { name:'Conversion value', up:1, r:ratio(a.value, b.value * k, seV), a:a.value, b:b.value, money:1 }; m.roas = { name:'Return on ad spend', up:1, r:ratio(a.value / a.cost, b.value / b.cost, seV), a:a.value / a.cost, b:b.value / b.cost, ratio:1 }; }
  m.cvr = { name:'Conversion rate', up:1, r:ratio(a.conv / a.clicks, b.conv / b.clicks, seC), a:a.conv / a.clicks, b:b.conv / b.clicks, rate:1 };
  if (a.impr && b.impr) m.ctr = { name:'Click-through rate', up:1, r:ratio(a.clicks / a.impr, b.clicks / b.impr, seK), a:a.clicks / a.impr, b:b.clicks / b.impr, rate:1 };
  m.cpc = { name:'Cost per click', up:-1, r:ratio(a.cost / a.clicks, b.cost / b.clicks, .02), a:a.cost / a.clicks, b:b.cost / b.clicks, money:1, plain:1 };
  m.cost = { name:'Cost', up:0, r:ratio(a.cost, b.cost * k, .02), a:a.cost, b:b.cost, money:1, plain:1 };
  const goal = m[x.goal] ? x.goal : 'cpa', main = m[goal], r = main.r, few = Math.min(a.conv, b.conv), good = r ? r.change * main.up : 0, sure = r && r.p < .05 && few >= 10;
  const weeks = x.days / 7, spend = m.cost.r ? m.cost.r.change : 0, checks = [];
  const note = (ok, text, fix) => checks.push({ ok, text, fix });
  const young = x.days < 28 || (x.days - 7 < 2 * (x.delay || 0));
  note(x.days >= 28, x.days >= 28 ? `It ran ${x.days} days. Google suggests 4 to 6 weeks.` : `It ran only ${x.days} days. Google suggests 4 to 6 weeks.`, 'Let it run. The first days are learning time.');
  note(x.skipped !== false, x.skipped !== false ? 'The first 7 days are left out.' : 'The first 7 days are included.', 'Choose dates from day 8. Both sides still learn in the first week.');
  note(few >= 30, few >= 30 ? `Both sides have 30 or more conversions (${int(a.conv)} and ${int(b.conv)}).` : `One side has only ${int(few)} conversions. Luck is strong below 30.`, 'Run longer, or test in a campaign with more conversions.');
  note(Math.abs(spend) <= .15, Math.abs(spend) <= .15 ? 'Both sides spent about the same for their share.' : `The experiment spent ${pct(Math.abs(spend))} ${spend > 0 ? 'more' : 'less'} than its share.`, goal === 'conv' ? 'Do not compare only conversions. Look at cost per conversion too.' : 'More spend often costs more per conversion. Read the result with the extra conversions in mind.');
  if (x.one != null) note(x.one, x.one ? 'Only one thing was changed.' : 'Several things were changed at once.', 'You cannot tell which change worked. Test the most important one alone next time.');
  // How much longer? Conversions needed to be 80% likely to prove a change of this size.
  const size = r ? Math.max(Math.abs(r.m), .05) : .2, need = 2 * ((Z + .84) * XP_WIDE / size) ** 2 * (goal === 'roas' || goal === 'value' ? 1.64 : 1), perDay = (a.conv + b.conv) / 2 / x.days, left = perDay ? Math.max(0, Math.ceil((need - (a.conv + b.conv) / 2) / perDay)) : null;
  let verdict, head, todo, avoid;
  if (!r || few < 5) { verdict = 'early'; head = 'Too few conversions to say anything'; todo = [`Keep it running. Now there are ${int(a.conv)} and ${int(b.conv)} conversions.`, 'Check that both sides record conversions.', 'If volume stays this low, test a larger change or a bigger campaign.']; avoid = 'Do not apply it because the first numbers look good.'; }
  else if (sure && good > 0 && !young) { verdict = 'win'; head = 'The experiment won'; todo = ['Apply the experiment to the original campaign.', 'Change nothing else for 2 weeks, and watch the same number.', 'Write down what was tested and the result. Then test the next idea.']; avoid = 'Do not expect exactly the same gain. The real effect is somewhere in the range.'; }
  else if (sure && good > 0) { verdict = 'early'; head = 'It is ahead, but stop too early and you can be wrong'; todo = [`Run it until day 28${x.delay > 10 ? ' or longer, because your customers decide slowly' : ''}.`, 'Then look again. Apply it if it is still ahead.']; avoid = 'Do not check every day and stop at the first good day.'; }
  else if (sure && good < 0) { verdict = 'lose'; head = 'The experiment is worse'; todo = ['End the experiment and keep the original.', 'Look at the numbers below to see which step failed: click, conversion or price.', 'Use what you learned in the next test.']; avoid = 'Do not extend it, hoping that it turns.'; }
  else if (x.days >= 42 && Math.abs(r.low) < .15 && Math.abs(r.high) < .15) { verdict = 'same'; head = 'No difference that matters'; todo = ['Keep the version that is easier to manage.', 'Test something larger: another offer, landing page or bid strategy.']; avoid = 'Do not apply it only because it is 1% or 2% ahead.'; }
  else { verdict = 'early'; head = 'Not decided yet'; todo = [left != null && left <= 60 && left > 0 ? `Run it about ${left} more days. If the difference stays this size, it will then be clear.` : 'At this speed it would take more than 2 months. End it and test a larger change.', 'Do not change budget, target or ads of either side in this time.']; avoid = 'Do not call a winner yet. A difference like this can be luck.'; }
  const luck = r ? r.p : 1;
  return { x, m, goal, main, r, good, sure, verdict, head, todo, avoid, checks, luck, left, weeks };
}
const XP_VERDICT = { win:['Apply it', 'ok'], lose:['End it', 'fix'], same:['No difference', 'open'], early:['Keep running', 'watch'] };

// ---------- 2. Reading a file ----------
// One row for each side. Columns: Experiment, Arm, and the usual numbers. Google Ads names the sides Base/Control and Trial/Experiment.
function readExperiments(text) {
  const rows = csvRows(text), norm = s => s.toLowerCase().replace(/\s+/g, ' '), names = { exp:['experiment', 'experiment name', 'test'], arm:['arm', 'campaign experiment type', 'experiment arm', 'side', 'version', 'campaign', 'type'], split:['split', 'traffic split', 'experiment split'], days:['days'], cost:COLUMN.cost, impr:COLUMN.impr, clicks:COLUMN.clicks, conv:COLUMN.conv, value:COLUMN.value };
  const h = rows.findIndex(r => r.some(c => names.conv.includes(norm(c))) && r.some(c => names.cost.includes(norm(c)))); if (h < 0) throw new Error('I need the columns Arm, Cost, Clicks and Conversions, with one row for each side.');
  const at = Object.fromEntries(Object.entries(names).map(([k, l]) => [k, l.map(n => rows[h].findIndex(c => norm(c) === n)).find(i => i >= 0) ?? -1])), by = {};
  rows.slice(h + 1).filter(r => r.length > 3 && !/^total/i.test(r[0])).forEach(r => { const name = at.exp >= 0 ? r[at.exp] : 'Experiment', arm = at.arm >= 0 ? r[at.arm] : '', e = by[name] = by[name] || { name, arms:[], split:.5, days:spanOf(text) }; e.arms.push({ arm, ...Object.fromEntries(['impr', 'clicks', 'cost', 'conv', 'value'].map(k => [k, at[k] < 0 ? 0 : number(r[at[k]]) || 0])) }); if (at.days >= 0) e.days = number(r[at.days]) || e.days; if (at.split >= 0 && isB(arm)) e.split = share(r[at.split]) > 1 ? share(r[at.split]) / 100 : share(r[at.split]) || .5; });
  const list = Object.values(by).filter(e => e.arms.length === 2).map(e => { const j = e.arms.findIndex(x => isB(x.arm)), b = j < 0 ? 1 : j; return { name:e.name, split:e.split, days:e.days, delay:3, goal:e.arms.every(x => x.value) ? 'roas' : 'cpa', a:e.arms[1 - b], b:e.arms[b], skipped:true, one:null }; });
  if (!list.length) throw new Error('Each experiment needs exactly two rows: the original and the experiment.'); return list;
}
const isB = s => /experiment|trial|treatment|variant|test|\bb\b/i.test(s) && !/base|control|original/i.test(s);
const XP_SAMPLE = [
  { name:'Target CPA instead of Maximize clicks', goal:'cpa', split:.5, days:42, delay:4, skipped:true, one:true, a:{ impr:61200, clicks:3110, cost:71500, conv:118, value:0 }, b:{ impr:58800, clicks:2790, cost:69800, conv:171, value:0 } },
  { name:'New landing page for sofas', goal:'cpa', split:.5, days:16, delay:6, skipped:true, one:true, a:{ impr:24100, clicks:1290, cost:38700, conv:27, value:378000 }, b:{ impr:23900, clicks:1310, cost:39200, conv:36, value:497000 } },
  { name:'Broad match with smart bidding', goal:'roas', split:.5, days:35, delay:5, skipped:true, one:true, a:{ impr:44800, clicks:2240, cost:60400, conv:104, value:312000 }, b:{ impr:71200, clicks:3390, cost:74100, conv:67, value:193000 } },
  { name:'Headline with price, against headline with delivery time', goal:'cpa', split:.5, days:56, delay:3, skipped:true, one:true, a:{ impr:702000, clicks:38100, cost:836000, conv:2612, value:0 }, b:{ impr:699500, clicks:38300, cost:839000, conv:2598, value:0 } }
];
const xpCsv = () => 'Experiment,Arm,Days,Split,Cost,Impr.,Clicks,Conversions,Conv. value\n' + XP_SAMPLE.flatMap(x => [['Original', x.a], ['Experiment', x.b]].map(([n, s]) => [`"${x.name}"`, n, x.days, '50%', s.cost, s.impr, s.clicks, s.conv, s.value].join(','))).join('\n') + '\n';

// ---------- 3. The test: how often is the answer wrong? ----------
function testExperiments(n = 2000) {
  let s = 4242; const rnd = () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }, gauss = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd()), count = m => { if (m > 40) return Math.max(0, Math.round(m + Math.sqrt(m) * gauss())); let k = 0, p = Math.exp(-m), q = rnd(); while (q > p) { q *= rnd(); k++; } return k; };
  const run = lift => { let win = 0, lose = 0; for (let i = 0; i < n; i++) { const c = 40 + 260 * rnd(), clicks = c / .05, v = () => Math.exp(.04 * gauss()), side = f => ({ impr:clicks * 20, clicks:count(clicks), cost:clicks * 20 * Math.exp(.03 * gauss()), conv:count(c * f * v()), value:0 }), r = judgeExperiment({ goal:'cpa', split:.5, days:42, delay:3, a:side(1), b:side(1 + lift) }); if (r.verdict === 'win') win++; if (r.verdict === 'lose') lose++; } return { win:win / n, lose:lose / n }; };
  return { none:run(0), good:run(.3), great:run(.5), n };
}
