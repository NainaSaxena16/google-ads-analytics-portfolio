// Reads Google Ads CSV downloads, compares this week with a normal week, and writes Excel files.
// Everything runs in the browser. No file is sent anywhere.

// ---------- 1. Read the CSV ----------
function decodeFile(buffer) {
  const b = new Uint8Array(buffer);
  return new TextDecoder(b[0] === 0xFF && b[1] === 0xFE ? 'utf-16le' : b[0] === 0xFE && b[1] === 0xFF ? 'utf-16be' : 'utf-8').decode(b);
}
function csvRows(text) {
  text = text.replace(/^\uFEFF/, '');
  const d = text.split('\n').slice(0, 10).some(l => l.split('\t').length > 4) ? '\t' : ',';
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c !== '"') cell += c; else if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; }
    else if (c === '"') q = true;
    else if (c === d) { row.push(cell.trim()); cell = ''; }
    else if (c === '\n') { row.push(cell.trim()); rows.push(row); row = []; cell = ''; }
    else if (c !== '\r') cell += c;
  }
  if (cell || row.length) { row.push(cell.trim()); rows.push(row); }
  return rows;
}
const COLUMN = {
  day:['day', 'date'], campaign:['campaign', 'campaign name'], campaignId:['campaign id'], action:['conversion action', 'conversion action name'], type:['campaign type'], currency:['currency code', 'currency'], cost:['cost'], impr:['impr.', 'impressions'], clicks:['clicks'],
  conv:['conversions', 'conv.'], value:['conv. value', 'conversion value', 'total conv. value'], share:['search impr. share', 'search impression share'], lostBudget:['search lost is (budget)'], lostRank:['search lost is (rank)'],
  adGroup:['ad group'], assetGroup:['asset group'], channel:['channel', 'channels'], when:['date & time', 'date and time', 'user / date & time', 'user/date & time'], user:['user'], change:['changes', 'change', 'change details'],
  term:['search term'], match:['match type'], status:['added/excluded', 'added / excluded']
};
function readTable(text, need, what) {
  const rows = csvRows(text), norm = s => s.toLowerCase().replace(/\s+/g, ' ');
  const find = r => Object.fromEntries(Object.entries(COLUMN).map(([k, names]) => [k, r.findIndex(c => names.includes(norm(c)))]));
  let best = null;
  for (let i = 0; i < Math.min(rows.length, 15); i++) { const at = find(rows[i]), n = need.filter(k => at[k] >= 0).length; if (!best || n > best.n) best = { i, at, n }; }
  if (!best || best.n < need.length) { const miss = need.filter(k => !best || best.at[k] < 0).map(k => `"${COLUMN[k][0]}"`); throw new Error(`The ${what} is missing ${miss.join(', ')}. Add ${miss.length > 1 ? 'these columns' : 'this column'} in Google Ads and download it again.`); }
  return { at:best.at, rows:rows.slice(best.i + 1).filter(r => r.length > 2 && !/^total/i.test(r[0])) };
}
// Looks at the column names to tell which report a file is
function reportKind(text) {
  const rows = csvRows(text).slice(0, 15).map(r => r.map(c => c.toLowerCase().replace(/\s+/g, ' '))), has = k => rows.some(r => r.length > 2 && r.some(c => COLUMN[k].includes(c)));
  return has('term') ? 'terms' : has('change') && (has('when') || has('day')) ? 'changes' : has('assetGroup') ? 'assetGroups' : has('channel') ? 'channels' : has('adGroup') ? 'adGroups' : has('campaign') ? 'campaigns' : null;
}
function number(s) { if (s == null) return null; const t = s.replace(/[^0-9.\-]/g, ''); return t === '' || /^-+$/.test(t) ? null : +t; }
function share(s) { if (!s || /--/.test(s)) return null; const v = number(s); return v == null ? null : /%/.test(s) ? v / 100 : v; }
function isoDay(s) {
  if (/^\d{4}-\d\d-\d\d$/.test(s)) return s;
  const d = /[a-z]/i.test(s) ? new Date(s + ' UTC') : new Date(NaN);
  if (isNaN(d)) throw new Error(`I cannot read the date "${s}". Dates should look like 2026-12-13.`);
  return d.toISOString().slice(0, 10);
}
const addDays = (day, n) => new Date(Date.parse(day + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
const FIELDS = ['eligible', 'lostBudget', 'lostRank', 'impr', 'clicks', 'cost', 'conv', 'value'];

// The same reader serves campaigns, ad groups and asset groups
function readCampaigns(text, unit = 'campaign', what = 'campaign report') {
  const { at, rows } = readTable(text, ['day', ...new Set(['campaign', unit]), 'cost', 'impr', 'clicks', 'conv'], what), get = (r, k) => at[k] < 0 ? null : r[at[k]];
  const list = rows.filter(r => get(r, 'day') && !/--/.test(get(r, 'day'))).map(r => ({ day:isoDay(get(r, 'day')), r }));
  if (!list.length) throw new Error(`The ${what} has no daily rows. Segment it by day and download it again.`);
  const all = list.map(x => x.day).sort(), first = all[0], n = Math.round((Date.parse(all[all.length - 1]) - Date.parse(first)) / 864e5) + 1;
  const days = Array.from({ length:n }, (_, i) => addDays(first, i)), by = {}; let capped = 0, currency = '';
  list.forEach(({ day, r }) => {
    const name = get(r, unit), parent = get(r, 'campaign'), type = get(r, 'type') || '', key = parent + '\n' + name, c = by[key] = by[key] || { name, parent, type, id:get(r, 'campaignId') || '', known:0, total:0, ...Object.fromEntries(FIELDS.map(f => [f, Array(n).fill(0)])) };
    const i = Math.round((Date.parse(day) - Date.parse(first)) / 864e5), impr = number(get(r, 'impr')) || 0, s = share(get(r, 'share')), lb = share(get(r, 'lostBudget')), lr = share(get(r, 'lostRank'));
    currency = currency || get(r, 'currency') || '';
    if (/[<>]/.test([get(r, 'share'), get(r, 'lostBudget'), get(r, 'lostRank')].join(''))) capped++;
    // Impression share describes all the impressions only in Search and Shopping campaigns
    const usable = s > 0 && lb != null && lr != null && (!type || /search|shopping/i.test(type)), e = usable ? impr / s : impr;
    c.total += impr; if (usable) c.known += impr;
    // "< 10%" hides the exact share, so the budget part is kept within what was really lost
    const lost = e - impr, hid = x => /[<>]/.test(get(r, x) || ''), b = !usable ? 0 : Math.max(0, Math.min(lost, hid('lostBudget') && !hid('lostRank') ? lost - e * lr : hid('lostRank') && !hid('lostBudget') ? e * lb : lb + lr > 0 ? lost * lb / (lb + lr) : 0));
    c.eligible[i] += e; c.lostBudget[i] += b; c.lostRank[i] += lost - b;
    c.impr[i] += impr; c.clicks[i] += number(get(r, 'clicks')) || 0; c.cost[i] += number(get(r, 'cost')) || 0; c.conv[i] += number(get(r, 'conv')) || 0; c.value[i] += number(get(r, 'value')) || 0;
  });
  const campaigns = Object.values(by);
  campaigns.forEach(c => { c.hasShare = c.total > 0 && c.known / c.total > .9; if (!c.hasShare) { c.eligible = c.impr.slice(); c.lostBudget.fill(0); c.lostRank.fill(0); } });
  return { days, campaigns, currency, capped };
}
function readTerms(text) {
  const { at, rows } = readTable(text, ['term', 'clicks', 'cost', 'conv'], 'search terms report'), by = {};
  rows.filter(r => r[at.term] && !/^total/i.test(r[at.term])).forEach(r => {
    const k = r[at.term].toLowerCase() + '\n' + (at.campaign < 0 ? '' : r[at.campaign]), t = by[k] = by[k] || { term:r[at.term], match:at.match < 0 ? '' : r[at.match], campaign:at.campaign < 0 ? '' : r[at.campaign], status:at.status < 0 ? '' : r[at.status], clicks:0, cost:0, conv:0 };
    t.clicks += number(r[at.clicks]) || 0; t.cost += number(r[at.cost]) || 0; t.conv += number(r[at.conv]) || 0;
  });
  return Object.values(by);
}

function readChannels(text) {
  const { at, rows } = readTable(text, ['channel', 'cost', 'clicks', 'conv'], 'channel performance report'), by = {};
  rows.forEach(r => { const c = by[r[at.channel]] = by[r[at.channel]] || { name:r[at.channel], clicks:0, cost:0, conv:0 }; ['clicks', 'cost', 'conv'].forEach(k => c[k] += number(r[at[k]]) || 0); });
  return Object.values(by).filter(c => c.cost || c.conv).sort((a, b) => b.cost - a.cost);
}
function readChanges(text) {
  const { at, rows } = readTable(text, ['change'], 'change history report'), from = at.when >= 0 ? at.when : at.day;
  if (from < 0) throw new Error('The change history report is missing "Date & time". Add it and download the report again.');
  return rows.filter(r => r[at.change]).map(r => {
    const m = r[from].match(/\d{4}-\d\d-\d\d|[a-z]{3,9}\.? \d{1,2},? \d{4}|\d{1,2} [a-z]{3,9},? \d{4}/i); if (!m) throw new Error(`I cannot read the date "${r[from]}" in the change history report.`);
    const cell = k => at[k] < 0 || /^-*$/.test(r[at[k]]) ? '' : r[at[k]];
    return { day:isoDay(m[0]), user:cell('user'), campaign:cell('campaign'), adGroup:cell('adGroup'), text:r[at.change].replace(/\s+/g, ' ') };
  }).sort((a, b) => a.day < b.day ? 1 : -1);
}
const READERS = { campaigns:t => readCampaigns(t), adGroups:t => readCampaigns(t, 'adGroup', 'ad group report'), assetGroups:t => readCampaigns(t, 'assetGroup', 'asset group report'), terms:readTerms, channels:readChannels, changes:readChanges };

// ---------- 2. Diagnose ----------
function diagnose(data, opt) {
  const end = data.days.length - opt.lag, weeks = Math.min(8, Math.floor((end - 14) / 7));
  if (weeks < 4) throw new Error(`The report needs at least ${42 + opt.lag} days. It has ${data.days.length}. Download a longer period.`);
  const add = (a, from, to) => { let t = 0; for (let i = from; i < to; i++) t += a[i]; return t; };
  const weekSum = (a, w) => w < 0 ? add(a, end - 7, end) : add(a, end - 14 - 7 * (w + 1), end - 14 - 7 * w);
  const camps = data.campaigns.map(c => {
    const now = {}, normal = {}; FIELDS.forEach(f => { now[f] = weekSum(c[f], -1); normal[f] = 0; for (let w = 0; w < weeks; w++) normal[f] += weekSum(c[f], w) / weeks; });
    let variance = 0; for (let w = 0; w < weeks; w++) variance += (weekSum(c.conv, w) - normal.conv) ** 2 / (weeks - 1);
    const gap = normal.conv - now.conv, o = { name:c.name, hasShare:c.hasShare, now, normal, variance, down:now.conv < .8 * normal.conv && gap * gap > 9 * Math.max(variance, normal.conv) };
    const div = (a, b) => b ? a / b : 0, n = normal, t = now, win = div(n.impr, n.eligible), ctr = div(n.clicks, n.impr), cvr = div(n.conv, n.clicks);
    o.effects = !(n.conv && t.eligible) ? { demand:t.conv - n.conv, budget:0, rank:0, ctr:0, cvr:0 } : {
      demand:(t.eligible - n.eligible) * win * ctr * cvr, budget:-t.eligible * (t.lostBudget / t.eligible - div(n.lostBudget, n.eligible)) * ctr * cvr,
      rank:-t.eligible * (t.lostRank / t.eligible - div(n.lostRank, n.eligible)) * ctr * cvr, ctr:t.impr * (div(t.clicks, t.impr) - ctr) * cvr, cvr:t.clicks * (div(t.conv, t.clicks) - cvr) };
    return o;
  });
  const total = (list, side, f) => list.reduce((s, c) => s + c[side][f], 0), down = camps.filter(c => c.down), gapAll = total(camps, 'normal', 'conv') - total(camps, 'now', 'conv');
  const accountDown = total(camps, 'now', 'conv') < .85 * total(camps, 'normal', 'conv') && gapAll * gapAll > 9 * Math.max(camps.reduce((s, c) => s + c.variance, 0), total(camps, 'normal', 'conv'));
  const hasDrop = down.length > 0 || accountDown, scope = down.length === 1 ? down : camps;
  const sum = side => Object.fromEntries(FIELDS.map(f => [f, total(scope, side, f)])), normal = sum('normal'), now = sum('now');
  const effects = {}; ['demand', 'budget', 'rank', 'ctr', 'cvr'].forEach(k => effects[k] = scope.reduce((s, c) => s + c.effects[k], 0));
  const losses = Object.entries(effects).filter(e => e[1] < 0).sort((a, b) => a[1] - b[1]), main = losses.length ? losses[0][0] : 'cvr';
  const cause = !hasDrop ? 'No real drop' : { budget:'Budget runs out', rank:'Losing auctions', ctr:'Ads get fewer clicks', demand:{ yes:'Ads disapproved', no:'Fewer people searching' }[opt.disapproved] || (opt.insights === 'bad' ? 'Fewer people searching' : 'Fewer chances to show'), cvr:{ held:'Tracking broke', fell:'Website converts less' }[opt.orders] || (opt.source === 'bad' ? 'Tracking broke' : 'Tracking or website') }[main];
  const names = scope.map(c => c.name), raw = data.campaigns.filter(c => names.includes(c.name)), weekly = [];
  for (let w = weeks - 1; w >= -1; w--) weekly.push({ from:data.days[w < 0 ? end - 7 : end - 14 - 7 * (w + 1)], conv:raw.reduce((s, c) => s + weekSum(c.conv, w), 0), now:w < 0 });
  const usual = weekly.filter(w => !w.now).map(w => w.conv);
  return { hasDrop, cause, main, effects, explained:losses.length ? losses[0][1] / losses.reduce((s, e) => s + e[1], 0) : 0, normal, now, scope:down.length === 1 ? down[0].name : 'Whole account', camps, weekly, range:[Math.min(...usual), Math.max(...usual)],
    from:data.days[end - 7], to:data.days[end - 1], normalFrom:data.days[end - 14 - 7 * weeks], normalTo:data.days[end - 15], weeks, hasShare:scope.every(c => c.hasShare) };
}

// When did it start? Try every day in the last 4 weeks as the split, and keep the one that separates "before" and "after" best.
function findStart(data, d) {
  if (!d.hasDrop) return null;
  const list = data.campaigns.filter(c => d.scope === 'Whole account' || c.name === d.scope), end = data.days.indexOf(d.to) + 1, from = Math.max(0, end - 28), day = f => data.days.map((_, i) => list.reduce((s, c) => s + c[f][i], 0));
  const [a, b] = { budget:['lostBudget', 'eligible'], rank:['lostRank', 'eligible'], ctr:['clicks', 'impr'], cvr:['conv', 'clicks'], demand:['eligible'] }[d.main], top = day(a), low = b ? day(b) : null, sign = d.main === 'budget' || d.main === 'rank' ? 1 : -1;
  const v = top.map((x, i) => { if (b) return [x, low[i]]; let s = 0, n = 0; for (let j = i % 7; j < end - 14; j += 7) { s += top[j]; n++; } return [x, n ? s / n : 1]; });
  let best = null, at = null;
  for (let k = from + 7; k <= end - 3; k++) {
    const sum = (i, j) => v.slice(i, j).reduce((s, x) => [s[0] + x[0], s[1] + x[1]], [0, 0]), p = sum(from, k), q = sum(k, end); if (!p[1] || !q[1]) continue;
    const gap = sign * (q[0] / q[1] - p[0] / p[1]), score = gap > 0 ? gap * gap * p[1] * q[1] / (p[1] + q[1]) : 0;
    if (best == null || score > best) { best = score; at = k; }
  }
  return at == null ? null : data.days[at];
}
// Which edit fits? It must be close in time, in the same place, and of a kind that can cause this problem.
const EDIT_KIND = { budget:/budget/i, rank:/bid|target|cpa|roas|strategy/i, ctr:/ad text|headline|description|\bads?\b|asset|creative/i, demand:/keyword|location|schedule|paus|targeting|audience|network|language|status|new ads/i, cvr:/url|landing|checkout|page|conversion|\btag\b|goal/i };
function rateChanges(changes, d, start) {
  return changes.map(c => {
    const gap = start ? Math.round((Date.parse(c.day) - Date.parse(start)) / 864e5) : 99, near = gap >= -3 && gap <= 1, place = !c.campaign || /^whole account$/i.test(c.campaign) || d.scope === 'Whole account' || c.campaign === d.scope;
    return { ...c, link:near && place && EDIT_KIND[d.main].test(c.text) ? 'Fits the drop' : near && place ? 'Same days, other kind of edit' : near ? 'Same days, other campaign' : 'Not near the drop' };
  });
}
// Normal week against this week for ad groups or asset groups, on the same dates as the campaigns
function compareGroups(data, d) {
  const i = s => data.days.indexOf(s), a = i(d.normalFrom), b = i(d.normalTo), x = i(d.from), y = i(d.to); if (a < 0 || x < 0 || y < 0) return null;
  const add = (v, p, q) => { let t = 0; for (let k = p; k <= q; k++) t += v[k]; return t; };
  return data.campaigns.map(c => ({ name:c.name, parent:c.parent, conv0:add(c.conv, a, b) / d.weeks, conv1:add(c.conv, x, y), cost0:add(c.cost, a, b) / d.weeks, cost1:add(c.cost, x, y) })).sort((p, q) => (p.conv1 - p.conv0) - (q.conv1 - q.conv0));
}

// Search terms. With no conversions after 3 or more were expected, bad luck alone is unlikely (about 1 in 20).
const SMALL = new Set('a an and the for to of in on at is my me i how what near with from by or your'.split(' '));
function studyTerms(all, brand, expect = 3) {
  // Brand searches convert far better, so they would distort the average. They are counted separately.
  const open = all.filter(t => !/excluded/i.test(t.status) || /added/i.test(t.status)), isBrand = t => !!brand && t.term.toLowerCase().includes(brand.toLowerCase()), sumOf = l => ({ clicks:l.reduce((s, t) => s + t.clicks, 0), cost:l.reduce((s, t) => s + t.cost, 0), conv:l.reduce((s, t) => s + t.conv, 0) });
  const own = open.filter(isBrand), rest = open.filter(t => !isBrand(t)), share = {}; open.forEach(t => { const o = share[t.campaign] = share[t.campaign] || [0, 0]; o[1] += t.clicks; if (isBrand(t)) o[0] += t.clicks; });
  return { ...studyPlain(rest, expect), all:open, brand:brand ? { own:sumOf(own), rest:sumOf(rest), leaks:own.filter(t => share[t.campaign][0] / share[t.campaign][1] < .5) } : null };
}
function studyPlain(live, expect) {
  const clicks = live.reduce((s, t) => s + t.clicks, 0), conv = live.reduce((s, t) => s + t.conv, 0), cost = live.reduce((s, t) => s + t.cost, 0);
  if (!conv) return { live, waste:[], words:[], costly:[], winners:[], cost, wasteCost:0, enough:false };
  const rate = conv / clicks, cpa = cost / conv, need = expect / rate, words = {};
  const byCost = (a, b) => b.cost - a.cost, waste = live.filter(t => t.conv === 0 && t.clicks >= need).sort(byCost);
  // A word is judged only on searches that are not already listed. Otherwise one bad search could ban a useful word.
  live.forEach(t => new Set(t.term.toLowerCase().split(/[^\p{L}\p{M}\p{N}]+/u).filter(w => w && !SMALL.has(w))).forEach(w => { const o = words[w] = words[w] || { word:w, terms:[], clicks:0, cost:0, conv:0 }; o.conv += t.conv; if (!waste.includes(t)) { o.terms.push(t); o.clicks += t.clicks; o.cost += t.cost; } }));
  const bad = Object.values(words).filter(w => w.terms.length > 1 && w.conv === 0 && w.clicks >= need).sort(byCost);
  const set = new Set([...waste, ...bad.flatMap(w => w.terms)]);
  return { live, cost, cpa, need, enough:true, waste, words:bad, wasteCost:[...set].reduce((s, t) => s + t.cost, 0), wasteCount:set.size,
    costly:live.filter(t => t.conv > 0 && t.clicks >= need && t.cost / t.conv > 2 * cpa).sort(byCost), winners:live.filter(t => /^none$/i.test(t.status) && t.conv >= 5 && t.cost / t.conv <= cpa).sort((a, b) => b.conv - a.conv) };
}

// ---------- 3. What the client should do. Each step: what to change, where, who, how to know it worked ----------
const ADVICE = {
  'Budget runs out':{ issue:'The daily budget is used up before the day ends. After that the ads stop showing, so people who search later do not see them.', proof:'The share of impressions lost to budget went up. Click-through rate and conversion rate matter less here, because the ads that did show still worked.',
    steps:[['Check whether someone lowered the daily budget around the date of the drop.', 'Campaigns > Change history', 'Account team', 'You know who changed it and why'], ['Stop spend on searches that never convert, before adding money.', 'Campaigns > Insights and reports > Search terms', 'Account team', 'Negative keywords are added'], ['If cost per conversion still meets the target, put the budget back to its earlier level.', 'Campaigns > Budget column', 'Account team and client', 'Impressions lost to budget return to normal']] },
  'Losing auctions':{ issue:'Other advertisers win more of the auctions. The ads show less often, and clicks often cost more.', proof:'The share of impressions lost to rank went up.',
    steps:[['Check whether the target CPA, target ROAS or bids became stricter.', 'Campaigns > Change history', 'Account team', 'You know if a bid change matches the date'], ['See whether a new or stronger competitor appeared.', 'Campaigns > Insights and reports > Auction insights', 'Account team', 'The main competitors are named'], ['Loosen the target in small steps and improve how closely the ads match the searches.', 'Campaign settings > Bidding', 'Account team', 'Impressions lost to rank return to normal, and cost per conversion stays acceptable']] },
  'Ads get fewer clicks':{ issue:'The ads show as often as before, but fewer people choose them.', proof:'Click-through rate fell while impressions held up better.',
    steps:[['Compare the current ad text with the version before the drop.', 'Campaigns > Change history', 'Account team', 'You know which text changed'], ['Check that the searches still match what the ad offers.', 'Campaigns > Insights and reports > Search terms', 'Account team', 'Unrelated searches are excluded'], ['Bring back the earlier ad and run the new one beside it.', 'Campaigns > Ads', 'Account team', 'Click-through rate returns to normal']] },
  'Ads disapproved':{ issue:'Some ads failed a policy review, so they cannot show.', proof:'The ads had fewer chances to show, and you confirmed that some are disapproved.',
    steps:[['Open each disapproved ad and read the policy reason.', 'Campaigns > Ads > Status column', 'Account team', 'Every reason is listed'], ['Fix the ad or the landing page, then ask for a new review.', 'Campaigns > Ads', 'Account team and website team', 'The ads are approved again'], ['Keep at least one approved ad in every ad group.', 'Campaigns > Ads', 'Account team', 'No ad group is without an approved ad']] },
  'Fewer people searching':{ issue:'The ads had fewer chances to show. They are approved and win their usual share, so demand is the likely reason.', proof:'Eligible impressions fell while the share won stayed close to normal.',
    steps:[['Check that nobody paused keywords or narrowed the locations or schedule.', 'Campaigns > Change history', 'Account team', 'No targeting change matches the date'], ['Compare with the same weeks last year.', 'Reports, or Google Trends for the main searches', 'Account team', 'You know if this is the usual season'], ['If demand is really lower, agree on a new target before changing bids.', 'Meeting with the client', 'Account team and client', 'The new target is written down']] },
  'Fewer chances to show':{ issue:'The ads had fewer chances to show. Two things can cause this: disapproved ads, or fewer people searching.', proof:'Eligible impressions fell. This file does not say why.',
    steps:[['Check the status of the ads first.', 'Campaigns > Ads > Status column', 'Account team', 'You know if any ads are disapproved'], ['Check for paused keywords or narrower targeting.', 'Campaigns > Change history', 'Account team', 'No targeting change matches the date'], ['If both are fine, compare demand with last year.', 'Reports, or Google Trends', 'Account team', 'The real cause is confirmed']] },
  'Tracking broke':{ issue:'People are still buying, but Google Ads has stopped recording some of the sales. The sales are not lost. The reports are wrong.', proof:'Conversion rate fell in the reports, and you confirmed that the shop\'s own orders did not fall.',
    steps:[['Do not change bids or budgets until this is fixed. Automated bidding learns from these numbers.', 'All campaigns', 'Account team', 'No edits were made in between'], ['Place a test order and check that the conversion is recorded.', 'Goals > Conversions > Summary', 'Website team', 'The test order appears as a conversion'], ['Repair the conversion tag and compare with shop orders every day for a week.', 'Website, then Goals > Conversions', 'Website team', 'Recorded conversions follow shop orders again']] },
  'Website converts less':{ issue:'The same kind of visitors arrive, but fewer of them buy.', proof:'Conversion rate fell in the reports, and you confirmed that the shop\'s own orders fell too.',
    steps:[['Go through a full purchase on a phone and on a computer.', 'The website', 'Website team', 'Every step works'], ['Check page speed, stock, prices and payment errors since the drop.', 'The website and payment provider', 'Website team', 'The broken step is found'], ['Reverse any website change made around the date of the drop.', 'The website', 'Website team', 'Conversion rate returns to normal']] },
  'Tracking or website':{ issue:'Clicks arrive as usual, but fewer conversions are recorded. Either the tracking broke or the website sells less.', proof:'Conversion rate fell. Google Ads alone cannot tell these two apart.',
    steps:[['Compare with the shop\'s own orders for the same days. This one check decides the cause.', 'Shop or order system', 'Client', 'You know if real orders fell'], ['If orders held steady, repair the conversion tag.', 'Goals > Conversions > Summary', 'Website team', 'Recorded conversions follow shop orders again'], ['If orders fell too, test the full purchase on a phone and on a computer.', 'The website', 'Website team', 'The broken step is found']] },
  'No real drop':{ issue:'Conversions moved, but not more than they usually do from week to week.', proof:'The change is smaller than the limit this report uses for a real drop.',
    steps:[['Make no big changes because of this week alone.', 'All campaigns', 'Account team', 'The account keeps running as it is'], ['Run this report again next week.', 'This tool', 'Account team', 'The next week is also within the usual range']] }
};

// Checks that live on a screen in Google Ads or with the client, not in a download
const LOOK = {
  disapproved:{ name:'Status of the ads', where:'Campaigns > Ads > Status column', ask:'Are any ads disapproved?', why:'A disapproved ad cannot show.', options:[['no', 'No'], ['yes', 'Yes, some are']] },
  orders:{ name:'The shop\'s own orders', where:'Ask the client, or check the shop system', ask:'Did real orders fall too?', why:'This separates broken tracking from a website problem.', options:[['held', 'No, they held steady'], ['fell', 'Yes, they fell']] },
  source:{ name:'Data manager', where:'Tools > Data manager', ask:'Do all connected sources work?', why:'A broken source stops conversions from reaching Google Ads.', options:[['ok', 'Yes'], ['bad', 'No, one has a problem']] },
  auction:{ name:'Auction insights', where:'Campaigns, tick the campaign > Auction insights', ask:'Is there a new or stronger competitor?', why:'A stronger competitor can push your ads down.', options:[['ok', 'No'], ['bad', 'Yes']] },
  insights:{ name:'Insights page', where:'Campaigns > Insights', ask:'Did search interest fall?', why:'Lower interest means fewer chances to show, with nothing broken.', options:[['ok', 'No, it is steady'], ['bad', 'Yes, it fell']] },
  brandList:{ name:'Brand exclusions', where:'Campaigns > Settings > Additional settings > Brand exclusions', ask:'Is your own brand excluded from Performance Max?', why:'Without it, Performance Max can take cheap brand searches and look better than it is.', options:[['ok', 'Yes'], ['bad', 'No'], ['skip', 'No Performance Max']] }
};
const FILE_NAME = { campaigns:'Campaign report', changes:'Change history', terms:'Search terms report', adGroups:'Ad group report', assetGroups:'Asset group report', channels:'Channel performance report' };

function buildReport(files, opt) {
  const data = files.campaigns, d = diagnose(data, opt), a = { ...ADVICE[d.cause] }, t = files.terms ? studyTerms(files.terms, opt.brand) : null, start = findStart(data, d), changes = files.changes ? rateChanges(files.changes, d, start) : null, fit = changes ? changes.find(c => c.link === 'Fits the drop') : null,
    adGroups = files.adGroups ? compareGroups(files.adGroups, d) : null, assetGroups = files.assetGroups ? compareGroups(files.assetGroups, d) : null, channels = files.channels || null, cur = data.currency || opt.currency || '';
  const div = (x, y) => y ? x / y : 0, n = d.normal, w = d.now, hidden = d.cause === 'Tracking broke', gap = n.conv - w.conv;
  const int = x => Math.round(x).toLocaleString('en-IN'), one = x => x < 20 ? x.toFixed(1).replace(/\.0$/, '') : int(x), money = x => (cur ? cur + ' ' : '') + int(x), pc = x => (100 * x).toFixed(1) + '%';
  const day = s => new Date(s + 'T00:00:00Z').toLocaleDateString('en-GB', { day:'numeric', month:'short', year:'numeric', timeZone:'UTC' });
  const where = d.scope === 'Whole account' ? 'across the whole account' : `in the "${d.scope}" campaign`;
  if (d.cause === 'Tracking broke' && opt.orders !== 'held') a.proof = 'Conversion rate fell in the reports, and you found a problem with a source in Data manager. Compare with real orders to be sure.';
  if (d.cause === 'Fewer people searching' && opt.insights === 'bad') a.proof += ' The Insights page also shows lower search interest.';
  if (d.cause === 'Losing auctions' && opt.auction === 'bad') a.proof += ' You also saw a new or stronger competitor in Auction insights.';
  const steps = a.steps.map(s => s.slice());
  if (fit) {
    const row = [`Look at this edit from ${day(fit.day)}: "${fit.text}"${fit.campaign ? ` in ${fit.campaign}` : ''}. Reverse it if it was not planned.`, 'Campaigns > Change history', 'Account team', 'The edit is confirmed or reversed'], at = steps.findIndex(s => /Change history/.test(s[1]));
    if (at >= 0) steps[at] = row; else steps.splice(1, 0, row);
  }
  if (t && t.wasteCost > 0) {
    const list = [...t.words.map(x => `"${x.word}"`), ...t.waste.map(x => `"${x.term}"`)], text = `Review these as negative keywords: ${list.join(', ')}.${hidden ? ' Wait until tracking is fixed, because some of them may have converted.' : ''}`;
    const row = [text, 'Campaigns > Insights and reports > Search terms', 'Account team', `About ${money(t.wasteCost)} of spend is freed in the same period`];
    if (d.cause === 'Budget runs out') steps[1] = row; else steps.push(row);
  }
  if (opt.brandList === 'bad') steps.push(['Add your own brand to the brand exclusions of Performance Max, if you want brand searches to stay in the brand campaign.', LOOK.brandList.where, 'Account team and client', 'Brand searches appear only in the brand campaign']);
  if (t && t.brand && t.brand.leaks.length) steps.push([`Brand searches also run in a non-brand campaign: ${t.brand.leaks.map(x => `"${x.term}" in ${x.campaign}`).join(', ')}. Exclude them there.`, 'Campaigns > Insights and reports > Search terms', 'Account team', 'Brand searches appear only in the brand campaign']);
  const checks = [['Chances to show (eligible impressions)', int(n.eligible), int(w.eligible), 'demand'], ['Lost to budget', pc(div(n.lostBudget, n.eligible)), pc(div(w.lostBudget, w.eligible)), 'budget'], ['Lost to rank', pc(div(n.lostRank, n.eligible)), pc(div(w.lostRank, w.eligible)), 'rank'], ['Click-through rate', pc(div(n.clicks, n.impr)), pc(div(w.clicks, w.impr)), 'ctr'], ['Conversion rate', pc(div(n.conv, n.clicks)), pc(div(w.conv, w.clicks)), 'cvr']]
    .filter(c => d.hasShare || !['budget', 'rank'].includes(c[3]))
    .map(([name, x, y, k]) => ({ name, normal:x, now:y, effect:d.effects[k], verdict:d.hasDrop && k === d.main ? 'Main cause' : d.effects[k] < -.05 * n.conv ? 'Also pulled down' : d.effects[k] > .05 * n.conv ? 'Helped' : 'Normal' }));
  const notes = [`"This week" is ${day(d.from)} to ${day(d.to)}. "Normal" is the average of ${d.weeks} earlier weeks, ${day(d.normalFrom)} to ${day(d.normalTo)}. The week in between is left out, because the problem may have started there.`,
    opt.lag ? `The latest ${opt.lag} days are left out, because conversions can be recorded some days after the click.` : 'All days are used. If conversions are often recorded days after the click, the latest days can look too low.',
    'A campaign counts as down when conversions fall by 20% or more and the fall is clearly bigger than the usual weekly change.', 'Festivals and seasons are not removed. Compare with last year before making large changes.'];
  if (!d.hasShare) notes.push('Impression share was not available for every campaign here, so budget and rank could not be checked separately.');
  if (data.capped) notes.push('Google Ads shows very small and very large shares only as "< 10%" or "> 90%", so budget and rank figures are approximate on those days.');
  if (t) notes.push('A search term is listed as waste only after enough clicks to expect 3 conversions at the average rate, with none recorded. Please read each one before excluding it.');
  const head = !d.hasDrop ? `No real drop. Recorded conversions were ${one(w.conv)} this week and ${one(n.conv)} in a normal week.` : `Recorded conversions fell ${Math.round(100 * gap / n.conv)}% ${where}. The most likely cause: ${d.cause.toLowerCase()}.`;
  const facts = [['Conversions', one(n.conv), one(w.conv), div(w.conv, n.conv) - 1], ['Cost', money(n.cost), money(w.cost), div(w.cost, n.cost) - 1], ['Clicks', int(n.clicks), int(w.clicks), div(w.clicks, n.clicks) - 1], ['Cost per conversion', money(div(n.cost, n.conv)), w.conv ? money(w.cost / w.conv) : '–', w.conv ? div(w.cost / w.conv, div(n.cost, n.conv)) - 1 : null]];
  if (n.value) facts.splice(1, 0, ['Conversion value', money(n.value), money(w.value), div(w.value, n.value) - 1]);
  const value = n.value && d.hasDrop ? `That is about ${money(gap * n.value / n.conv)} of conversion value a week${hidden ? ' missing from the reports' : ' below normal'}.` : '';
  const sure = !d.hasDrop ? '' : d.explained >= .7 ? `This cause explains ${Math.round(100 * d.explained)}% of the fall.` : `This cause explains only ${Math.round(100 * d.explained)}% of the fall, so something else is also wrong. Check by hand before acting.`;
  const after = !d.hasDrop ? [['Next week', 'Run the report again with new data.']] : [['Today', 'Agree who owns each step in the table above.'], ['3 days after the fix', hidden ? 'Compare recorded conversions with shop orders for each day.' : `Check the main signal again: ${{ demand:'eligible impressions', budget:'impressions lost to budget', rank:'impressions lost to rank', ctr:'click-through rate', cvr:'conversion rate' }[d.main]}.`],
    ['7 days after the fix', `Expect ${one(d.range[0])} to ${one(d.range[1])} conversions a week, the usual range ${d.scope === 'Whole account' ? 'for this account' : 'for this campaign'}.`], ['14 days after the fix', 'If conversions are still below that range, the cause was different. Run this report again with new data.']];
  const done = [...Object.keys(FILE_NAME).map(k => [FILE_NAME[k], files[k] ? 'Read by the tool' : 'Not added']), ...Object.keys(LOOK).map(k => [LOOK[k].name, opt[k] ? `${LOOK[k].ask} ${(LOOK[k].options.find(o => o[0] === opt[k]) || ['', ''])[1]}` : 'Not checked'])];
  return { d, a, t, opt, data, start, changes, fit, adGroups, assetGroups, channels, done, account:opt.account || 'Ads account', cur, money, int, one, pc, day, head, value, sure, facts, checks, steps, after, notes, made:new Date().toISOString().slice(0, 10) };
}

// ---------- 4. Excel file ----------
function xlsx(sheets) {
  const esc = s => String(s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'), col = i => String.fromCharCode(65 + i), top = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', ns = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main', rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', pkg = 'http://schemas.openxmlformats.org/package/2006';
  const cellXml = (c, ref, loose) => { const v = c && typeof c === 'object' ? c.v : c, s = c && typeof c === 'object' ? c.s : loose ? 0 : 6; return v === '' || v == null ? `<c r="${ref}" s="${s}"/>` : typeof v === 'number' ? `<c r="${ref}" s="${s}"><v>${isFinite(v) ? v : 0}</v></c>` : `<c r="${ref}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>`; };
  const sheetXml = s => top + `<worksheet xmlns="${ns}"><sheetViews><sheetView workbookViewId="0"${s.loose ? '/>' : '><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView>'}</sheetViews><cols>${s.cols.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${s.rows.map((r, y) => `<row r="${y + 1}">${r.map((c, x) => cellXml(c, col(x) + (y + 1), s.loose)).join('')}</row>`).join('')}</sheetData>${s.loose ? '' : `<autoFilter ref="A1:${col(s.cols.length - 1)}${s.rows.length}"/>`}</worksheet>`;
  const files = { '[Content_Types].xml':top + `<Types xmlns="${pkg}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`,
    '_rels/.rels':top + `<Relationships xmlns="${pkg}/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml':top + `<workbook xmlns="${ns}" xmlns:r="${rel}"><sheets>${sheets.map((s, i) => `<sheet name="${esc(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`,
    'xl/_rels/workbook.xml.rels':top + `<Relationships xmlns="${pkg}/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${rel}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId99" Type="${rel}/styles" Target="styles.xml"/></Relationships>`,
    'xl/styles.xml':top + `<styleSheet xmlns="${ns}"><numFmts count="2"><numFmt numFmtId="164" formatCode="0.0%"/><numFmt numFmtId="165" formatCode="#,##0.0"/></numFmts><fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="15"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFD6EEF0"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="7"><xf/><xf fontId="1" fillId="2" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf><xf fontId="2" applyFont="1"/><xf numFmtId="3" applyNumberFormat="1" applyAlignment="1"><alignment vertical="top"/></xf><xf numFmtId="164" applyNumberFormat="1" applyAlignment="1"><alignment vertical="top"/></xf><xf numFmtId="165" applyNumberFormat="1" applyAlignment="1"><alignment vertical="top"/></xf><xf applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf></cellXfs></styleSheet>` };
  sheets.forEach((s, i) => files[`xl/worksheets/sheet${i + 1}.xml`] = sheetXml(s));
  return zip(files);
}
// An .xlsx file is a zip of XML files. This writes one without compression.
function zip(files) {
  const table = Array.from({ length:256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ n >>> 1 : n >>> 1; return n >>> 0; }), enc = new TextEncoder(), out = [], dir = []; let at = 0;
  const crc = b => { let c = 0xFFFFFFFF; for (const x of b) c = table[(c ^ x) & 255] ^ c >>> 8; return (c ^ 0xFFFFFFFF) >>> 0; };
  const pack = parts => { const b = new Uint8Array(parts.reduce((s, p) => s + p[1], 0)), v = new DataView(b.buffer); let i = 0; parts.forEach(([x, n]) => { n === 2 ? v.setUint16(i, x, true) : v.setUint32(i, x, true); i += n; }); return b; };
  for (const name in files) {
    const n = enc.encode(name), b = enc.encode(files[name]), info = [[20, 2], [0, 2], [0, 2], [0, 2], [33, 2], [crc(b), 4], [b.length, 4], [b.length, 4], [n.length, 2], [0, 2]];
    out.push(pack([[0x04034b50, 4], ...info]), n, b); dir.push(pack([[0x02014b50, 4], [20, 2], ...info, [0, 2], [0, 2], [0, 2], [0, 4], [at, 4]]), n); at += 30 + n.length + b.length;
  }
  const size = dir.reduce((s, b) => s + b.length, 0), n = Object.keys(files).length;
  return new Blob([...out, ...dir, pack([[0x06054b50, 4], [0, 2], [0, 2], [n, 2], [n, 2], [size, 4], [at, 4], [0, 2]])], { type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
