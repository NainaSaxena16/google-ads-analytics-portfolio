// The troubleshooter. The user names a problem. It asks one thing at a time, reads the files it asked for,
// updates how likely each cause is, and picks the next check that can separate the causes that are left.

// ---------- 1. Choosing the next check ----------
function pOut(id, cause, out, st) {
  const c = CHECK[id]; let row = c.t[cause]; if (typeof row === 'function') row = row(st);
  if (!row) return Math.max(.01, c.base[out] || 0);
  if (out in row) return Math.max(.01, row[out]);
  const known = Object.values(row).reduce((s, x) => s + x, 0), rest = 1 - Object.keys(row).reduce((s, k) => s + (c.base[k] || 0), 0);
  return Math.max(.01, rest > 0 ? (1 - known) * (c.base[out] || 0) / rest : 0);
}
function scale(p) { const t = Object.values(p).reduce((s, x) => s + x, 0) || 1; for (const k in p) p[k] /= t; return p; }
const spread = p => -Object.values(p).reduce((s, x) => s + (x > 0 ? x * Math.log2(x) : 0), 0); // entropy: 0 means sure, high means many causes are open
function likely(st) { // Bayes' rule: start from how common each cause is, then multiply by how well it fits each answer
  const p = {}; for (const [c, w] of Object.entries(ISSUE[st.issue].causes)) p[c] = w * setupFactor(c, st); scale(p);
  st.log.forEach(a => { if (a.out) for (const c in p) p[c] *= pOut(a.id, c, a.out, st); scale(p); });
  return p;
}
function gain(id, p, st) { // how much uncertainty this check is expected to remove
  let after = 0;
  for (const out of Object.keys(CHECK[id].base)) { const q = {}; let t = 0; for (const c in p) t += q[c] = p[c] * pOut(id, c, out, st); for (const c in q) q[c] /= t; after += t * spread(q); }
  return spread(p) - after;
}
const ranked = p => Object.entries(p).sort((a, b) => b[1] - a[1]);
function openChecks(st) { return Object.keys(CHECK).filter(id => CHECK[id].issues.includes(st.issue) && !st.log.some(a => a.id === id) && (!CHECK[id].when || CHECK[id].when(st))); }
function nextCheck(st) {
  st.p = likely(st); const open = openChecks(st), top = ranked(st.p)[0][1], real = st.log.filter(a => a.out).length;
  if (top >= .9 && real >= 3 && !(st.more > st.log.length)) return null;
  const start = ISSUE[st.issue].first.find(id => open.includes(id)); if (start) return start;
  const best = open.map(id => [id, gain(id, st.p, st) / CHECK[id].effort]).sort((a, b) => b[1] - a[1])[0];
  return best && (best[1] > .02 || real < 3 || st.more > st.log.length) ? best[0] : null;
}
// Which two causes does this check tell apart best? Shown as the reason for the question.
function reason(id, st) {
  const l = ranked(st.p).filter(x => x[1] > .04).slice(0, 6).map(x => x[0]); let best = null;
  l.forEach((a, i) => l.slice(i + 1).forEach(b => { const d = Object.keys(CHECK[id].base).reduce((s, o) => s + Math.abs(pOut(id, a, o, st) - pOut(id, b, o, st)), 0) * (st.p[a] + st.p[b]); if (!best || d > best.d) best = { a, b, d }; }));
  return best && best.d > .1 ? [best.a, best.b] : null;
}

// ---------- 2. Reading the files ----------
const CASE_READ = { campaigns:t => readCampaigns(t), changes:readChanges, terms:readTerms, actions:readActions, truth:t => readDaily(t, 'truth'), ga4:t => readDaily(t, 'ga4') };
const DAILY = {
  truth:{ what:'order file', count:/^(total )?(orders?|sales|purchases|transactions|leads|qualified leads|order count|number of orders|orders? placed|count)$/, id:/^(order id|order number|order name|order|lead id|transaction id|name|id)$/ },
  ga4:{ what:'GA4 file', count:/^(key events?|conversions|event count|ecommerce purchases|purchases|transactions|total purchasers)$/, id:/^$/ }
};
function anyDay(s) {
  const t = (s || '').trim(); let m;
  if (m = t.match(/^(\d{4})[-/.]?(\d\d)[-/.]?(\d\d)(?!\d)/)) return `${m[1]}-${m[2]}-${m[3]}`;
  if (/[a-z]{3}/i.test(t) && (m = t.match(/[a-z]{3,9}\.? \d{1,2},? \d{4}|\d{1,2} [a-z]{3,9},? \d{4}/i))) return isoDay(m[0]);
  if (/^\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}/.test(t)) throw new Error(`The date "${t}" can be read in two ways. Save the dates like 2026-12-13 and add the file again.`);
  return null;
}
// One number per day. Also reads a list with one row for each order.
function readDaily(text, kind) {
  const rows = csvRows(text).filter(r => r.some(c => c) && !/^#(\s|-|$)/.test(r[0])), low = s => s.toLowerCase().replace(/\s+/g, ' ').trim(), K = DAILY[kind], isDate = h => /^(date|day|order date|created at|created|date created|lead date|transaction date)$/.test(h);
  const top = rows.findIndex(r => r.some(c => isDate(low(c)))); if (top < 0) throw new Error(`The ${K.what} has no Date column.`);
  const head = rows[top].map(low), d = head.findIndex(isDate), body = rows.slice(top + 1); let n = head.findIndex(h => K.count.test(h)), byDay = {};
  // "Order" can be a number of orders or an order number. It is a count only if the values are small numbers that repeat days do not.
  const id = head.findIndex(h => K.id.test(h)), days = body.map(r => anyDay(r[d])), many = new Set(days.filter(Boolean)).size < .7 * days.filter(Boolean).length;
  if (n < 0 && id < 0 && head.length === 2) n = 1 - d;
  if (n >= 0 && !(id >= 0 && many && kind === 'truth' && n === id)) body.forEach((r, i) => { if (days[i]) byDay[days[i]] = (byDay[days[i]] || 0) + (number(r[n]) || 0); });
  else if (id >= 0) { const seen = new Set(); body.forEach((r, i) => { if (days[i] && r[id] && !seen.has(r[id])) { seen.add(r[id]); byDay[days[i]] = (byDay[days[i]] || 0) + 1; } }); }
  else throw new Error(`I cannot find the number of ${kind === 'ga4' ? 'key events' : 'orders'} in the ${K.what}. Name the column "${kind === 'ga4' ? 'Key events' : 'Orders'}".`);
  const all = Object.keys(byDay).sort(); if (all.length < 14) throw new Error(`The ${K.what} has only ${all.length} days. I need the weeks before the problem too.`);
  return { byDay, from:all[0], to:all[all.length - 1] };
}
function readActions(text) {
  const { at, rows } = readTable(text, ['day', 'action', 'conv'], 'conversion action report'), by = {};
  rows.forEach(r => { const day = anyDay(r[at.day]); if (!day) return; const a = by[r[at.action]] = by[r[at.action]] || { name:r[at.action], byDay:{} }; a.byDay[day] = (a.byDay[day] || 0) + (number(r[at.conv]) || 0); });
  const list = Object.values(by), all = list.flatMap(a => Object.keys(a.byDay)).sort(); if (!list.length) throw new Error('The conversion action report has no daily rows.');
  return { list, from:all[0], to:all[all.length - 1] };
}

// ---------- 3. What each file says ----------
const f1 = x => x < 20 ? (Math.round(x * 10) / 10).toString() : int(x), longDay = s => new Date(s + 'T00:00:00Z').toLocaleDateString('en-GB', { day:'numeric', month:'short', year:'numeric', timeZone:'UTC' });
const caseWin = st => (st.log.find(a => a.id === 'campaigns' && a.an) || {}).an;
function campaignsFor(data, text) {
  const t = (text || '').trim().toLowerCase(); if (!t) return { list:data.campaigns, scope:'Whole account' };
  const digits = t.replace(/\D/g, ''), hit = data.campaigns.filter(c => c.name.toLowerCase() === t || (c.id && digits && c.id.replace(/\D/g, '') === digits)), near = hit.length ? hit : data.campaigns.filter(c => c.name.toLowerCase().includes(t));
  return near.length ? { list:near, scope:near.length === 1 ? near[0].name : `${near.length} campaigns with “${text}”` } : { list:data.campaigns, scope:'Whole account', missing:true };
}
// Average week before the start day against the time after it, and how much each signal took away
function window2(data, list, s, end, issue) {
  const len = end - s, m = 7 * Math.min(8, Math.floor(s / 7)), add = (a, x, y) => { let t = 0; for (let i = x; i < y; i++) t += a[i]; return t; }, div = (a, b) => b ? a / b : 0;
  const tot = { b:{}, a:{} }, fx = { demand:0, budget:0, rank:0, ctr:0, cvr:0 }; FIELDS.forEach(f => { tot.b[f] = 0; tot.a[f] = 0; });
  list.forEach(c => {
    const n = {}, t = {}; FIELDS.forEach(f => { n[f] = add(c[f], s - m, s) * 7 / m; t[f] = add(c[f], s, end) * 7 / len; tot.b[f] += n[f]; tot.a[f] += t[f]; });
    const win = div(n.impr, n.eligible), ctr = issue === 'no_show' ? 1 : div(n.clicks, n.impr), cvr = issue === 'no_show' ? 1 : div(n.conv, n.clicks);
    fx.demand += (t.eligible - n.eligible) * win * ctr * cvr; fx.budget -= t.eligible * (div(t.lostBudget, t.eligible) - div(n.lostBudget, n.eligible)) * ctr * cvr; fx.rank -= t.eligible * (div(t.lostRank, t.eligible) - div(n.lostRank, n.eligible)) * ctr * cvr;
    if (issue !== 'no_show') { fx.ctr += t.impr * (div(t.clicks, t.impr) - ctr) * cvr; fx.cvr += t.clicks * (div(t.conv, t.clicks) - cvr); }
  });
  let v = 0; const w = m / 7; for (let k = 0; k < w; k++) v += (list.reduce((x, c) => x + add(c.conv, s - m + 7 * k, s - m + 7 * k + 7), 0) - tot.b.conv) ** 2 / Math.max(1, w - 1);
  return { b:tot.b, a:tot.a, fx, len, noise:k => Math.sqrt(Math.max(k * len / 7, v * len / 7)) * 7 / len, s, end, m, from:data.days[s - m], start:data.days[s], to:data.days[end - 1], hasShare:list.every(c => c.hasShare) };
}
// A problem in one campaign can disappear in the total. If the account looks normal, each campaign is checked alone.
// The row of the campaign with the problem must not say "Leave it" when the case found a cause there.
function caseRow(r, st, v) {
  const here = st.campaign && r.c.name.toLowerCase() === st.campaign.toLowerCase(); if (!here || r.level !== 'ok' || ['no_drop', 'delay', 'normal_gap', 'demand'].includes(v.top)) return r;
  return { ...r, level:'fix', top:{ ...r.top, what:fixSteps(st, v)[0][0].replace(/\.$/, ''), why:`${CAUSE[v.top].name}. ${r.top.why} Follow the steps above.` } };
}
function readCampaignCase(st, data) {
  const all = oneScope(st, data); if (st.campaign || all.out !== 'none' || data.campaigns.length < 2) return all;
  const size = x => st.issue === 'no_show' ? x.an.b.impr - x.an.a.impr : st.issue === 'cost' ? x.an.a.cost : Math.abs(x.an.miss), hits = data.campaigns.map(c => { try { return oneScope({ ...st, campaign:c.name }, data); } catch (e) { return null; } }).filter(x => x && x.out !== 'none' && x.an.clear).sort((x, y) => size(y) - size(x));
  if (!hits.length) return all;
  hits[0].notes.unshift(`The account as a whole moved little, but the campaign “${hits[0].an.scope}” changed clearly. I look at this campaign from here on.`); return hits[0];
}
function oneScope(st, data) {
  const n = data.days.length, { list, scope, missing } = campaignsFor(data, st.campaign), part = { ...data, campaigns:list }, notes = []; let s = -1;
  if (missing) notes.push(`I did not find “${st.campaign}” in this file, so I used the whole account. The file has: ${data.campaigns.map(c => c.name).join(', ')}.`);
  if (st.since) {
    s = data.days.indexOf(st.since);
    if (s < 0) throw new Error(`This file covers ${longDay(data.days[0])} to ${longDay(data.days[n - 1])}, but the problem began on ${longDay(st.since)}. Download dates that include at least 2 weeks before it.`);
  }
  const last = Math.max(0, n - 3), guess = main => findStart(part, { hasDrop:true, scope:'Whole account', main, to:data.days[last - 1] }), signals = ['cvr', 'budget', 'rank', 'ctr', 'demand'];
  let given = s >= 0;
  if (!given) { // No date from the user: try the break of every signal and keep the one that explains the largest change
    if (n < 35) throw new Error('This file is too short. Download at least 6 weeks.');
    const tries = signals.map(x => data.days.indexOf(guess(x))).filter(k => k >= 14 && k <= last - 3).map(k => ({ k, w:window2(data, list, k, last, st.issue) })), size = w => st.issue === 'no_show' ? -(w.b.impr - w.a.impr) / (w.b.impr || 1) : -Math.abs(w.b.conv - w.a.conv) / (w.noise(w.b.conv) || 1);
    s = tries.length ? tries.sort((x, y) => size(x.w) - size(y.w))[0].k : last - 14;
  }
  if (s < 14) throw new Error(`This file starts on ${longDay(data.days[0])}. I need at least 2 weeks before ${longDay(data.days[s])} to know what is normal.`);
  let end = Math.min(last, s + 28); if (end - s < 3) { end = Math.min(n, s + 28); notes.push('The problem is very new, so the last days are included. Late conversions can still arrive.'); }
  if (end - s < 2) throw new Error('There is only one day after the start date. Come back in 2 days, or add a newer file.');
  let w = window2(data, list, s, end, st.issue), an = judge(w, st.issue);
  if (given && signals.includes(an.out)) { // Does the number agree with the date the user gave?
    const k = data.days.indexOf(guess(an.out)); if (k >= 14 && k <= last - 3 && Math.abs(k - s) >= 2) { const w2 = window2(data, list, k, Math.min(last, k + 28), st.issue), x2 = judge(w2, st.issue), hurt = q => st.issue === 'no_show' ? 1 - q.a.impr / q.b.impr : 1 - q.a.conv / (q.b.conv || 1); if (x2.out === an.out && hurt(w2) > 1.1 * hurt(w)) { notes.push(`You said ${longDay(st.since)}. The numbers changed on ${longDay(data.days[k])}, so I use that day.`); w = w2; an = x2; } }
  }
  const cur = data.currency === 'INR' ? '₹' : data.currency ? data.currency + ' ' : '', money = x => cur + int(x), pc = x => (100 * x).toFixed(1) + '%', r = (a, b) => b ? a / b : 0, fall = Math.round(100 * (1 - r(w.a.conv, w.b.conv)));
  const move = { cvr:`Clicks arrive as before, but fewer of them become conversions: ${pc(r(w.b.conv, w.b.clicks))} before, ${pc(r(w.a.conv, w.a.clicks))} now.`, cvr_up:'They rose, but clicks did not rise with them.', cpc:`A click costs more: ${money(r(w.b.cost, w.b.clicks))} before, ${money(r(w.a.cost, w.a.clicks))} now.`, budget:`The ads lose more chances because the budget runs out: ${pc(r(w.b.lostBudget, w.b.eligible))} before, ${pc(r(w.a.lostBudget, w.a.eligible))} now.`, rank:`The ads lose more auctions: ${pc(r(w.b.lostRank, w.b.eligible))} before, ${pc(r(w.a.lostRank, w.a.eligible))} now.`, ctr:`Fewer people click: ${pc(r(w.b.clicks, w.b.impr))} before, ${pc(r(w.a.clicks, w.a.impr))} now.`, demand:`The ads had fewer chances to show: ${int(w.b.eligible)} a week before, ${int(w.a.eligible)} now.` }[an.out];
  const first = st.issue === 'no_show' ? `Impressions: ${int(w.b.impr)} a week before, ${int(w.a.impr)} now.` : st.issue === 'cost' ? `Cost per conversion: ${w.b.conv ? money(w.b.cost / w.b.conv) : 'none'} before, ${w.a.conv ? money(w.a.cost / w.a.conv) : 'no conversions'} now.` : `Conversions: ${f1(w.b.conv)} a week before, ${f1(w.a.conv)} now${fall > 0 ? ` (${fall}% less)` : ''}.`;
  return { out:an.out, say:`${first} ${move || 'This is not more than the usual change from week to week.'}`, notes, an:{ ...w, out:an.out, miss:an.miss, clear:an.clear !== false, scope, cur, names:list.map(c => c.name) } };
}
function judge(w, issue) {
  const { b, a, fx } = w, worst = keys => keys.slice().sort((x, y) => fx[x] - fx[y])[0], all = ['cvr', 'budget', 'rank', 'ctr', 'demand'];
  if (issue === 'no_show') return { out:b.impr && a.impr < .8 * b.impr ? worst(['demand', 'budget', 'rank']) : 'none', miss:0 };
  if (issue === 'cost') { const want = b.cost ? a.cost * b.conv / b.cost : 0, miss = want - a.conv; if (!(miss > 3 * w.noise(want) && a.conv < .87 * want)) return { out:'none', miss:0 }; const click = Math.log((a.cost / a.clicks) / (b.cost / b.clicks)), rate = -Math.log(Math.max(1e-6, a.conv / a.clicks) / (b.conv / b.clicks)); return { out:click > rate ? 'cpc' : 'cvr', miss:b.conv - a.conv }; }
  const miss = b.conv - a.conv; if (miss < 0) return { out:-miss > 3 * w.noise(b.conv) && a.conv > 1.25 * b.conv && a.clicks < 1.2 * b.clicks ? 'cvr_up' : 'none', miss };
  return { out:miss > 3 * w.noise(b.conv) && a.conv < .85 * b.conv ? worst(all) : 'none', miss, clear:miss > 4 * w.noise(b.conv) && a.conv < .75 * b.conv };
}
function weekly(byDay, x, y) { let t = 0, n = 0; for (let d = x; d <= y; d = addDays(d, 1)) { t += byDay[d] || 0; n++; } return t * 7 / n; }
function windowDays(st, file) { // the same days for every source, so the numbers can be compared
  const w = caseWin(st), start = w ? w.start : st.since; if (!start) throw new Error('I need to know the start day first. Add the campaign report, or go back and give a date.');
  const b0 = [w ? w.from : addDays(start, -28), file.from].sort()[1], b1 = addDays(start, -1), a1 = [w ? w.to : addDays(start, 27), file.to].sort()[0];
  if (b0 > addDays(start, -14)) throw new Error(`This file starts on ${longDay(file.from)}. I need at least 2 weeks before ${longDay(start)}.`); if (a1 < addDays(start, 1)) throw new Error(`This file ends on ${longDay(file.to)}, before the problem. Download newer dates.`);
  return { b0, b1, a0:start, a1, len:(Date.parse(a1) - Date.parse(start)) / 864e5 + 1 };
}
function readDailyCase(st, file, kind) {
  const d = windowDays(st, file), w = caseWin(st), b = weekly(file.byDay, d.b0, d.b1), a = weekly(file.byDay, d.a0, d.a1), lost = b - a, noise = 3 * Math.sqrt(Math.max(b, 1) * 7 / d.len), who = kind === 'ga4' ? 'GA4 key events' : 'Real orders', text = `${who}: ${f1(b)} a week before, ${f1(a)} now.`; let out, tail;
  if (st.issue === 'mismatch' && w) { const k = kind === 'truth' && w.a.conv > 1.1 * a ? 9 : (w.a.conv / (a || 1)) / ((w.b.conv / (b || 1)) || 1); out = k >= 1.35 ? (kind === 'ga4' ? 'same' : 'up') : k <= .7 ? 'held' : 'same'; tail = k === 9 ? `Google Ads counts ${f1(w.a.conv)} a week. That is more than all real orders together, so some are counted twice.` : k >= 1.35 ? 'Google Ads rose much more than this, so part of its conversions are probably not real sales.' : k <= .7 ? 'Google Ads fell much more than this, so it misses sales.' : 'Google Ads moved in the same way, so the gap did not change.'; }
  else if (w && w.out === 'none') { out = 'same'; tail = 'Neither Google Ads nor this source shows a real change.'; }
  else if (w && w.miss > 0) { if (.5 * w.miss < noise && Math.abs(lost) < Math.max(noise, w.miss)) { out = null; tail = 'The missing conversions are few compared with all orders, so this file cannot decide. I will use other checks.'; } else { out = lost >= .5 * w.miss ? 'fell' : 'held'; tail = out === 'fell' ? `Google Ads lost ${f1(w.miss)} a week, and this source fell too. The loss is real.` : `Google Ads lost ${f1(w.miss)} a week, but this source did not fall with it. The sales still happen.`; } }
  else { out = lost > 1.5 * noise && a < .85 * b ? 'fell' : 'held'; tail = out === 'fell' ? 'It fell in the same days.' : 'It did not fall.'; }
  return { out, say:`${text} ${tail}`, notes:[], sums:{ b, a } };
}
function readActionsCase(st, file) {
  const d = windowDays(st, file), l = file.list.map(x => ({ name:x.name, byDay:x.byDay, b:weekly(x.byDay, d.b0, d.b1), a:weekly(x.byDay, d.a0, d.a1) })), big = l.filter(x => x.b * d.len / 7 >= 6), total = l.reduce((s, x) => s + x.a, 0);
  const days = []; let twin = null; for (let k = d.a0; k <= d.a1; k = addDays(k, 1)) days.push(k);
  for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) { const x = days.map(k => l[i].byDay[k] || 0), y = days.map(k => l[j].byDay[k] || 0), hi = x.reduce((s, v, k) => s + Math.max(v, y[k]), 0), gap = x.reduce((s, v, k) => s + Math.abs(v - y[k]), 0); if (hi >= 15 && gap / hi < .15 && (!twin || gap / hi < twin.q)) twin = { q:gap / hi, i, j }; }
  if (twin) return { out:'twins', say:`“${l[twin.i].name}” and “${l[twin.j].name}” have almost the same number every day. They probably count the same sale twice.`, notes:[] };
  const gone = big.filter(x => x.a < .25 * x.b), fresh = l.filter(x => x.b < .1 * x.a && x.a > .2 * total && x.a * d.len / 7 >= 6);
  if (gone.length && (gone.length < big.length || big.length === 1)) return { out:'stopped', say:`“${gone[0].name}” almost stopped: ${f1(gone[0].b)} a week before, ${f1(gone[0].a)} now.${big.length > gone.length ? ' The other actions continue.' : ''}`, notes:[] };
  if (fresh.length) return { out:'added', say:`“${fresh[0].name}” is new: ${f1(fresh[0].b)} a week before, ${f1(fresh[0].a)} now.`, notes:[] };
  if (big.length && big.every(x => x.a < .75 * x.b)) return { out:'all_fell', say:`All ${big.length} main actions fell together.`, notes:[] };
  return { out:'fine', say:'No action stopped, and no two actions look the same.', notes:[] };
}
function readChangesCase(st, changes) {
  const w = caseWin(st), start = w ? w.start : st.since; if (!start) throw new Error('I need to know the start day first. Add the campaign report, or go back and give a date.');
  const near = changes.filter(c => { const g = (Date.parse(c.day) - Date.parse(start)) / 864e5; return g >= -4 && g <= 1 && (!c.campaign || !w || w.scope === 'Whole account' || w.names.includes(c.campaign)); });
  const main = w && { cpc:'rank', cvr_up:'cvr' }[w.out] || (w && w.out), kinds = EDIT_KIND[main] ? [main] : ['budget', 'rank', 'cvr', 'demand', 'ctr']; let hit = null, kind = null;
  for (const k of kinds) { hit = near.find(c => EDIT_KIND[k].test(c.text) && !/label/i.test(c.text)); if (hit) { kind = k; break; } }
  return hit ? { out:kind, say:`This edit fits the start day: “${hit.text}” on ${longDay(hit.day)}${hit.campaign ? ` in ${hit.campaign}` : ''}${hit.user ? `, by ${hit.user}` : ''}.`, notes:[], edit:hit } : { out:'none', say:`${near.length ? `${near.length} ${near.length > 1 ? 'edits were' : 'edit was'} made near ${longDay(start)}, but none of the right kind.` : `No edit was made near ${longDay(start)}.`} The reason may be outside Google Ads.`, notes:[] };
}
function readTermsCase(st, terms) {
  const t = studyTerms(terms, '', 3); if (!t.enough) return { out:null, say:'This report has no conversions, so I cannot judge which searches are waste.', notes:[] };
  const part = t.wasteCost / t.cost, names = [...t.words.map(w => `any search with “${w.word}”`), ...t.waste.map(x => `“${x.term}”`)];
  return part >= .1 ? { out:'waste', say:`${Math.round(100 * part)}% of the search cost (${int(t.wasteCost)}) brought no conversions: ${names.slice(0, 5).join(', ')}.`, notes:[], waste:t } : { out:'clean', say:`Only ${Math.round(100 * part)}% of the search cost brought no conversions. That is not the main problem.`, notes:[], waste:t };
}
function readCase(st, id, parsed) { return { campaigns:readCampaignCase, changes:readChangesCase, terms:readTermsCase, actions:readActionsCase }[id]?.(st, parsed) || readDailyCase(st, parsed, id); }
function fileKind(text) { const k = reportKind(text), head = csvRows(text).slice(0, 15).map(r => r.join('|').toLowerCase()); return head.some(h => /conversion action/.test(h)) && head.some(h => /\b(day|date)\b/.test(h)) ? 'actions' : k; }

// ---------- 4. The case ----------
function newCase(o = {}) { return { issue:'', words:'', account:'', cid:'', campaign:'', type:'', since:'', always:false, source:'', truthFrom:'', log:[], files:{}, step:'issue', p:null, more:0, error:'', draft:{}, ...o }; }
function addAnswer(st, id, r) { st.log.push({ id, via:'you', notes:[], ...r }); st.p = likely(st); }
const optionName = (id, out) => ((CHECK[id].options || CHECK[id].quick?.options || []).find(o => o[0] === out) || ['', ''])[1];
function verdict(st) {
  const p = st.p = likely(st), l = ranked(p), [top, share] = l[0], second = l[1] || [null, 0], sure = share >= .9 ? 'Very likely' : share >= .65 ? 'Likely' : 'Not certain yet';
  const fit = a => { const own = pOut(a.id, top, a.out, st); let rest = 0, w = 0; for (const c in p) if (c !== top) { const q = ISSUE[st.issue].causes[c] * setupFactor(c, st); rest += q * pOut(a.id, c, a.out, st); w += q; } return own / (rest / w); };
  const seen = st.log.filter(a => a.out).map(a => ({ ...a, k:fit(a) }));
  const others = []; // an answer that shows a problem but does not belong to the main cause points to a second problem
  seen.forEach(a => { const c = CHECK[a.id]; if (c.file || c.ok == null || a.out === c.ok || a.k > 1.2) return; const b = Object.keys(c.t).filter(x => x !== top && x in ISSUE[st.issue].causes).map(x => [x, pOut(a.id, x, a.out, st)]).sort((x, y) => y[1] - x[1])[0]; if (b && b[1] >= .4 && !others.some(o => o.cause === b[0])) others.push({ cause:b[0], from:a }); });
  const out = l.slice(1).filter(x => x[1] < .03).map(([c]) => { const a = seen.map(x => [x, pOut(x.id, c, x.out, st)]).sort((x, y) => x[1] - y[1])[0]; return a && a[1] < .2 ? { cause:c, from:a[0] } : null; }).filter(Boolean);
  return { top, share, sure, second, yes:seen.filter(a => a.k > 1.2).sort((a, b) => b.k - a.k), no:seen.filter(a => a.k < .6), others, out, left:l.filter(x => x[0] !== top && x[1] >= .1), open:openChecks(st) };
}

// ---------- 5. The page ----------
const C = () => S.case = S.case || newCase();
const here = () => requestAnimationFrame(() => { const e = $('now'); if (e) e.scrollIntoView({ block:'center', behavior:matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); });
function forward(change) { Object.assign(C(), change, { error:'' }); set({}); here(); }
const keep = (key, e) => { e.value = C().draft[key] ?? C()[key] ?? ''; e.oninput = () => C().draft[key] = e.value; return e; };
const ask = (title, why, ...kids) => el('section', 'card now', [el('h2', '', title), ...(why ? [el('p', 'note', why)] : []), ...kids], { id:'now' });
const howTo = (list, open) => { const d = el('details', 'how', [el('summary', '', 'Where do I find this?'), el('ol', '', list.map(x => el('li', '', x)))]); d.open = !!open; return d; };
const choices = (list, pick) => el('div', 'opts', list.map(([v, n, small]) => el('button', '', [el('b', '', n), ...(small ? [el('small', '', small)] : [])], { type:'button', onclick:() => pick(v) })));

function casePage(main) {
  const st = C(), g = el('div', 'grid'); main.append(g);
  if (st.step === 'issue') return;
  if (st.step === 'result') return resultPage(g, st);
  const left = el('div', 'c8 talk'), done = (q, a, step) => left.append(el('div', 'said', [el('div', '', [el('span', '', q), el('b', '', a)]), button('Change', () => forward({ step, log:[], files:{}, more:0 }), 'btn slim')]));
  const steps = ['where', 'when', ...(['no_show', 'leads'].includes(st.issue) ? [] : ['setup']), 'check'], at = steps.indexOf(st.step);
  if (st.words) left.append(el('p', 'note', 'You wrote: ' + st.words)); done('What is wrong?', ISSUE[st.issue].name, 'issue');
  if (at > 0) done('Which account and campaign?', [st.account || 'Account not named', st.cid, st.campaign || 'Whole account', st.type].filter(Boolean).join(', '), 'where');
  if (at > 1) done('Since when?', st.since ? longDay(st.since) : st.always ? 'It was always like this' : 'Not sure', 'when');
  if (st.step === 'check' && steps.includes('setup')) done(st.issue === 'audience' ? 'Where does the list come from?' : 'How do conversions reach Google Ads?', [(st.issue === 'audience' ? AUDFROM : SOURCE)[st.source], st.truthFrom && `source of truth: ${TRUTH[st.truthFrom]}`].filter(Boolean).join('; '), 'setup');
  st.log.forEach((a, i) => left.append(logCard(st, a, i)));
  const next = steps[at + 1];
  if (st.step === 'where') left.append(whereStep(st, next)); else if (st.step === 'when') left.append(whenStep(st, next)); else if (st.step === 'setup') left.append(setupStep(st, next)); else { const id = nextCheck(st); left.append(id ? checkStep(st, id) : endStep(st)); }
  g.append(left, caseFile(st));
}
function whereStep(st, next) {
  const inp = (key, label, small, attr) => el('label', '', [label, el('small', '', small), keep(key, el('input', '', null, { type:'text', maxlength:80, ...attr }))]), type = keep('type', el('select', '', ['', 'Search', 'Performance Max', 'Shopping', 'Display', 'Video', 'Demand Gen', 'App', 'Several types'].map(x => new Option(x || 'Not sure', x)), { 'aria-label':'Campaign type' })); type.onchange = () => st.draft.type = type.value;
  const move = () => { const d = { ...st, ...st.draft }, n = (d.cid || '').replace(/\D/g, ''); if (n && n.length !== 10) { st.error = 'A customer ID has 10 digits, like 123-456-7890.'; return set({}); } forward({ account:(d.account || '').trim(), cid:n ? n.replace(/(\d{3})(\d{3})(\d{4})/, '$1-$2-$3') : '', campaign:(d.campaign || '').trim(), type:d.type || '', step:next }); };
  return ask('Which account and campaign?', 'This goes on your report, and I look at this campaign first. You can leave fields empty.', el('div', 'form', [inp('account', 'Account name', 'Your client or company', {}), inp('cid', 'Customer ID', '10 digits, top right in Google Ads', { inputmode:'numeric', placeholder:'123-456-7890' }), inp('campaign', 'Campaign name or ID', 'Empty means the whole account', {}), el('label', '', ['Campaign type', el('small', '', 'Shown in the Campaigns table'), type])]), ...(st.error ? [el('p', 'no', st.error, { role:'alert' })] : []), el('div', 'actions', [button('Continue', move, 'btn go')]), howTo(['Customer ID: open Google Ads and look at the top right, next to your account name.', 'Campaign ID: open Campaigns > Columns > Modify columns > Attributes > Campaign ID.']));
}
function whenStep(st, next) {
  const d = keep('since', el('input', '', null, { type:'date', 'aria-label':'Start date', max:new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10) })); d.onchange = () => st.draft.since = d.value;
  return ask('Since when?', 'A rough date is fine. I compare the time before and after it, and I check your date against the numbers.', el('div', 'tell', [d, button('Continue', () => { const v = d.value; if (!v) { st.error = 'Choose a date, or pick one of the answers below.'; return set({}); } forward({ since:v, always:false, step:next }); }, 'btn go')]), ...(st.error ? [el('p', 'no', st.error, { role:'alert' })] : []), el('div', 'chips', [button('I am not sure', () => forward({ since:'', always:false, step:next }), ''), button('It was always like this', () => forward({ since:'', always:true, step:next }), '')]));
}
function setupStep(st, next) {
  const aud = st.issue === 'audience';
  if (aud) return ask('Where does the list come from?', 'Each source breaks in a different way.', choices(Object.entries(AUDFROM), v => forward({ source:v, step:next })), howTo(['In Google Ads, open Tools > Shared library > Audience manager.', 'Find the list and read the Type column.'], true));
  if (!st.draft.source) return ask('How do conversions reach Google Ads?', 'This tells me which connections to check, and which ones to leave out.', choices(Object.entries(SOURCE).filter(x => st.issue !== 'connection' || x[0] !== 'tag'), v => { st.draft.source = v; set({}); here(); }), howTo(['In Google Ads, open Goals > Conversions > Summary.', 'Find your main sale or lead.', 'Read the Source column: Website, Google Analytics (GA4) or Import.'], true));
  return ask('What is your source of truth?', 'This is the place that knows the real sales or leads. Google Ads and GA4 only estimate them.', choices(Object.entries(TRUTH), v => forward({ source:st.draft.source, truthFrom:v, step:next })));
}
function logCard(st, a, i) {
  const c = CHECK[a.id], bad = a.out && a.out !== c.ok && c.ok != null;
  return el('div', 'found' + (a.via === 'skip' ? ' skip' : bad ? ' bad' : ''), [el('div', 'head', [el('h3', '', c.title), button('Change', () => forward({ log:st.log.slice(0, i), more:0 }), 'btn slim')]),
    el('p', '', a.via === 'skip' ? 'Not checked.' : a.via === 'file' ? a.say : `${c.options ? c.ask : c.quick.ask.replace(/^No file\? Then tell me: i/, 'I')} ${optionName(a.id, a.out)}.`), ...a.notes.map(n => el('p', 'note', n)), ...(a.name ? [el('p', 'note', `File: ${a.name}`)] : [])]);
}
function checkStep(st, id) {
  const c = CHECK[id], why = reason(id, st), answer = out => { addAnswer(st, id, { out }); forward({}); }, kids = [];
  if (st.example) kids.push(el('div', 'demo', [el('span', '', c.file ? 'This is an example, so the file is ready.' : `In this example the answer is: “${optionName(id, screenAnswer(madeFor(st), id, st, true))}”.`), el('div', 'chips', [button(c.file ? 'Use the sample file' : 'Use this answer', () => { try { answerFrom(madeFor(st), st, id, true); } catch (e) { addAnswer(st, id, { out:null, via:'skip' }); } forward({}); }, 'btn go'), button('Jump to the result', () => { finishExample(st); set({}); scrollTo(0, 0); })], { style:'margin:0' })]));
  if (c.file) {
    const input = el('input', '', null, { type:'file', accept:'.csv,.tsv,.txt', id:'casefile' }); input.onchange = () => input.files[0] && addCaseFile(st, id, input.files[0]);
    const drop = el('label', 'drop', [el('b', '', 'Drop the .csv file here'), el('span', '', 'or click to choose it'), input], { for:'casefile' });
    drop.ondragover = e => { e.preventDefault(); drop.classList.add('over'); }; drop.ondragleave = () => drop.classList.remove('over'); drop.ondrop = e => { e.preventDefault(); if (e.dataTransfer.files[0]) addCaseFile(st, id, e.dataTransfer.files[0]); };
    kids.push(drop, howTo(c.where, true)); if (c.quick) kids.push(el('p', 'quick', c.quick.ask), choices(c.quick.options, answer));
  } else kids.push(choices(c.options, answer), howTo(c.where, true));
  const n = st.log.length + 1;
  return ask(c.ask, '', el('p', 'why', [el('b', '', 'Why I ask: '), c.why, ...(why ? [` It also helps to tell “${CAUSE[why[0]].name.toLowerCase()}” from “${CAUSE[why[1]].name.toLowerCase()}”.`] : [])]), ...(st.error ? [el('p', 'no', st.error, { role:'alert' })] : []), ...kids,
    el('div', 'actions', [button(c.file ? 'I cannot get this file' : 'I cannot check this', () => { addAnswer(st, id, { out:null, via:'skip' }); forward({}); }), ...(n > 3 ? [button('Show the result now', () => forward({ step:'result' }))] : [])]));
}
async function addCaseFile(st, id, file) {
  try {
    const text = decodeFile(await file.arrayBuffer()), kind = fileKind(text);
    if (kind && kind !== id && !['truth', 'ga4'].includes(id)) throw new Error(`This looks like the ${(CHECK[kind]?.title || FILE_NAME[kind] || kind).toLowerCase()}. Now I need: ${CHECK[id].title.toLowerCase()}.`);
    const parsed = CASE_READ[id](text), r = readCase(st, id, parsed); st.files[id] = parsed; if (id === 'campaigns') st.raw = text; addAnswer(st, id, { ...r, via:'file', name:file.name }); forward({});
  } catch (e) { st.error = `${file.name}: ${e.message}`; set({}); here(); }
}
function endStep(st) {
  const v = verdict(st); return ask(v.share >= .65 ? 'I found the cause' : 'I have no more useful checks', '', el('p', 'big', `${v.sure}: ${CAUSE[v.top].name.toLowerCase()}.`), el('div', 'actions', [button('Show the result', () => { forward({ step:'result' }); scrollTo(0, 0); }, 'btn go')]));
}
function causeBars(st, n = 7) {
  const l = ranked(st.p), max = l[0][1];
  return [...l.filter(x => x[1] >= .02).slice(0, n).map(([c, v]) => el('div', 'odds', [el('span', '', CAUSE[c].name), el('em', '', Math.round(100 * v) + '%'), el('u', '', null, { style:`width:${100 * v / max}%` })])), ...(l.some(x => x[1] < .02) ? [el('details', '', [el('summary', '', `Now unlikely (${l.filter(x => x[1] < .02).length})`), el('ul', 'gone', l.filter(x => x[1] < .02).map(([c]) => el('li', '', CAUSE[c].name)))])] : [])];
}
function caseFile(st) {
  st.p = likely(st); return el('aside', 'card c4 side', [el('h2', '', 'Possible causes'), el('p', 'note', st.log.length ? 'This changes after each answer.' : 'How common each one is for this problem. Your answers will change it.'), ...causeBars(st)]);
}

// ---------- 6. The result: page, PDF and Excel ----------
const caseFacts = st => [['Account', [st.account, st.cid].filter(Boolean).join(', ') || 'Not given'], ['Campaign', [st.campaign || 'Whole account', st.type].filter(Boolean).join(', ')], ['Problem', ISSUE[st.issue].name], ['Since', caseWin(st) && caseWin(st).out !== 'none' ? longDay(caseWin(st).start) : st.since ? longDay(st.since) : st.always ? 'It was always like this' : 'Not known'], ...(st.truthFrom ? [['Source of truth', TRUTH[st.truthFrom]]] : [])];
const sentence = (a, withName = true) => { const c = CHECK[a.id]; if (a.via === 'file') return a.say; return `${withName ? c.title + ': ' : ''}${a.via === 'file' ? a.say : optionName(a.id, a.out) + '.'}`; };
function fixSteps(st, v) {
  const l = CAUSE[v.top].steps.map(s => s.slice()), edit = st.log.find(a => a.edit), waste = st.log.find(a => a.out === 'waste' && a.waste);
  if (edit && pOut('changes', v.top, edit.out, st) > .3) { const row = [`Look at this edit from ${longDay(edit.edit.day)}: “${edit.edit.text}”${edit.edit.campaign ? ` in ${edit.edit.campaign}` : ''}. Reverse it if it was not planned.`, 'Google Ads: Campaigns > Change history', 'Account team'], i = l.findIndex(s => /Change history/.test(s[1])); if (i >= 0) l[i] = row; else l.unshift(row); }
  if (waste && v.top === 'waste') l[1] = [`Add these as negative keywords after you read each one: ${[...waste.waste.words.map(w => `“${w.word}”`), ...waste.waste.waste.map(x => `“${x.term}”`)].slice(0, 12).join(', ')}.`, 'Google Ads: Keywords > Negative keywords', 'Account team'];
  return l;
}
function sourceChart(st) { // every source on one scale: 100 is its own normal day
  const w = caseWin(st), list = [], data = st.files.campaigns; if (!w || !data) return null;
  const days = data.days.slice(Math.max(0, w.s - 28), w.end), from = days[0], camp = data.campaigns.filter(c => w.names.includes(c.name)), ads = Object.fromEntries(data.days.map((d, i) => [d, camp.reduce((s, c) => s + (st.issue === 'no_show' ? c.impr : c.conv)[i], 0)]));
  list.push([st.issue === 'no_show' ? 'Impressions' : 'Google Ads conversions', ads, '#0b6e75']); if (st.files.truth) list.push(['Real orders', st.files.truth.byDay, '#c2570c']); if (st.files.ga4) list.push(['GA4 key events', st.files.ga4.byDay, '#6a51c7']);
  const W = 760, H = 230, L = 40, R = 10, T = 12, B = 24, lines = list.map(([n, by, c]) => { const base = weekly(by, w.from > from ? w.from : from, addDays(w.start, -1)) / 7 || 1, v = days.map((d, i) => { const q = [days[i - 1], d, days[i + 1]].filter(x => x && (x < w.start) === (d < w.start)); return 100 * q.reduce((s, x) => s + (by[x] || 0), 0) / q.length / base; }); return { n, c, v }; });
  const hi = Math.max(120, ...lines.flatMap(l => l.v)) * 1.05, X = i => L + i * (W - L - R) / (days.length - 1), Y = v => T + (hi - v) * (H - T - B) / hi, k = days.indexOf(w.start);
  const svg = sv('svg', { viewBox:`0 0 ${W} ${H}`, role:'img', 'aria-label':`Daily numbers compared with normal. ${lines.map(l => `${l.n}: ${Math.round(l.v.slice(k).reduce((s, x) => s + x, 0) / (l.v.length - k))} of 100 after the start`).join('. ')}.` });
  if (k > 0) svg.append(sv('rect', { x:X(k), y:T, width:W - R - X(k), height:H - T - B, fill:'#f3eeee' }), sv('text', { x:X(k) + 6, y:T + 12, class:'v' }, `Since ${longDay(w.start).slice(0, -5)}`));
  [0, 50, 100].forEach(v => svg.append(sv('line', { x1:L, x2:W - R, y1:Y(v), y2:Y(v), stroke:v === 100 ? '#8a9aa1' : 'var(--line)', ...(v === 100 ? { 'stroke-dasharray':'4 4' } : {}) }), sv('text', { x:L - 6, y:Y(v) + 4, 'text-anchor':'end' }, String(v))));
  for (let i = 0; i < days.length; i += 7) svg.append(sv('text', { x:X(i), y:H - 6, 'text-anchor':i ? 'middle' : 'start' }, longDay(days[i]).slice(0, -5)));
  lines.forEach(l => svg.append(sv('polyline', { points:l.v.map((v, i) => X(i) + ',' + Y(v)).join(' '), fill:'none', stroke:l.c, 'stroke-width':2.2, 'stroke-linejoin':'round' })));
  return el('div', '', [el('div', 'legend', lines.flatMap(l => [el('i', '', null, { style:`--c:${l.c};margin-left:8px` }), l.n])), svg]);
}
function casePaper(st, v) {
  const t = CAUSE[v.top], part = (title, ...kids) => el('section', '', [el('h2', '', title), ...kids]), list = l => el('ul', 'plain', l.map(x => el('li', '', x))), grid = (head, rows) => el('table', '', [el('thead', '', el('tr', '', head.map(h => el('th', '', h)))), el('tbody', '', rows.map(r => el('tr', '', r.map(x => el('td', '', x)))))]);
  const w = caseWin(st), chart = sourceChart(st), skipped = [...st.log.filter(a => !a.out && a.via === 'skip').map(a => CHECK[a.id].title), ...(v.share < .9 ? v.open.map(id => CHECK[id].title) : [])], kids = [];
  kids.push(el('header', '', [el('p', '', `Google Ads problem report. ${caseFacts(st).slice(0, 2).map(x => x[1]).join('. ')}`), el('h1', '', t.name), el('p', '', t.means), el('p', '', [el('b', '', `${v.sure}. `), v.share >= .65 ? `${v.yes.length} of ${st.log.filter(a => a.out).length} checks point to this.` : `It could also be: ${v.left.map(x => CAUSE[x[0]].name.toLowerCase()).join(', ') || 'a cause that is not on my list'}. Do one more check before you change anything.`])]));
  kids.push(grid(caseFacts(st).map(x => x[0]), [caseFacts(st).map(x => x[1])]));
  if (chart) kids.push(part(st.issue === 'no_show' ? 'What happened to impressions' : 'What each source says', chart, el('p', 'cap', '100 is a normal day for each source, before the problem. Lines are smoothed over 3 days.')));
  kids.push(part('How we know', v.yes.length ? list(v.yes.map(a => sentence(a))) : el('p', '', 'No check points clearly to one cause.'), ...(v.no.length ? [el('p', '', [el('b', '', 'Does not fit: '), v.no.map(a => sentence(a)).join(' ')])] : [])));
  kids.push(part('Fix it in this order', grid(['', 'What to do', 'Where', 'Who'], fixSteps(st, v).map((s, i) => [String(i + 1), ...s])), el('p', 'warnbox', t.avoid), el('p', '', [el('b', '', 'It is fixed when: '), t.done])));
  const raw = st.raw || (st.example && st.files.campaigns ? madeFor(st).text.campaigns : ''), wrongNumbers = [...TRACK, 'double', 'normal_gap', 'delay'].includes(v.top);
  if (raw && wrongNumbers) kids.push(part('Campaign by campaign', el('p', '', 'Change no budget, bid or keyword in any campaign until the numbers are right. Advice from wrong numbers would be wrong too.')));
  else if (raw) { const pf = readPortfolio(raw), l = adviseAccount(pf, pf.camps, '', {}).rows.filter(r => !st.campaign || r.c.name.toLowerCase().includes(st.campaign.toLowerCase()) || r.level === 'fix').map(r => caseRow(r, st, v)); if (l.length) kids.push(part('Campaign by campaign', grid2(['Campaign', 'Change', 'Why'], l.map(campRow)))); }
  if (v.others.length) kids.push(part('Also found', el('p', '', 'These do not explain the problem, but they need attention too.'), grid(['Problem', 'What was seen', 'First step'], v.others.map(o => [CAUSE[o.cause].name, sentence(o.from), CAUSE[o.cause].steps[0][0]]))));
  if (v.out.length) { const by = new Map(); v.out.forEach(o => by.set(o.from, [...(by.get(o.from) || []), CAUSE[o.cause].name])); kids.push(part('Now unlikely', grid(['Because of this', 'These causes are unlikely'], [...by].map(([a, l]) => [sentence(a), l.join('. ') + '.'])))); }
  kids.push(part('What to check after the fix', grid(['When', 'What'], [['Same day', 'Repeat the check that found the problem.'], ['After 3 days', w && w.out !== 'none' && st.issue !== 'no_show' ? `Compare with the normal level: about ${f1(w.b.conv)} conversions a week.` : 'Compare the main number with the level before the problem.'], ['After 14 days', 'If nothing improved, the cause was different. Run this again with new files.']])));
  kids.push(part('Good to know', list([...(skipped.length ? [`Not checked: ${[...new Set(skipped)].join(', ')}.`] : []), 'The result comes from your files and answers. A wrong answer can lead to a wrong cause.', 'An edit near the start date is a hint, not proof.'])));
  return el('article', 'paper case', kids);
}
function caseMessage(st, v) {
  return `Hi team,\n\nProblem: ${ISSUE[st.issue].name.toLowerCase()}${st.account ? ` in ${st.account}` : ''}${caseFacts(st)[3][1] !== 'Not known' ? `. Since: ${caseFacts(st)[3][1].toLowerCase().replace(/ ([a-z])([a-z]{2}) /, (m, a, b) => ` ${a.toUpperCase()}${b} `)}` : ''}.\n${v.sure}: ${CAUSE[v.top].name.toLowerCase()}. ${CAUSE[v.top].means}\n\nWhat we saw:\n${v.yes.slice(0, 3).map(a => '- ' + sentence(a)).join('\n')}\n\nPlease do this first: ${fixSteps(st, v)[0][0]}\n${CAUSE[v.top].avoid}\n\nIt is fixed when: ${CAUSE[v.top].done}`;
}
function caseSheets(st, v) {
  const H = x => ({ v:x, s:1 }), T = x => ({ v:x, s:2 }), M = x => ({ v:x, s:5 }), P = x => ({ v:x, s:4 }), steps = fixSteps(st, v), w = caseWin(st), data = st.files.campaigns;
  const sheets = [{ name:'Result', cols:[24, 90], loose:true, rows:[[T(CAUSE[v.top].name)], [CAUSE[v.top].means], [], ...caseFacts(st).map(x => [H(x[0]), x[1]]), [H('How sure'), v.sure], [H('Do not'), CAUSE[v.top].avoid], [H('Fixed when'), CAUSE[v.top].done], [], [H('How we know')], ...v.yes.map(a => [CHECK[a.id].title, sentence(a, false)])] },
    { name:'Steps', cols:[7, 80, 58, 26], rows:[['Step', 'What to do', 'Where', 'Who'].map(H), ...steps.map((s, i) => [i + 1, ...s])] },
    { name:'Checks', cols:[38, 16, 90], rows:[['Check', 'From', 'Result'].map(H), ...st.log.map(a => [CHECK[a.id].title, { file:'Your file', you:'Your answer', skip:'Not checked' }[a.via], a.out || a.say ? sentence(a, false) : ''])] },
    { name:'Causes', cols:[48, 14, 70], rows:[['Cause', 'How likely', 'What it means'].map(H), ...ranked(st.p).map(([c, x]) => [CAUSE[c].name, P(x), CAUSE[c].means])] }];
  const waste = st.log.find(a => a.waste && a.waste.enough); if (waste && waste.waste.wasteCost) sheets.push({ name:'Wasted searches', cols:[40, 26, 12, 14, 14], rows:[['Search', 'Campaign', 'Clicks', 'Cost', 'Conversions'].map(H), ...[...new Set([...waste.waste.waste, ...waste.waste.words.flatMap(x => x.terms)])].map(x => [x.term, x.campaign, x.clicks, M(x.cost), M(x.conv)])] });
  if (w && data) { const camp = data.campaigns.filter(c => w.names.includes(c.name)), sum = (f, i) => camp.reduce((s, c) => s + c[f][i], 0); sheets.push({ name:'Daily numbers', cols:[14, 14, 12, 14, 20, 16, 18, 16], rows:[['Day', 'Impressions', 'Clicks', 'Cost', 'Google Ads conversions', 'Real orders', 'GA4 key events', 'Period'].map(H), ...data.days.map((d, i) => [d, sum('impr', i), sum('clicks', i), M(sum('cost', i)), M(sum('conv', i)), st.files.truth ? st.files.truth.byDay[d] ?? '' : '', st.files.ga4 ? st.files.ga4.byDay[d] ?? '' : '', i < w.s ? 'Before' : i < w.end ? 'After' : 'Too recent'])] }); }
  return sheets;
}
function resultPage(g, st) {
  const v = verdict(st), name = `${(st.account || 'google-ads').replace(/[^\p{L}\p{N}]+/gu, '-')}-problem-report`, w = caseWin(st);
  const pdf = () => { const x = document.title; document.title = name; print(); document.title = x; };
  g.append(el('div', 'bar c12 noprint', [el('div', '', [el('h1', '', 'Result'), el('span', 'note', st.example ? 'Example case, all data is invented' : 'From your files and answers')]), el('div', 'actions', [button('Save as PDF', pdf, 'btn go'), button('Download Excel', () => save(xlsx(caseSheets(st, v)), name + '.xlsx'), 'btn go'), copyButton(caseMessage(st, v), 'Copy message to the team'), ...(v.open.length ? [button('Keep checking', () => forward({ step:'check', more:st.log.length + 1 }))] : []), button('Back to the questions', () => forward({ step:'check' })), button('New problem', () => { S.case = newCase(); set({}); scrollTo(0, 0); })])]));
  g.append(el('div', 'c8', casePaper(st, v))); const side = el('aside', 'card c4 noprint', [el('h2', '', 'How sure is this?'), el('p', 'note', `After ${st.log.filter(a => a.out).length} checks. This compares the causes I know.`), ...causeBars(st, 5)]); g.append(side);
  if (w && w.out !== 'none' && st.issue === 'conv_drop') { const b = el('div', 'part'); side.append(el('h2', 'part', 'Which signal took the conversions?'), el('p', 'note', 'Google Ads conversions in a week'), b); bridge(b, { normal_conv:w.b.conv, this_conv:w.a.conv, demand_effect:w.fx.demand, budget_effect:w.fx.budget, rank_effect:w.fx.rank, ctr_effect:w.fx.ctr, cvr_effect:w.fx.cvr }); }
  side.append(el('h2', 'part', 'The path to this result'), el('ol', 'path', st.log.map(a => el('li', '', [el('b', '', CHECK[a.id].title), ': ', a.out ? (a.via === 'file' ? a.say : optionName(a.id, a.out)) : a.say || 'not checked']))));
}
