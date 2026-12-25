// The start of every page: upload reports step by step, or open the sample data. Nothing is loaded before someone clicks.

// ---------- which data is open ----------
const SAMPLE_ABOUT = { '000-000-0001':'Sells clothes online', '000-000-0002':'Gives courses, and wants leads', '000-000-0003':'Sells sofas, beds and chairs', '000-000-0004':'Wants installs and food orders' };
const SAMPLE_OPT = { account:'Sample fashion shop', brand:'sampleshop', lag:3, disapproved:'no', orders:'', source:'ok', auction:'ok', insights:'', brandList:'' };
const isSample = () => !!S.port && S.port.from === 'sample', mine = () => !!S.port && S.port.from === 'user', noData = () => !S.port || S.adding;
const many = (n, one, more) => `${int(n)} ${n === 1 ? one : more || one + 's'}`;
function useSample() { openMcc(); set({ adding:false, setupOnly:false, grid:null, msg:[] }); scrollTo(0, 0); }
function clearData() { set({ port:null, extra:null, files:null, from:'', quick:null, adding:false, setupOnly:false, grid:null, msg:[], product:'' }); scrollTo(0, 0); }
const addMore = () => { set({ adding:true, msg:[] }); scrollTo(0, 0); };
// Search terms, changes and the other reports that belong to one account
function extraOf(name) {
  if (isSample()) { if (name !== SAMPLE_OPT.account) return {}; S.sampleExtra = S.sampleExtra || load(SAMPLE); const { campaigns, ...rest } = S.sampleExtra; return rest; }
  const all = S.extra || {}; if (!S.port || S.port.p.accounts.length < 2) return all;
  const own = c => { const l = S.port.p.camps.filter(x => x.name === c); return l.length === 1 && l[0].account === name; }, out = {}; // a campaign name that two accounts use says nothing
  ['terms', 'changes'].forEach(k => { if (all[k]) { const l = all[k].filter(x => own(x.campaign)); if (l.length) out[k] = l; } }); return out;
}
function dataBar() {
  const p = S.port.p, n = `${many(p.camps.length, 'campaign')} in ${many(p.accounts.length, 'account')}`;
  return el('div', `databar c12 noprint${isSample() ? ' sample' : ''}`, [el('div', '', isSample() ? [el('b', '', 'This is sample data. '), `${n}, all invented. They belong to no real company.`] : [el('b', '', 'This is your data. '), `${S.port.name ? S.port.name + ': ' : ''}${n}.`]),
    el('div', 'actions', [button(isSample() ? 'Upload my own report' : 'Add another report', addMore), button('Remove this data', clearData)])]);
}
const dataState = () => !S.port ? 'No data yet' : isSample() ? 'Sample data is open' : 'Your data is open';

// ---------- the upload steps ----------
const EXTRA = [['terms', 'Upload the search terms report', 'Shows which searches cost money and bring nothing.'], ['changes', 'Upload the change history', 'Shows who changed what before the numbers moved.'], ['channels', 'Upload the channel performance report', 'Shows where Performance Max spends the money.'], ['adGroups', 'Upload the ad group report', 'Finds the weak ad group. It is used in the detailed check.'], ['assetGroups', 'Upload the asset group report', 'Finds the weak part of Performance Max. It is used in the detailed check.']];
const sampleFile = (text, name, label = 'Download a sample file') => button(label, () => save(new Blob([text], { type:'text/csv' }), name), 'link');
function pickFile(label, accept, take, cls = 'btn') { const i = el('input', '', null, { type:'file', accept, hidden:'', tabindex:-1, 'aria-label':label }); i.onchange = () => take([...i.files]); return el('span', '', [button(label, () => i.click(), cls), i]); }
const stepHead = (n, title, tag, cls) => el('div', 'stephead', [...(n ? [el('i', '', String(n))] : []), el('h2', '', title), ...(tag ? [el('span', `st ${cls || ''}`, tag)] : [])]);
function sampleCard(title, text, list, label, use, more) {
  return el('section', 'card c4 samplecard', [el('span', 'st', 'No file at hand?'), el('h2', '', title), el('p', '', text), el('ul', '', list.map(([a, b]) => el('li', '', [el('b', '', a), b]))), button(label, use, 'btn go wide'), ...(more ? [el('p', 'note', more)] : [])]);
}
function pasteSheet() {
  const box = el('textarea', '', null, { 'aria-label':'Paste the Sheet here', placeholder:'Paste the copied Sheet here', rows:4 }), read = () => { try { const p = usePort(box.value, 'Pasted Sheet'); set({ adding:true, msg:[[true, `I read ${many(p.camps.length, 'campaign')} in ${many(p.accounts.length, 'account')}.`]] }); scrollTo(0, 0); } catch (e) { set({ msg:[[false, e.message]] }); scrollTo(0, 0); } };
  const step = (n, t, ...k) => el('li', '', [el('i', '', String(n)), el('div', '', [el('b', '', t), ...k])]);
  return el('ol', 'steps3', [
    step(1, 'Copy the script', el('p', '', 'It only reads. It collects 70 days of campaign numbers.'), copyButton(DATA.script, 'Copy the script')),
    step(2, 'Run it in Google Ads', el('p', '', 'Tools > Bulk actions > Scripts > plus button. Paste it, authorise it and choose Preview. The log shows a link to a new Google Sheet.')),
    step(3, 'Paste the Sheet here', el('p', '', 'Open the Sheet, select all, copy and paste.'), box, el('div', 'actions', [button('Read the numbers', read, 'btn go')]))]);
}
// o: title, text, next (the words on the button that goes on)
function startScreen(g, o) {
  const csv = '.csv,.tsv,.txt', take = l => takeFiles(l, 'port'), way = (k, t, ...kids) => { const d = el('details', 'way', [el('summary', '', t), ...kids]); d.open = S.way === k; d.ontoggle = () => { if (d.open) S.way = k; else if (S.way === k) S.way = ''; }; return d; };
  g.append(el('section', 'hero c12', [el('div', 'dots', [0, 1, 2, 3].map(i => el('i', '', null, { style:`--c:${HUE[i]}` }))), el('h1', '', o.title), el('p', '', o.text)]));
  if (S.grid) return g.append(gridEditor(S.grid, fromGrid));
  if (S.port) g.append(el('div', 'ready c12', [el('div', '', [el('b', '', mine() ? 'Your campaign report is ready. ' : 'The sample data is open. '), mine() ? `${many(S.port.p.camps.length, 'campaign')} in ${many(S.port.p.accounts.length, 'account')}. You can add more reports, or go on.` : 'If you upload your own report, it takes the place of the sample.']), button(o.next, () => { set({ adding:false, msg:[] }); scrollTo(0, 0); }, 'btn go')], { role:'status' }));
  const left = el('section', 'card c8', [stepHead(1, 'Upload the campaign report', mine() ? 'Added' : 'Needed', mine() ? 'ok' : 'fix'), el('p', 'note', 'This is the only report you must have. It shows cost, clicks and conversions of each campaign.'), ...messages(),
    el('div', 'ways', [dropBox('Upload the campaign report here', 'CSV file. Drop it, or click to choose.', csv + ',image/*', take), el('div', '', [el('h3', '', 'How to download it from Google Ads'), el('ol', '', ['Open Campaigns.', 'Choose the last 70 days.', 'Click Segment > Time > Day.', 'Click Download > .csv.'].map(t => el('li', '', t))), sampleFile(SAMPLE.campaigns, 'sample-campaign-report.csv')])]),
    el('h3', 'part', 'No CSV? Choose another way'),
    way('shot', 'Upload a screenshot of the campaign table', el('p', 'note', 'Campaign, Cost, Clicks and Conversions must be visible. You check the numbers before they are used.'), el('div', 'actions', [pickFile('Upload the screenshot', 'image/*', take, 'btn go'), trySample('port')])),
    way('script', 'Get all accounts at once with a Google Ads script', pasteSheet()),
    way('type', 'Type the numbers', el('p', 'note', 'Good for a few campaigns.'), el('div', 'actions', [button('Open the table', () => { set({ msg:[], grid:{ rows:[0, 1, 2].map(() => ({ name:'', type:'search' })), days:30, where:'port' } }); scrollTo(0, 0); }, 'btn go')])),
    way('cols', 'Which columns should the report have?', el('p', '', 'Needed: Campaign, Cost, Clicks, Conversions. Better with: Day, Impr., Conv. value, Budget, Campaign type, Campaign status, Search lost IS (budget), Search lost IS (rank). For a manager account also add Account and Customer ID. Google Ads must be set to English.'))]);
  g.append(left, sampleCard('Use the sample data', 'Four invented accounts with problems hidden in them. They belong to no real company.', Object.entries(SAMPLE_ABOUT).map(([id, t]) => [SAMPLE_NAME[id], t]), 'Use the sample data', useSample, [sampleFile(sampleMcc(), 'sample-manager-account.csv', 'Download these accounts as a file'), ' to try the upload yourself.']));
  g.append(el('details', 'card c12', [el('summary', '', 'Add more reports (optional)'), el('p', 'note', 'Each one makes the answer more exact. You can also drop all files together in the box above. The tool sees which report each file is.'), el('div', 'ups', EXTRA.map(([k, t, why]) => { const on = !!(S.extra && S.extra[k]);
    return el('div', 'up' + (on ? ' on' : ''), [el('h3', '', t), el('p', '', why), el('small', '', [el('b', '', 'Where: '), REPORTS[k].where]), el('div', 'actions', [pickFile(on ? 'Added. Change the file' : 'Choose the file', csv, take), sampleFile(SAMPLE[k], `sample-${FILE_NAME[k].toLowerCase().replace(/ /g, '-')}.csv`, 'Sample file')])]); }))]));
}
const SAMPLE_NAME = { '000-000-0001':'Sample fashion shop', '000-000-0002':'Sample coaching classes', '000-000-0003':'Sample furniture store', '000-000-0004':'Sample food app' };
// 1 to 4 at the top of the quick report. Steps that are done can be clicked.
function stepper(now) {
  const q = S.quick || {}, go1 = [addMore, () => { set({ adding:false, quick:{ ...q, made:false } }); scrollTo(0, 0); }, () => { set({ adding:false, quick:{ ...q, made:false } }); if ($('asked')) $('asked').scrollIntoView({ block:'center' }); }];
  return el('ol', 'stepper c12 noprint', ['Upload the report', 'Choose the account', 'Say the problem', 'See the result'].map((t, i) => el('li', i + 1 === now ? 'cur' : i + 1 < now ? 'done' : '', i + 1 < now ? button([el('i', '', '\u2713'), t], go1[i], '') : el('span', '', [el('i', '', String(i + 1)), t], i + 1 === now ? { 'aria-current':'step' } : {}))));
}
