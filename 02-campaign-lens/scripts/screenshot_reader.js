// Reads a screenshot of a Google Ads table inside the browser. The picture is never uploaded.
// Only the reading program (Tesseract, open source) is loaded from the internet, and only when someone adds a picture.
const OCR_URL = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';
let ocrReady = null;
function loadOcr() { return ocrReady = ocrReady || new Promise((ok, bad) => { const s = el('script', '', null, { src:OCR_URL }); s.onload = () => window.Tesseract ? ok(window.Tesseract) : bad(new Error('x')); s.onerror = () => { ocrReady = null; bad(new Error('The picture reader could not load. Check the internet connection, or type the numbers.')); }; document.head.append(s); }); }
async function readPicture(file, say) {
  say('Loading the picture reader…'); const T = await loadOcr(), img = await createImageBitmap(file), k = Math.min(3, Math.max(1, 2400 / img.width)), c = el('canvas'); c.width = img.width * k; c.height = img.height * k;
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, c.width, c.height);
  const { data } = await T.recognize(c, 'eng', { logger:m => m.status === 'recognizing text' && say(`Reading the picture: ${Math.round(100 * m.progress)}%`) });
  const words = (data.words || []).filter(w => w.text.trim() && (w.confidence > 20 || /\d/.test(w.text))).map(w => ({ t:w.text.trim(), c:w.confidence, x0:w.bbox.x0, x1:w.bbox.x1, y0:w.bbox.y0, y1:w.bbox.y1 }));
  return { text:data.text || '', rows:tableFromWords(words) };
}
const HEADS = [['lostBudget', /lost.*budget|budget.*lost/], ['lostRank', /lost.*rank|rank.*lost/], ['cpa', /cost\s*\/\s*c|cost per|cost.*\/.*conv/], ['cpc', /cpc/], ['skip', /value\s*\/\s*c|conv.*value.*\/|roas|rate|ctr|cpm|share|avg|score|optimi/], ['value', /value/], ['conv', /^conv/], ['type', /type/], ['name', /campaign|ad group|experiment|^arm/], ['state', /status/], ['budget', /budget/], ['impr', /^impr/], ['clicks', /clicks/], ['cost', /^cost|^spend/]];
function tableFromWords(words) {
  if (!words.length) return []; const h = words.map(w => w.y1 - w.y0).sort((a, b) => a - b)[words.length >> 1], lines = [];
  words.slice().sort((a, b) => (a.y0 + a.y1) - (b.y0 + b.y1)).forEach(w => { const y = (w.y0 + w.y1) / 2, l = lines.find(l => Math.abs(l.y - y) < .7 * h); if (l) { l.w.push(w); l.y = (l.y * (l.w.length - 1) + y) / l.w.length; } else lines.push({ y, w:[w] }); });
  const score = l => l.w.filter(w => /^(campaign|campaigns|budget|status|clicks|cost|conversions|conv\.?|impr\.?|ctr|cpc|type|arm)$/i.test(w.t)).length; const top = lines.slice().sort((a, b) => score(b) - score(a))[0]; if (!top || score(top) < 2) return [];
  // The titles can use two or three lines. Words that stand close together belong to one title.
  const band = lines.filter(l => Math.abs(l.y - top.y) < 3.4 * h && (l === top || (!l.w.some(w => /\d/.test(w.t)) && l.w.length <= 1.5 * top.w.length))), cols = [];
  band.flatMap(l => l.w).sort((a, b) => a.x0 - b.x0).forEach(w => { const c = cols.find(c => w.x0 < c.x1 + 1.1 * h && w.x1 > c.x0 - 1.1 * h); if (c) { c.x0 = Math.min(c.x0, w.x0); c.x1 = Math.max(c.x1, w.x1); c.w.push(w); } else cols.push({ x0:w.x0, x1:w.x1, w:[w] }); });
  cols.forEach(c => { const t = c.w.sort((a, b) => Math.abs(a.y0 - b.y0) > .7 * h ? a.y0 - b.y0 : a.x0 - b.x0).map(w => w.t).join(' ').toLowerCase(); c.key = (HEADS.find(x => x[1].test(t)) || ['skip'])[0]; });
  const name = cols.find(c => c.key === 'name'); if (!name) return []; const after = cols.filter(c => c.x0 > name.x1).sort((a, b) => a.x0 - b.x0), low = Math.max(...band.map(l => l.y)), out = []; let total = null;
  lines.filter(l => l.y > low + .5 * h).forEach(l => {
    const row = { sure:{} }, put = (k, t, c) => { row[k] = row[k] ? row[k] + ' ' + t : t; row.sure[k] = Math.min(row.sure[k] ?? 100, c ?? 100); };
    l.w.sort((a, b) => a.x0 - b.x0).forEach(w => {
      if (w.x1 < name.x0 - 2 * h) return; const num = /\d/.test(w.t) || /^[-–—]+$/.test(w.t);
      const near = cols.filter(c => c !== name || true).map(c => [c, c === name ? (w.x0 >= name.x0 - 2 * h && (!after.length || w.x0 < Math.max(name.x1, after[0].x0 - 1.5 * h)) && !(num && after.length && Math.abs(w.x1 - after[0].x1) < h) ? 0 : 1e6) : Math.min(Math.abs(w.x1 - c.x1), Math.abs(w.x0 - c.x0), Math.abs((w.x0 + w.x1 - c.x0 - c.x1) / 2))]).sort((a, b) => a[1] - b[1])[0]; if (near && near[1] < 6 * h) put(near[0].key, w.t, w.c);
    });
    const digits = ['cost', 'clicks', 'conv', 'impr', 'budget'].filter(k => /\d/.test(row[k] || '')).length; if (row.name && /^total/i.test(row.name)) total = total || row; else if (row.name && digits) out.push(row);
  });
  const clean = s => { const t = (s || '').replace(/[^0-9.,%<>]/g, '').replace(/,(?=\d\d\d(\D|$))/g, '').replace(/,(?=\d\d,)/g, '').replace(/,/g, '').replace(/\.$/, ''); return /\d/.test(t) ? t : ''; };
  const rows = out.map(r => ({ name:r.name.replace(/^[^\p{L}\p{N}]+|[|]/gu, '').trim(), type:kindOf(r.type, r.name), state:r.state || '', ...Object.fromEntries(['budget', 'cost', 'impr', 'clicks', 'conv', 'value', 'lostBudget', 'lostRank', 'cpa', 'cpc'].map(k => [k, clean(r[k])])), unsure:Object.keys(r.sure).filter(k => r.sure[k] < 60) })).filter(r => r.name);
  return fixCurrency(rows, total && clean(total.cost));
}
// A currency sign such as the rupee sign can be read as a digit: 16,560 becomes 316,560.
// The cost is checked against cost per conversion, cost per click or the total row, with and without the first digit.
function fixCurrency(rows, total) {
  const cut = s => s.replace(/^\d(?=\d)/, ''), money = ['budget', 'cost', 'value'], plain = s => s.replace(/^%/, ''); let odd = 0, seen = 0; rows.forEach(r => ['budget', 'cost', 'value', 'cpa', 'cpc', 'impr', 'clicks', 'conv'].forEach(k => r[k] = plain(r[k])));
  const fits = (a, b) => a > 0 && b > 0 && Math.abs(a / b - 1) < .02;
  rows.forEach(r => { const pairs = [[r.cpa, r.conv], [r.cpc, r.clicks]].filter(p => p[0] && +p[1]); if (!r.cost || !pairs.length) return; const ok = c => pairs.some(([p, n]) => fits(+c, p * n) || fits(+c, cut(p) * n)); if (ok(r.cost)) { seen++; return; } if (ok(cut(r.cost))) { r.cost = cut(r.cost); odd++; } else r.unsure.push('cost'); });
  const sum = f => rows.reduce((s, r) => s + +f(r.cost), 0); if (!odd && !seen && total && rows.length > 1 && ![total, cut(total)].some(t => fits(sum(x => x), +t)) && [total, cut(total)].some(t => fits(sum(cut), +t))) { rows.forEach(r => r.cost = cut(r.cost)); odd = rows.length; }
  if (odd) rows.forEach(r => money.forEach(k => { if (k !== 'cost' && r[k]) r.unsure.push(k); })); // the sign may be in these columns too, so they are marked
  else if (!seen && !total) rows.forEach(r => { if (r.cost) r.unsure.push('cost'); });
  return rows.map(({ cpa, cpc, ...r }) => ({ ...r, unsure:[...new Set(r.unsure)] }));
}
// An invented screenshot for trying it out, drawn here
function samplePicture() {
  const c = el('canvas'); c.width = 1380; c.height = 372; const g = c.getContext('2d'), heads = [['Campaign', 30, 0], ['Budget', 430, 1], ['Status', 470, 0], ['Campaign type', 660, 0], ['Clicks', 900, 1], ['Cost', 1010, 1], ['Conversions', 1150, 1], ['Conv. value', 1300, 1]];
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.font = '600 15px Arial'; g.fillStyle = '#5f6368'; heads.forEach(([t, x, r]) => { g.textAlign = r ? 'right' : 'left'; g.fillText(t, x, 32); });
  const rows = [['Brand search', '900', 'Eligible', 'Search', '1,840', '16,560', '212', '424,000'], ['Running shoes', '4,000', 'Eligible', 'Search', '4,120', '98,880', '121', '266,200'], ['Cheap shoes', '2,500', 'Eligible', 'Search', '5,310', '74,340', '9', '15,300'], ['Shopping all shoes', '3,000', 'Limited by budget', 'Shopping', '7,450', '89,400', '168', '369,600'], ['Performance Max sale', '2,000', 'Eligible', 'Performance Max', '6,020', '60,200', '74', '155,400'], ['School shoes video', '800', 'Eligible', 'Video', '1,310', '22,270', '3', '5,700']];
  g.font = '15px Arial'; rows.forEach((r, i) => { const y = 82 + i * 48; g.strokeStyle = '#e8eaed'; g.beginPath(); g.moveTo(20, y - 30); g.lineTo(1360, y - 30); g.stroke(); r.forEach((t, k) => { g.fillStyle = k ? '#202124' : '#1a73e8'; g.textAlign = heads[k][2] ? 'right' : 'left'; g.fillText(t, heads[k][1], y); }); });
  return new Promise(ok => c.toBlob(b => ok(new File([b], 'sample-screenshot.png', { type:'image/png' }))));
}
