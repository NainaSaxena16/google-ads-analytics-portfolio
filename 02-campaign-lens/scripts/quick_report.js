// Answer one customer: a report, the account, the dates and the problem go in. A report, a PDF and a reply to the customer come out.
// The decisions come from campaign_advice.js. This file picks the numbers that answer the question, and writes them down.

const digits = s => String(s || '').replace(/\D/g, ''), shortDay = s => new Date(s + 'T00:00:00Z').toLocaleDateString('en-GB', { day:'numeric', month:'short', timeZone:'UTC' });
const accountList = p => p.accounts.map(name => ({ name, cid:(p.camps.find(c => c.account === name) || {}).cid || '' }));
function findAccount(p, typed) { const l = accountList(p), t = String(typed || '').trim().toLowerCase(), d = digits(t); return l.length === 1 && !t ? l[0] : l.find(a => (d.length > 3 && digits(a.cid) === d) || (t && a.name.toLowerCase() === t)) || null; }

// ---------- 1. The numbers ----------
function quickReport(port, account, days, words, pid) {
  const p = port.p.daily ? readPortfolio(port.text, 3, days) : port.p, a = advisePortfolio(p, port.opt).accounts.find(x => x.account === account.name), now = totals(a.rows, 'now'), was = a.was ? totals(a.rows, 'prev') : null;
  const u = words.trim() ? understand(words) : null, options = u ? u.list.slice(0, 4) : [], problem = pid ? BY_ID[pid] : options[0] || null, named = a.rows.filter(r => r.c.name.length > 3 && words.toLowerCase().includes(r.c.name.toLowerCase()));
  const order = { fix:0, grow:1, watch:2, wait:3, ok:4 }, worth = r => r.hidden ? 1e12 : r.acts.reduce((s, x) => s + x.amount, 0), sorted = [...a.rows].sort((x, y) => order[x.level] - order[y.level] || worth(y) - worth(x)), top = sorted.filter(r => order[r.level] < 3).slice(0, 3);
  return { p, a, now, was, focus:named.length === 1 ? named[0] : sorted.find(r => r.hidden && r.c.now.clicks) || null, words:words.trim(), options, problem, rows:sorted, top, account, answer:problem ? quickAnswer(problem, a, named.length ? named : a.rows, p, named) : null };
}
function totals(rows, w) {
  const t = Object.fromEntries(['cost', 'impr', 'clicks', 'conv', 'value'].map(k => [k, rows.reduce((s, r) => s + (r.c[w] ? r.c[w][k] : 0), 0)])), d = (a, b) => b ? a / b : 0;
  return { ...t, cpa:d(t.cost, t.conv), cpc:d(t.cost, t.clicks), rate:d(t.conv, t.clicks), ctr:d(t.clicks, t.impr), roas:d(t.value, t.cost) };
}
const byChance = (a, b) => Math.abs(a - b) < 2 * Math.sqrt(a + b); // a difference this small between two counts is often luck

// ---------- 2. The answer to the problem the customer wrote ----------
const ASKS = { conv:['conv_drop', 'lead_few', 'click_no_sale', 'fluct', 'not_recording'], cost:['cost', 'cpc_high', 'overspend'], budget:['budget_early', 'underspend'], show:['no_show', 'position'], ctr:['ctr'] };
const ASK_KIND = { pmax_low:'pmax', shop_low:'shopping', app_low:'app', video_low:'video', dgen_low:'dgen', display_bad:'display' };
function quickAnswer(problem, a, rows, p, named) {
  const now = totals(rows, 'now'), was = a.was ? totals(rows, 'prev') : null, where = named.length ? `In ${named.map(r => r.c.name).join(' and ')}, ` : '', cap = s => s[0].toUpperCase() + s.slice(1), say = (...lines) => ({ lines:lines.filter(Boolean).map((x, i) => i ? x : cap(where + x)), checks:[] }), kind = ASK_KIND[problem.id], is = k => ASKS[k].includes(problem.id), P1 = x => (100 * x).toFixed(1) + '%', tag = rows.find(r => r.hidden);
  const broken = tag && `${tag.c.name} stopped recording conversions${tag.c.quiet ? ` on ${shortDay(tag.c.quiet.from)}` : ''} while its clicks went on. Check the tag first, because real sales may be higher than this report shows.`;
  if (kind) { const l = rows.filter(r => r.kind === kind); return l.length ? say(`there ${l.length > 1 ? `are ${l.length} ${KINDS[kind]} campaigns` : `is one ${KINDS[kind]} campaign`}. ${l.map(r => `${r.c.name}: ${r.top.why}`).join(' ')}`) : say(`there is no ${KINDS[kind]} campaign in this account.`); }
  if (is('conv')) {
    if (!was) return say(`there are ${int(now.conv)} conversions from ${int(now.clicks)} clicks. The data has no earlier period, so I cannot say if this is a fall.`, broken);
    const diff = now.conv - was.conv, moved = rows.filter(r => r.c.prev).map(r => ({ r, d:r.c.now.conv - r.c.prev.conv })).sort((x, y) => diff < 0 ? x.d - y.d : y.d - x.d)[0], text = `conversions went from ${int(was.conv)} to ${int(now.conv)} (${change(now.conv, was.conv)}).`;
    if (byChance(now.conv, was.conv)) return say(`${text} A change this small is often luck.`, broken, !broken && moved && moved.d < 0 && `The largest fall is in ${moved.r.c.name}, from ${int(moved.r.c.prev.conv)} to ${int(moved.r.c.now.conv)}.`);
    if (diff > 0) return say(`${text} So they did not fall in this period.`, broken);
    const c = Math.log((now.clicks || 1) / (was.clicks || 1)), r = Math.log((now.rate || 1e-6) / (was.rate || 1e-6));
    return say(text, c < r ? `The main reason is fewer clicks: ${int(was.clicks)} before, ${int(now.clicks)} now.` : `The main reason is that fewer visitors convert: ${P1(was.rate)} before, ${P1(now.rate)} now.${Math.abs(c) < .05 ? ' Clicks stayed about the same.' : ''}`, broken || (moved && `The largest part comes from ${moved.r.c.name}, from ${int(moved.r.c.prev.conv)} to ${int(moved.r.c.now.conv)}.`));
  }
  if (is('cost')) {
    const dear = rows.filter(r => r.acts.some(x => x.kind === 'save')).sort((x, y) => y.acts.find(k => k.kind === 'save').amount - x.acts.find(k => k.kind === 'save').amount), m = a.money, dearText = dear.length ? `The most expensive for what it brings is ${dear[0].c.name}. ${dear[0].acts.find(x => x.kind === 'save').why}` : 'No campaign is clearly too expensive compared with the others.';
    if (!was || !was.conv || !now.conv) return say(`the average click costs ${m(now.cpc)}${now.conv ? ` and one conversion ${m(now.cpa)}` : ''}.`, dearText, broken);
    const c = Math.log(now.cpc / was.cpc), r = Math.log(was.rate / now.rate), up = now.cpa > 1.05 * was.cpa;
    return say(`one conversion cost ${m(was.cpa)} before and ${m(now.cpa)} now. One click cost ${m(was.cpc)} before and ${m(now.cpc)} now.`, up ? c > r ? 'The main reason is the price of a click.' : 'The main reason is that fewer clicks become conversions.' : 'The cost of a conversion did not go up.', broken || dearText);
  }
  if (is('budget')) { const l = rows.filter(r => r.lb >= .1).sort((x, y) => y.lb - x.lb); return l.length ? say(`the budget ends too early in ${l.length} ${l.length > 1 ? 'campaigns' : 'campaign'}.`, ...l.map(r => `${r.c.name} misses ${pct(r.lb)} of its chances. ${r.acts.some(x => x.kind === 'gain') ? `It gives ${r.result}, so more budget is worth it.` : `It gives only ${r.result}, so do not add budget yet.`}`)) : say('no campaign loses 10% or more of its chances because of the budget. This is known only for Search and Shopping.'); }
  if (is('show')) { const l = rows.filter(r => r.lr >= .15).sort((x, y) => y.lr - x.lr).slice(0, 3); return say(`the ads had ${int(now.impr)} impressions${was ? `, and ${int(was.impr)} in the period before (${change(now.impr, was.impr)})` : ''}.`, l.length ? `Other ads rank higher most often in ${l.map(r => `${r.c.name} (${pct(r.lr)} of its chances)`).join(', ')}.` : 'No campaign loses many chances to other ads.'); }
  if (is('ctr')) { const l = rows.filter(r => r.acts.some(x => /Refresh the ads/.test(x.what))); return say(`${P1(now.ctr)} of people who see an ad click it${was ? `. Before it was ${P1(was.ctr)}` : ''}.`, l.length ? l.map(r => `The fall is in ${r.c.name}. ${r.acts.find(x => /Refresh the ads/.test(x.what)).why}`).join(' ') : 'No campaign has a clear fall.'); }
  return { lines:['The campaign numbers cannot show this problem, so please check it in the account.'], checks:problem.causes ? problem.causes.slice(0, 3).map(c => `${c[1]} Look here: ${c[2]}.`) : ['Compare the conversions in Google Ads with your real orders or leads of the same days. Look here: Goals > Conversions > Summary.'] };
}

// ---------- 3. The page ----------
const QUICK = () => S.quick = S.quick || { id:'', days:28, words:'', made:false, error:'' }, accKey = a => a.cid || a.name;
const SAMPLE_ASK = { '000-000-0001':'sales fell', '000-000-0002':'budget khatam ho jata hai', '000-000-0003':'sales kam ho gayi', '000-000-0004':'few people click my ads' };
const PROBLEMS = ['Sales fell', 'Cost per conversion is too high', 'Budget ends too early', 'Ads do not show', 'Few people click my ads'];
function runQuick(o) {
  const q = Object.assign(QUICK(), { pid:null }, o); if (!S.port) return set({ quick:{ ...q, made:false, error:'' } }); const acc = findAccount(S.port.p, q.id);
  if (!acc) return set({ quick:{ ...q, made:false, error:q.id.trim() ? `${q.id.trim()} is not in this data. Upload the report of that account.` : 'Choose an account first.' } });
  q.id = accKey(acc); set({ adding:false, quick:{ ...q, made:true, error:'' }, msg:[] }); scrollTo(0, 0);
}
// Steps 2 and 3: the account, the dates and the problem
function quickForm(g, q) {
  const p = S.port.p, now = advisePortfolio(p, S.port.opt).accounts, list = accountList(p), one = list.length === 1, chosen = findAccount(p, q.id), change = o => set({ quick:{ ...q, error:'', ...o } });
  const cards = list.map((a, i) => el('button', 'acct', [el('b', '', a.name || 'Your account'), el('span', '', [a.cid, isSample() ? SAMPLE_ABOUT[a.cid] : ''].filter(Boolean).join('. ')), el('small', '', `${many(now[i].rows.length, 'campaign')}, ${now[i].money(now[i].cost)} spent, ${many(Math.round(now[i].conv), 'conversion')}`)], { type:'button', 'aria-pressed':!!chosen && chosen.name === a.name, onclick:() => change({ id:accKey(a) }) }));
  const none = el('p', 'no', '', { role:'status', hidden:'' }), find = el('input', '', null, { type:'text', 'aria-label':'Find an account by name or customer ID', placeholder:'Type a name or customer ID', maxlength:80 });
  find.oninput = () => { const t = find.value.trim().toLowerCase(), d = digits(t); let n = 0; list.forEach((a, i) => { const ok = !t || a.name.toLowerCase().includes(t) || (d.length > 0 && !/[a-z]/.test(t) && digits(a.cid).includes(d)); cards[i].hidden = !ok; if (ok) n++; }); none.hidden = n > 0; none.textContent = n ? '' : `${find.value.trim()} is not in this data. A web page cannot read an account from its ID alone, so upload the report of that account first.`; };
  find.onkeydown = e => { const l = list.filter((a, i) => !cards[i].hidden); if (e.key === 'Enter' && l.length === 1) change({ id:accKey(l[0]) }); };
  g.append(el('section', 'card c12', [stepHead(2, one ? 'This is the account in your report' : 'Choose the account'), el('p', 'note', one ? '' : isSample() ? 'All of them are invented. Click one.' : 'Click the account you want to check.'), ...(list.length > 1 ? [el('div', 'findrow', find), none] : []), el('div', 'accts', cards)]));
  const say = el('input', '', null, { type:'text', id:'asked', 'aria-label':'What is the problem?', placeholder:'Or write it in your own words, English or Hinglish', value:q.words, maxlength:300 }), run = () => runQuick({ words:say.value }); say.oninput = () => q.words = say.value; say.onkeydown = e => { if (e.key === 'Enter') run(); };
  const tryIt = chosen && isSample() ? SAMPLE_ASK[chosen.cid] : '';
  g.append(el('section', 'card c12', [stepHead(3, 'Say the problem', 'Optional', 'open'), el('p', 'note', 'Leave it empty to check the whole account.'), el('div', 'chips', [...PROBLEMS, ...(tryIt && !PROBLEMS.some(x => x.toLowerCase() === tryIt) ? [tryIt] : [])].map(x => el('button', '', x, { type:'button', 'aria-pressed':q.words === x, onclick:() => change({ words:q.words === x ? '' : x }) }))), el('div', 'findrow wide', say),
    ...(p.daily ? [el('h3', 'part', 'Which dates?'), el('div', 'chips', [7, 14, 28].map(n => el('button', '', `Last ${n} days`, { type:'button', 'aria-pressed':q.days === n, onclick:() => change({ days:n }) })))] : []), ...(q.error ? [el('p', 'no', q.error, { role:'alert' })] : []), el('div', 'actions', [button(chosen ? `Show the result for ${chosen.name || 'your account'}` : 'Show the result', run, 'btn go big')])]));
}
// On the result: the same choices in one line
function quickAgain(q, acc) {
  const pick = (label, list, v, f) => { const s = el('select', '', list.map(([k, t]) => new Option(t, k)), { 'aria-label':label }); s.value = v; s.onchange = () => f(s.value); return el('label', '', [label, s]); }, say = el('input', '', null, { type:'text', 'aria-label':'Problem', placeholder:'The whole account', value:q.words, maxlength:300 }), run = () => runQuick({ words:say.value }); say.onkeydown = e => { if (e.key === 'Enter') run(); };
  return el('section', 'card c12 noprint again', el('div', 'askrow', [pick('Account', accountList(S.port.p).map(a => [accKey(a), a.name || 'Your account']), accKey(acc), id => runQuick({ id, words:isSample() && q.words === SAMPLE_ASK[accKey(acc)] ? SAMPLE_ASK[id] : say.value })), ...(S.port.p.daily ? [pick('Dates', [7, 14, 28].map(n => [String(n), `Last ${n} days`]), String(q.days), d => runQuick({ days:+d, words:say.value }))] : []), el('label', 'wide', ['Problem', say]), button('Answer this problem', run)]));
}
function quickPage(main) {
  const q = QUICK(), g = el('div', 'grid'); main.append(g);
  if (noData()) { g.append(stepper(1)); return startScreen(g, { title:'What is wrong in this Google Ads account?', text:'Upload one report. You get the cause, what to change first, a PDF and a reply to send.', next:'Next: choose the account' }); }
  const acc = findAccount(S.port.p, q.id); if (q.made && !acc) q.made = false;
  g.append(stepper(q.made ? 4 : acc ? 3 : 2), dataBar());
  if (!q.made) { if ((S.msg || []).length) g.append(el('div', 'c12', messages())); return quickForm(g, q); }
  const R = quickReport(S.port, acc, q.days, q.words, q.pid), text = replyText(R);
  g.append(quickAgain(q, acc));
  g.append(el('div', 'c8', quickPaper(R)), el('div', 'c4 side noprint', [
    el('section', 'card', [el('h2', '', 'Save it or send it'), el('div', 'actions', [button('Save as PDF', () => printAs(`${acc.name} ${acc.cid} report`), 'btn go'), copyButton(text, 'Copy the reply')]), el('p', 'part note', 'Reply to the customer. Read it before you send it.'), el('div', 'msg', text)]),
    ...(R.words ? [el('section', 'card', [el('h2', '', R.problem ? `I read the problem as: ${R.problem.name}` : 'I did not understand the problem'), el('p', 'note', R.problem ? R.options.length > 1 ? 'Not right? Choose another one.' : '' : 'The report shows the whole account. Try other words.'), el('div', 'chips', R.options.filter(x => x !== R.problem).map(x => button(x.name, () => set({ quick:{ ...q, pid:x.id } }), ''))), ...(R.problem ? [button('Go deeper with questions', () => { S.page = 0; startProblem(R.problem.id, R.words); }, 'link')] : [])])] : []),
    el('section', 'card', [el('h2', '', 'See more detail'), el('p', 'note', 'Every campaign with its steps, filters and Excel.'), el('div', 'actions', [button('See all campaigns', () => { S.view = { account:acc.name, level:'', kind:'' }; go(1); }), ...(S.port.p.daily ? [button('Open the detailed check', () => openDetail(acc.name))] : [])])])]));
}
// What the optional reports add
function quickExtra(R) {
  const e = extraOf(R.account.name), m = R.a.money, kids = []; if (!e.terms && !e.changes && !e.channels) return kids; const part = (t, ...k) => el('section', '', [el('h2', '', t), ...k]);
  if (e.terms) { let l = null, line = ''; if (S.port.p.daily) try { const d = detailOf(R.account.name), h = runHealth(d.files, d.opt).h; if (h) { const x = h.list.find(x => x.id === 'searches'); line = x ? x.found : ''; l = h.paste.slice(0, 5).map(x => [x.text, x.campaign, m(x.cost)]); } } catch (err) { l = null; }
    if (!l) { l = e.terms.filter(t => !t.conv && t.clicks >= 30).sort((a, b) => b.cost - a.cost).slice(0, 5).map(t => [t.term, t.campaign, m(t.cost)]); line = l.length ? 'These searches had 30 or more clicks and no conversion.' : 'No search had 30 or more clicks without a conversion.'; }
    kids.push(part('Searches to stop', el('p', '', line), ...(l.length ? [grid2(['Add as negative keyword', 'Campaign', 'Cost'], l)] : []))); }
  if (e.changes) { const l = e.changes.filter(c => !R.p.daily || (c.day <= R.p.to && c.day >= addDays(R.p.from, -7))), f = R.focus && l.filter(c => c.campaign === R.focus.c.name), show = (f && f.length ? f : l).slice(0, 5); kids.push(part('Changes made in the account', show.length ? grid2(['Day', 'Campaign', 'Change'], show.map(c => [shortDay(c.day), c.campaign || 'Account', c.text])) : el('p', '', 'No change in these dates.'))); }
  if (e.channels) { const t = e.channels.reduce((s, c) => [s[0] + c.cost, s[1] + c.conv], [0, 0]); kids.push(part('Where Performance Max spends', grid2(['Channel', 'Share of cost', 'Share of conversions'], e.channels.slice(0, 6).map(c => [c.name, pct(t[0] ? c.cost / t[0] : 0), pct(t[1] ? c.conv / t[1] : 0)])))); }
  return kids;
}

// ---------- 4. The report on paper ----------
function quickHead(R) {
  const { now, was, top } = R, start = top[0] ? `Start with ${top[0].c.name}: ${top[0].top.what[0].toLowerCase()}${top[0].top.what.slice(1)}.` : 'No campaign needs an urgent change.';
  if (top[0] && top[0].hidden && top[0].c.quiet) return [`${top[0].c.name} stopped recording conversions on ${shortDay(top[0].c.quiet.from)}`, 'Repair the tracking before anything else. The clicks went on, so the sales may still be there.'];
  return [!was ? `${int(now.conv)} conversions in ${R.p.days} days` : byChance(now.conv, was.conv) ? 'Conversions are about the same as before' : `Conversions ${now.conv > was.conv ? 'rose' : 'fell'} by ${Math.abs(Math.round(100 * (now.conv / was.conv - 1)))}%`, start];
}
function quickPaper(R) {
  const { p, a, now, was, account, answer } = R, m = a.money, [h, start] = quickHead(R), part = (t, ...k) => el('section', '', [el('h2', '', t), ...k]), calm = !was || byChance(now.conv, was.conv), tone = (x, y, up) => calm || !y || Math.abs(x / y - 1) < .05 ? '' : (x > y) === up ? 'good' : 'bad';
  const num = (t, v, x, y, f, up) => el('div', up == null ? '' : tone(x, y, up), [el('span', '', t), el('strong', '', v), el('span', '', was && y ? `${change(x, y)}, before ${f(y)}` : 'no earlier period')]), ro = x => x.toFixed(1), pc = x => (100 * x).toFixed(1) + '%';
  const kids = [el('header', '', [el('div', 'dots', [0, 1, 2, 3].map(i => el('i', '', null, { style:`--c:${HUE[i]}` }))), el('p', '', `${account.name || 'Your account'}${account.cid ? `, ${account.cid}` : ''}. ${p.daily ? `${shortDay(p.from)} to ${shortDay(p.to)}${was ? `, compared with the ${p.days} days before` : ''}` : `${p.days} days`}.${S.port.from === 'sample' ? ' Invented data.' : ''}`), el('h1', '', h), el('p', '', start)]),
    el('div', 'vnum qnum', [num('Cost', m(now.cost), now.cost, was && was.cost, m), num('Conversions', int(now.conv), now.conv, was && was.conv, int, true), num('Cost per conversion', now.conv ? m(now.cpa) : 'None', now.cpa, was && was.cpa, m, false), now.value ? num('Return on ad spend', ro(now.roas), now.roas, was && was.roas, ro, true) : num('Clicks that convert', pc(now.rate), now.rate, was && was.rate, pc, true)])];
  if (answer) kids.push(part('Your question', el('p', 'asked', `“${R.words}”`), ...answer.lines.map(t => el('p', '', t)), ...(answer.checks.length ? [el('ol', '', answer.checks.map(t => el('li', '', t)))] : [])));
  if (p.daily) { const box = el('div', 'keep'); box.append(quickChart(R)); kids.push(part(`Conversions by day${R.focus ? `: ${R.focus.c.name}` : ''}`, box)); }
  kids.push(part(R.top.length ? 'What to change first' : 'What to change', ...(R.top.length ? [el('ol', 'todo', R.top.map((r, i) => { const x = amountOf(r), w = r.hidden ? null : gainOf(r) || x; return el('li', 'keep', [el('span', 'num', String(i + 1)), el('div', '', [el('b', '', `${r.c.name}: ${r.top.what}`), el('p', '', [r.top.why, ...(w ? [' ', el('b', '', `${w[1][0].toUpperCase()}${w[1].slice(1)}.`)] : [])]), el('p', 'how', r.top.steps[0] ? `First step: ${r.top.steps[0]}` : ''), ...(r.top.avoid ? [el('p', 'how', r.top.avoid)] : [])])]); }))] : [el('p', '', 'Nothing. All campaigns are close to the goal.')])));
  kids.push(part('All campaigns', table([['Campaign', r => el('div', '', [el('b', '', r.c.name), el('small', '', KINDS[r.kind])])], ['Cost', r => m(r.c.now.cost), 1], ['Conversions', r => int(r.c.now.conv) + (r.c.prev ? ` (${int(r.c.prev.conv)})` : ''), 1], ['Result', r => r.result], ['Decision', r => lv(r.level)]], R.rows), el('p', 'cap', `${was ? 'In brackets: the period before. ' : ''}The goal is ${a.goalText}.`)));
  kids.push(...quickExtra(R)); const ex = extraOf(account.name);
  kids.push(part('What this report does not know', el('p', '', `It does not see ${[!ex.terms && 'the search terms', !ex.changes && 'the changes made in the account', 'the website'].filter(Boolean).join(', ')} and the real orders.${p.daily ? ' The last 3 days are left out, because conversions still arrive late.' : ''} The advice follows fixed rules, so check it before you change a campaign.`)));
  return el('article', 'paper plan quick', kids);
}
function quickChart(R) {
  const { p, a } = R, rows = R.focus ? [R.focus] : a.rows, at = d => rows.reduce((s, r) => s + ((r.c.byDay[d] || [0])[0]), 0), N = p.days, now = Array.from({ length:N }, (_, i) => at(addDays(p.from, i))), was = R.was ? Array.from({ length:N }, (_, i) => at(addDays(p.from, i - N))) : null;
  const W = innerWidth < 560 ? 400 : 720, H = 190, l = 34, r = 62, t = 10, b = 24, hi = Math.max(4, ...now, ...(was || [])) * 1.08, X = i => l + i * (W - l - r) / Math.max(1, N - 1), Y = v => t + (hi - v) * (H - t - b) / hi, step = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000].find(s => hi / s <= 5) || Math.ceil(hi / 5), s = sv('svg', { viewBox:`0 0 ${W} ${H}`, role:'img', 'aria-label':`Conversions by day from ${shortDay(p.from)} to ${shortDay(p.to)}` });
  for (let v = 0; v <= hi; v += step) s.append(sv('line', { x1:l, x2:W - r, y1:Y(v), y2:Y(v), stroke:'#f0eadb' }), sv('text', { x:l - 7, y:Y(v) + 4, 'text-anchor':'end' }, v));
  const line = (v, c, w) => sv('polyline', { points:v.map((y, i) => `${X(i)},${Y(y)}`).join(' '), fill:'none', stroke:c, 'stroke-width':w, 'stroke-linejoin':'round', 'stroke-linecap':'round' });
  let y1 = Y(now[N - 1]) + 4, y0 = was ? Y(was[N - 1]) + 4 : 0; if (was && Math.abs(y1 - y0) < 15) { if (y1 <= y0) y0 = y1 + 15; else y0 = y1 - 15; }
  if (was) s.append(line(was, '#c9c3b4', 2), sv('text', { x:W - r + 9, y:y0 }, 'Before')); s.append(line(now, '#1a73e8', 2.5), sv('circle', { cx:X(N - 1), cy:Y(now[N - 1]), r:4, fill:'#1a73e8' }), sv('text', { x:W - r + 9, y:y1, class:'v' }, 'Now'));
  [0, Math.floor((N - 1) / 2), N - 1].forEach(i => s.append(sv('text', { x:X(i), y:H - 5, 'text-anchor':'middle' }, shortDay(addDays(p.from, i)))));
  const w = (W - l - r) / Math.max(1, N - 1); now.forEach((v, i) => { const h = sv('rect', { x:X(i) - w / 2, y:t, width:w, height:H - t - b, fill:'transparent' }); h.addEventListener('pointermove', e => showTip(e, shortDay(addDays(p.from, i)), [`${int(v)} conversions`, ...(was ? [`${int(was[i])} on ${shortDay(addDays(p.from, i - N))}`] : [])])); h.addEventListener('pointerleave', hideTip); s.append(h); });
  return s;
}
function replyText(R) {
  const { p, account, answer, top } = R, [h] = quickHead(R), tag = top.find(r => r.hidden);
  return [`Subject: Your Google Ads account ${account.cid || account.name}`, '', 'Hello,', '', `Thank you for your message. I checked your account${p.daily ? ` for ${shortDay(p.from)} to ${shortDay(p.to)}` : ''}.`, '', 'What I found:', ...(answer && answer.lines.length ? answer.lines : [h + '.']).map(t => '- ' + t), ...(answer && answer.checks.length ? ['', 'Please check:', ...answer.checks.map(t => '- ' + t)] : []),
    ...(top.length ? ['', 'What I suggest, in this order:', ...top.map((r, i) => `${i + 1}. ${r.c.name}: ${r.top.what}. ${r.top.why}`)] : ['', 'I suggest no change for now.']), '', tag ? 'Could you send me your real number of orders or leads for these days? Then we know if sales really stopped, or only the counting.' : 'Please change one thing at a time. I would like to look at the numbers again with you in one week.', '', 'Kind regards,', '[your name]'].join('\n');
}
