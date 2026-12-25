// Tests the health check: makes invented accounts, hides problems in them, and counts what the rules find.
// The size of each hidden problem is random and includes small ones on purpose, so some should be missed.
const HT_CHECKS = { tracking:'Sales not recorded for some days', searches:'Searches that never convert', winners:'Good searches that are not keywords', brand:'Brand searches in another campaign', campaigns:'A campaign that costs too much', adgroups:'A weak ad group', budget:'A good campaign short of budget', rank:'Ads that lose too many auctions', ads:'Ads that people stopped clicking', pmax:'A weak channel in Performance Max', calm:'Too many big edits' };

function makeTestAccount(seed) {
  let s = seed * 2654435761 >>> 0; const rnd = () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const between = (a, b) => a + (b - a) * rnd(), pick = a => a[Math.floor(rnd() * a.length)], gauss = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd());
  const count = m => { if (m > 40) return Math.max(0, Math.round(m + Math.sqrt(m) * gauss())); let k = 0, p = Math.exp(-m), q = rnd(); while (q > p) { q *= rnd(); k++; } return k; };
  const bad = Object.fromEntries(Object.keys(HT_CHECKS).map(k => [k, rnd() < .25])), N = 70, days = Array.from({ length:N }, (_, i) => addDays('2026-10-05', i)), names = ['Generic search', 'Category search', 'Shopping'];
  const cvr = between(.025, .05), cpc = between(12, 35), value = between(1200, 3500), hit = Object.fromEntries(['tracking', 'campaigns', 'adgroups', 'budget', 'rank', 'ads'].map(k => [k, pick(names)]));
  if (hit.adgroups === hit.campaigns) hit.adgroups = names.find(n => n !== hit.campaigns);
  if (hit.budget === hit.campaigns || hit.budget === hit.adgroups) hit.budget = names.find(n => n !== hit.campaigns && n !== hit.adgroups);
  const gap = Math.round(between(3, 10)), dear = between(1.4, 3), weakAds = between(.6, .9), lostB = between(.08, .35), lostR = between(.25, .55), worse = between(1.6, 4);
  const blank = (name, parent, type) => ({ name, parent, type, hasShare:type !== 'Performance Max', ...Object.fromEntries(FIELDS.map(f => [f, Array(N).fill(0)])) }), campaigns = [], groups = [];
  [['Brand search', 'Search', 900, .12, .3, 3], ...names.map(n => [n, n === 'Shopping' ? 'Shopping' : 'Search', between(3500, 9000), between(.03, .06), 1, 1]), ['Performance Max', 'Performance Max', 8000, .02, .6, 1]].forEach(([name, type, size, ctr, price, rate]) => {
    const c = blank(name, name, type), parts = ['A', 'B', 'C'].map(x => blank(`${name} ${x}`, name, type)), share = [.5, .3, .2], lb = bad.budget && hit.budget === name ? lostB : between(0, .06), lr = bad.rank && hit.rank === name ? lostR : between(.05, .22);
    for (let i = 0; i < N; i++) {
      const e = count(size * [1, .97, .95, .98, 1.05, 1.12, 1.08][i % 7] * between(.9, 1.1)), b = c.hasShare ? Math.round(e * lb * between(.8, 1.2)) : 0, r = c.hasShare ? Math.round(e * lr * between(.85, 1.15)) : 0, impr = e - b - r;
      c.eligible[i] = e; c.lostBudget[i] = b; c.lostRank[i] = r; c.impr[i] = impr;
      parts.forEach((p, k) => {
        const clicks = count(impr * share[k] * ctr * (bad.ads && hit.ads === name && i >= N - 28 ? weakAds : 1)), cost = clicks * cpc * price * between(.92, 1.08);
        const conv = bad.tracking && hit.tracking === name && i >= N - gap ? 0 : count(clicks * cvr * rate * (bad.campaigns && hit.campaigns === name ? 1 / dear : 1) * (price === .6 ? .6 : 1) * (bad.adgroups && hit.adgroups === name && k === 2 ? 1 / worse : 1));
        [['impr', impr * share[k]], ['clicks', clicks], ['cost', cost], ['conv', conv], ['value', conv * value]].forEach(([f, v]) => { p[f][i] += v; if (f !== 'impr') c[f][i] += v; });
      });
    }
    campaigns.push(c); groups.push(...parts);
  });
  const terms = [], term = (name, clicks, conv, campaign, status, price = 1) => terms.push({ term:name, match:'Broad match', campaign, status, clicks, conv, cost:clicks * cpc * price });
  for (let i = 0; i < 40; i++) { const k = Math.round(Math.exp(between(3, 6.4))); term(`product ${String.fromCharCode(97 + i % 26)}${i}`, k, count(k * cvr), pick(names.slice(0, 2)), 'Added'); }
  term('mybrand', 900, count(900 * cvr * 3), 'Brand search', 'Added', .3);
  let planted = 0; if (bad.searches) for (let i = 0, n = 1 + Math.floor(rnd() * 5); i < n; i++) { const k = Math.round(between(30, 300)); term(`useless${i} item${i}`, k, 0, pick(names.slice(0, 2)), 'None'); planted += k * cpc; }
  if (bad.winners) for (let i = 0, n = 1 + Math.floor(rnd() * 3); i < n; i++) { const k = Math.round(between(100, 400)); term(`popular${i} choice${i}`, k, count(k * cvr * 1.3), pick(names.slice(0, 2)), 'None'); }
  if (bad.brand) term('mybrand shoes', 60, count(60 * cvr * 3), 'Generic search', 'None');
  const channels = [['Google Search', .5, .6], ['YouTube', .2, .15], ['Google Display Network', .15, .11], ['Discover', .15, .14]].map(([name, a, b]) => { const w = bad.pmax && name === 'Google Display Network' ? [.35, .35 / between(1.6, 5)] : [a, b]; return { name, cost:w[0] * 1e5, clicks:w[0] * 8000, conv:count(w[1] * 150) }; });
  const changes = Array.from({ length:bad.calm ? 3 + Math.floor(rnd() * 3) : Math.floor(rnd() * 2) }, () => ({ day:days[N - 1 - Math.floor(rnd() * 12)], user:'', campaign:'Generic search', adGroup:'', text:pick(['Daily budget changed', 'Target CPA changed']) }));
  return { bad, planted, files:{ campaigns:{ days, campaigns, currency:'INR', capped:0 }, adGroups:{ days, campaigns:groups, currency:'INR', capped:0 }, terms, channels, changes } };
}
// The limits in the rules were set with accounts 1 to 400. The page shows accounts 1001 to 1400, which were not used for that.
function testHealthCheck(n = 400, first = 1001) {
  const out = Object.fromEntries(Object.keys(HT_CHECKS).map(k => [k, { planted:0, found:0, clean:0, alarm:0 }])), all = { cost:0, found:0, n };
  for (let i = first; i < first + n; i++) {
    const a = makeTestAccount(i), h = healthCheck({ ...a.files, drop:null }, { lag:0, brand:'mybrand' });
    for (const k in out) { const x = h.list.find(q => q.id === k), yes = !!x && (x.status === 'fix' || (x.status === 'watch' && !(k === 'budget'))); if (a.bad[k]) { out[k].planted++; out[k].found += yes; } else { out[k].clean++; out[k].alarm += yes; } }
    if (a.bad.searches) { all.cost += a.planted; all.found += Math.min(a.planted, h.paste.filter(p => /useless/.test(p.text)).reduce((s, p) => s + p.cost, 0)); }
  }
  return { out, all };
}
function healthTestCard() {
  const r = S.healthTest = S.healthTest || testHealthCheck(), rows = Object.entries(r.out), sum = k => rows.reduce((s, x) => s + x[1][k], 0), p = (a, b) => pct(a / b);
  return [tile('Health check: problems found', p(sum('found'), sum('planted')), `${sum('found')} of ${sum('planted')} hidden problems`, '#d6eef0'), tile('False alarms', (100 * sum('alarm') / sum('clean')).toFixed(1) + '%', `${sum('alarm')} of ${int(sum('clean'))} checks where nothing was wrong`, '#ffe8c4'), tile('Wasted search money found', p(r.all.found, r.all.cost), 'of the amount that was hidden', '#e2e6fa'), tile('Test accounts', int(r.all.n), 'made in your browser just now', '#fbdcd8'),
    card('c12', 'Health check: what does it find, and what does it miss?', 'Problems were hidden in invented accounts. Their size was random, and small ones were included on purpose. The limits in the rules were set on other accounts, not on these.', table([['Hidden problem', x => HT_CHECKS[x[0]]], ['Hidden', x => int(x[1].planted), 1], ['Found', x => int(x[1].found), 1], ['Share found', x => p(x[1].found, x[1].planted), 1], ['False alarms', x => `${x[1].alarm} of ${x[1].clean}`, 1]], rows))];
}
