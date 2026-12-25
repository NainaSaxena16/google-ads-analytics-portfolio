// "PDF reports": every account's report in one place, as one PDF or one at a time. And "More tools": the doors to the other pages.

const HELP = { track:['Fix conversion tracking', 'https://support.google.com/google-ads/answer/12674892'], budget:['Limited by budget', 'https://support.google.com/google-ads/answer/6385220'], terms:['The search terms report', 'https://support.google.com/google-ads/answer/2472708'] };
// Only advice that has a matching page in Google Ads Help gets a link
const helpFor = a => /conversion tracking/i.test(a.what) ? HELP.track : a.kind === 'gain' || /add budget/i.test(a.what) ? HELP.budget : a.steps.some(s => /search terms/i.test(s)) ? HELP.terms : null;
const helpLink = a => { const h = helpFor(a); return h ? [el('p', 'note', ['Read more in Google Ads Help: ', el('a', '', h[0], { href:h[1], target:'_blank', rel:'noopener' })])] : []; };

function pdfPage(main) {
  const g = el('div', 'grid'); main.append(g); if (noData()) return startScreen(g, { title:'Make the PDF of every account in one place', text:'Upload one report. Choose the accounts and save them as one PDF, or one by one.', next:'Choose the accounts' });
  const list = accountList(S.port.p), all = portfolio().accounts, o = S.pdf = S.pdf || { off:{}, full:false }, on = all.filter(a => !o.off[a.account]), flip = k => { o.off[k] = !o.off[k]; set({}); };
  g.append(dataBar(), el('div', 'bar c12 noprint', [el('div', '', [el('h1', '', 'PDF reports'), el('span', 'note', 'Below you see exactly what the PDF will show.')]), el('div', 'actions', [on.length ? button(on.length > 1 ? `Save ${on.length} accounts as one PDF` : 'Save as PDF', () => printAs(on.length > 1 ? `${on.length} accounts report` : `${nameOf(on[0])} report`), 'btn go') : el('span', 'note', 'Choose at least one account.')])]));
  const chip = (t, v) => el('button', '', t, { type:'button', 'aria-pressed':o.full === v, onclick:() => { o.full = v; set({}); } });
  g.append(el('section', 'card c12 noprint', [
    ...(all.length > 1 ? [stepHead(1, 'Choose the accounts'), el('p', 'note', 'Blue accounts are in the PDF. Click one to leave it out.'), el('div', 'accts', all.map(a => el('button', 'acct', [el('b', '', nameOf(a)), el('span', '', `${many(a.rows.length, 'campaign')}, ${a.count('fix')} to fix, ${a.count('grow')} to grow`)], { type:'button', 'aria-pressed':!o.off[a.account], onclick:() => flip(a.account) })))] : []),
    el('div', 'part', stepHead(all.length > 1 ? 2 : 1, 'Choose how much detail')), el('div', 'chips', [chip('Short: numbers, chart and the first 3 changes', false), chip('Full: every campaign with the reason', true)])]));
  on.forEach(a => {
    const paper = o.full ? portPaper([a], nameOf(a)) : quickPaper(quickReport(S.port, list.find(x => x.name === a.account), 28, '')), box = el('div', 'c12 sheet', [...(on.length > 1 ? [el('div', 'bar noprint sheetbar', [el('b', '', nameOf(a)), button('Save only this one', () => { const rest = [...main.querySelectorAll('.sheet')].filter(x => x !== box); rest.forEach(x => x.classList.add('noprint')); box.classList.add('only'); printAs(`${nameOf(a)} report`); rest.forEach(x => x.classList.remove('noprint')); box.classList.remove('only'); })])] : []), paper]); g.append(box);
  });
}

function morePage(main) {
  const g = el('div', 'grid'); main.append(g); g.append(el('h1', 'c12', 'More tools'));
  g.append(...[[6, 'Answer one customer', 'Choose an account and say the problem. You get the cause, a short report and a reply to send.', 'Open'], [0, 'Find my problem', 'No report needed. Type the problem in English, Hindi or Hinglish and answer a few questions.', 'Open'], [2, 'Check one product', 'Search, Performance Max, Shopping, Demand Gen, Video, App or Display, with a setup checklist.', 'Open'], [3, 'Compare an experiment', 'Did B really win, or was it luck? And what to do now.', 'Open']].map(([p, t, s, b], i) => el('section', 'card c6 door', [el('h2', '', t), el('p', 'note', s), button(b, () => { set({ grid:null, msg:[], adding:false }); go(p); }, 'btn go')], { style:`--h:${HUE[i]}` })));
}
