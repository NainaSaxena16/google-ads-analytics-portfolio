// Tests that anyone can repeat: the page "How it was tested" runs them in the browser.

// 147 sentences in English, Hindi and Hinglish, written separately, without looking at the word lists
function testWords() {
  const o = { n:0, first:0, seen:0, sure:0, sureRight:0, none:0, lang:{} };
  DATA.phrases.forEach(x => { const u = understand(x.text), ids = u.list.map(p => p.id), l = o.lang[x.language] = o.lang[x.language] || { n:0, seen:0 }; o.n++; l.n++; if (ids[0] === x.problem) o.first++; if (ids.includes(x.problem)) { o.seen++; l.seen++; } if (u.kind === 'sure') { o.sure++; if (ids[0] === x.problem) o.sureRight++; } if (u.kind === 'none') o.none++; });
  return o;
}
function wordsTestCard() {
  const o = S.wt = S.wt || testWords(), p = (a, b) => pct(a / b), L = { en:'English', hi:'Hindi', hinglish:'Hinglish' };
  return [tile('Right problem offered', p(o.seen, o.n), `${o.seen} of ${o.n} sentences`, '#d9e7fd'), tile('Right problem first', p(o.first, o.n), `${o.first} of ${o.n}`, '#e6f4ea'), tile('When it says it understood', p(o.sureRight, o.sure), `right in ${o.sureRight} of ${o.sure}`, '#fef3d6'), tile('Not understood at all', String(o.none), 'then it shows the problem areas', '#fce4e1'),
    el('p', 'note c12', `The sentences were written by an AI model that did not see the word lists. By language: ${Object.entries(o.lang).map(([k, v]) => `${L[k]} ${v.seen} of ${v.n}`).join(', ')}. After the first run (139 of 147 offered), one misleading rule was removed. Real people write in more ways, so expect less.`)];
}
// Campaigns with a known truth: is the change the right one, and how often does it call a healthy campaign bad?
function testAdvice(n = 600) {
  let s = 991; const rnd = () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }, gauss = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd()), count = m => { if (m > 40) return Math.max(0, Math.round(m + Math.sqrt(m) * gauss())); let k = 0, p = Math.exp(-m), q = rnd(); while (q > p) { q *= rnd(); k++; } return k; }, between = (a, b) => a + (b - a) * rnd();
  const o = { dear:[0, 0], tag:[0, 0], grow:[0, 0], fine:[0, 0] }, goal = 500;
  for (let i = 0; i < n; i++) {
    const truth = ['dear', 'tag', 'grow', 'fine'][i % 4], clicks = between(800, 6000), cpc = between(8, 25), cvr = cpc / goal / (truth === 'dear' ? between(1.8, 4) : between(.85, 1)), lb = truth === 'grow' ? between(.12, .4) : between(0, .06), impr = clicks * 20, side = off => { const k = count(clicks), e = impr / (1 - lb - .1); return { cost:k * cpc, clicks:k, impr, conv:off ? 0 : count(k * cvr), value:0, eligible:e, lostBudget:e * lb, lostRank:e * .1 }; };
    const c = { account:'', name:'Test', type:'Search', now:side(truth === 'tag'), prev:side(false), state:'', hasShare:true, currency:'INR', budget:null }, r = adviseAccount({ days:28, camps:[c], currency:'INR' }, [c], '', { target:goal }).rows[0], t = r.top;
    const ok = truth === 'dear' ? r.level === 'fix' && t.kind === 'save' : truth === 'tag' ? r.hidden : truth === 'grow' ? r.acts.some(a => a.kind === 'gain') : r.level !== 'fix'; o[truth][1]++; if (ok) o[truth][0]++;
  }
  return o;
}
function rulesTestCard() {
  const o = S.at = S.at || testAdvice(), x = S.xt = S.xt || testExperiments(), f = a => `${a[0]} of ${a[1]}`;
  return [card('c6', 'Campaign rules', 'Invented campaigns where I know the truth.', table([['What was true', r => r[0]], ['Right advice', r => f(r[1]), 1]], [['The campaign is 1.8 to 4 times too expensive', o.dear], ['The tag stopped', o.tag], ['Good, but short of budget', o.grow], ['Healthy, and not called “Fix now”', o.fine]])),
    card('c6', 'Experiments', `${int(x.n)} invented tests for each row.`, table([['What was true', r => r[0]], ['Says B won', r => pct(r[1].win), 1], ['Says B lost', r => pct(r[1].lose), 1]], [['No difference at all', x.none], ['B brings 30% more', x.good], ['B brings 50% more', x.great]]), el('p', 'note', 'Each side had 40 to 300 conversions, and varied about 4% more than pure luck. With no difference, a wrong winner should be rare. A real gain of 30% often stays undecided, because many of these tests are small.'))];
}
