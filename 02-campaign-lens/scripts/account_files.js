// The whole-account check: which reports it needs and how they are added. Also small helpers for buttons and downloads.

// ---------- what each report is for ----------
const REPORTS = {
  campaigns:{ answers:'How big is the fall, in which campaign, and which signal moved?', where:'Campaigns. Choose the last 70 days or more, then Segment > Time > Day, then Download > .csv', columns:['Cost', 'Impr.', 'Clicks', 'Conversions', 'Conv. value', 'Search impr. share', 'Search lost IS (budget)', 'Search lost IS (rank)'] },
  changes:{ answers:'Who changed what, just before the fall?', where:'Campaigns > Change history. Choose the same dates, then Download > .csv', columns:['Date & time', 'User', 'Campaign', 'Ad group', 'Changes'] },
  terms:{ answers:'Which searches cost money without results?', where:'Campaigns > Insights and reports > Search terms. Choose the last 28 days, then Download > .csv', columns:['Search term', 'Added/Excluded', 'Campaign', 'Clicks', 'Cost', 'Conversions'] },
  adGroups:{ answers:'Which ad group is behind the fall?', where:'Campaigns > Ad groups. Same dates, Segment > Time > Day, then Download > .csv', columns:['Ad group', 'Campaign', 'Cost', 'Impr.', 'Clicks', 'Conversions'] },
  assetGroups:{ answers:'Inside Performance Max, which asset group changed?', where:'Your Performance Max campaign > Asset groups, table view. Same dates, by day, then Download > .csv', columns:['Asset group', 'Campaign', 'Cost', 'Impr.', 'Clicks', 'Conversions'] },
  channels:{ answers:'Where does Performance Max spend: Search, YouTube, Display?', where:'Campaigns > Channel performance. Choose the last 28 days, then Download on the table', columns:['Channel', 'Cost', 'Clicks', 'Conversions'] }
};
// ---------- files ----------
const SAMPLE = DATA.sample[0];
const load = list => Object.fromEntries(Object.entries(list).map(([k, text]) => [k, READERS[k](text)]));
function openSample() { S.files = load(SAMPLE); S.from = 'sample'; S.opt = { ...SAMPLE_OPT }; S.camp = null; S.messages = []; }
async function addFiles(list) {
  if (!list.length) return; const keep = S.from === 'user' ? { ...S.files } : {}, messages = []; let good = 0;
  for (const f of list) {
    try {
      const text = decodeFile(await f.arrayBuffer()), kind = reportKind(text);
      if (!kind) throw new Error('I do not recognise this report. Check that Google Ads is set to English.');
      if (kind === 'campaigns') { const p = usePort(text, f.name); if (p.accounts.length > 1) return set({ page:1, adding:false, msg:[[true, `${f.name}: ${many(p.camps.length, 'campaign')} in ${many(p.accounts.length, 'account')}. Choose one account, then open its detailed check.`]] }); } keep[kind] = READERS[kind](text); if (kind !== 'campaigns') S.extra = { ...(S.extra || {}), [kind]:keep[kind] }; good++; messages.push([true, `${f.name}: read as ${FILE_NAME[kind].toLowerCase()}`]);
    } catch (e) { messages.push([false, `${f.name}: ${e.message}`]); }
  }
  if (good && S.from !== 'user') { S.opt = { account:'', brand:'', lag:3 }; S.camp = null; }
  if (good) { S.files = keep; S.from = 'user'; if (isSample()) { S.port = null; S.quick = null; } }
  set({ messages });
}
function save(blob, name) { const a = el('a', '', '', { href:URL.createObjectURL(blob), download:name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
const go = (page, at) => { set({ page }); if (at && $(at)) $(at).scrollIntoView({ block:'start' }); else scrollTo(0, 0); };
const button = (text, onclick, cls = 'btn') => el('button', cls, text, { type:'button', onclick });
const setOpt = (k, v) => set({ opt:{ ...S.opt, [k]:v } });
// ---------- add your own files ----------
function filesCard() {
  const mine = S.from === 'user', input = el('input', '', null, { type:'file', multiple:'', accept:'.csv,.tsv,.txt', id:'files' }); input.onchange = () => addFiles([...input.files]);
  const drop = el('label', 'drop', [el('b', '', 'Upload your reports here'), el('span', '', 'Drop several CSV files, or click to choose. The tool sees which report each file is.'), input], { for:'files' });
  drop.ondragover = e => { e.preventDefault(); drop.classList.add('over'); }; drop.ondragleave = () => drop.classList.remove('over'); drop.ondrop = e => { e.preventDefault(); addFiles([...e.dataTransfer.files]); };
  const order = ['campaigns', 'terms', 'adGroups', 'changes', 'channels'], box = el('details', 'card c12 noprint', [el('summary', '', mine ? 'Upload more reports' : 'Upload your own reports'), el('p', 'note', 'Start with the campaign report. Your files stay on this computer.'), drop, ...(S.messages || []).map(m => el('p', m[0] ? 'yes' : 'no', m[1], { role:'status' })),
    el('ol', 'todo', order.map((k, i) => el('li', mine && S.files[k] ? 'ok' : '', [el('span', 'num', mine && S.files[k] ? '✓' : String(i + 1)), el('div', '', [el('h3', '', `Upload the ${FILE_NAME[k].toLowerCase()}`), el('p', '', REPORTS[k].where), el('p', '', ['Columns: ', ...REPORTS[k].columns.map(c => el('code', '', c))])])])))], { id:'step2' });
  box.open = !!S.addOpen || (S.messages || []).some(m => !m[0]); box.ontoggle = () => S.addOpen = box.open; return box;
}